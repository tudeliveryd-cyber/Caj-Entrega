// Matriz de compatibilidad: operaciones del app v232 y v233 contra las reglas v231, v232 y v233 (emulador, datos ficticios).
// Cada fila dice qué se espera con cada versión de reglas: "ok" (permitido) o "no" (negado).
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
new Function(readFileSync("liquidacion.js", "utf8"))(); const { liquidar } = globalThis.CajaLiq;
new Function(readFileSync("diag-regras.js", "utf8"))(); const { versionReglas, _intentar } = globalThis.CajaDiag;
const REGLAS = { v231: "tests/compat/firestore-v231.rules", v232: "tests/compat/firestore-v232.rules", v233: "firestore.rules" };
const hoy = "2026-12-19";
const R = []; const t = (n, c, x = "") => { R.push(c ? 1 : 0); console.log((c ? "PASA  · " : "FALLA · ") + n + (x ? " · " + x : "")) };
for (const [ver, archivo] of Object.entries(REGLAS)) {
  const env = await initializeTestEnvironment({ projectId: "demo-matriz-" + ver, firestore: { rules: readFileSync(archivo, "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc("config/roles").set({ socios: ["socio1"] });
    await f.doc("turnos/gabi").set({ nome: "Gabi ficticia", aprobado: true });
    await f.doc("turnos/nuevo").set({ nome: "Nuevo ficticio", aprobado: false });
    await f.doc("turnos/viejo").set({ nome: "Viejo ficticio", aprobado: true, sinApp: true });
    for (const i of [0, 1]) await f.doc("turnos/viejo/entregas/v" + i).set({ valor: 1, metodo: "efectivo", dia: "2026-11-01" });
    await f.doc("turnos/gabi/alertas/a0").set({ tipo: "permiso", em: 1 });
    await f.doc("turnos/dueno/alertas/real").set({ tipo: "permiso", em: 1 });
    await f.doc("empresa/datos/gastos/eg1").set({ valor: 1, dia: hoy });
    await f.doc("empresa/datos/gastos/eg2").set({ valor: 2, dia: hoy });
    await f.doc("empresa/datos/meses/2026-11").set({ total: 1 });
    await f.doc("liq/c1/movs/ab1").set({ tipo: "abono", monto: 5000, abierto: true, em: 1 }); });
  const dueno = env.authenticatedContext("dueno", { email: "tudeliveryd@gmail.com", email_verified: true }).firestore();
  const socio = env.authenticatedContext("socio1").firestore(), gabi = env.authenticatedContext("gabi").firestore();
  const plan = [{ dia: "2026-12-10", saldo: 9000, full: { saldo: 9000, total: 30000 }, pagado: null }];
  const filas = [
    ["app v232/v233 · delivery registra entrega", { v231: "ok", v232: "ok", v233: "ok" }, () => gabi.doc("turnos/gabi/entregas/e1").set({ valor: 10000, metodo: "efectivo", dia: hoy, criadoEm: 1 })],
    ["app v232/v233 · delivery registra anotado pendiente", { v231: "ok", v232: "ok", v233: "ok" }, () => gabi.doc("turnos/gabi/entregas/e2").set({ valor: 10000, metodo: "anotado", conf: "pend", dia: hoy, criadoEm: 1 })],
    ["app v232/v233 · delivery deja aviso de permiso", { v231: "ok", v232: "ok", v233: "ok" }, () => gabi.doc("turnos/gabi/alertas/a1").set({ tipo: "permiso", em: 1 })],
    ["app v232/v233 · Pagó este día (transacción)", { v231: "ok", v232: "ok", v233: "ok" }, () => liquidar(dueno, "c2", { modo: "dias", dias: plan, consumir: [] }, { me: "dueno", now: 1 })],
    ["app v232/v233 · Saldar todo (transacción, socio)", { v231: "ok", v232: "ok", v233: "ok" }, () => liquidar(socio, "c1", { modo: "todo", dias: plan, cerrar: [{ id: "ab1", monto: 5000 }], saldo: 4000 }, { me: "socio1", now: 1 })],
    ["app v232/v233 · traspaso: archivar", { v231: "ok", v232: "ok", v233: "ok" }, async () => { const b = dueno.batch(); for (const i of [0, 1]) b.set(dueno.doc("archivo/viejo/entregas/v" + i), { valor: 1 }); await b.commit() }],
    ["app v232/v233 · traspaso: mover en lote atómico", { v231: "ok", v232: "ok", v233: "ok" }, async () => { const b = dueno.batch(); for (const i of [0, 1]) { b.set(dueno.doc("turnos/nuevo/entregas/v" + i), { valor: 1 }); b.delete(dueno.doc("turnos/viejo/entregas/v" + i)) } await b.commit() }],
    ["app v232/v233 · traspaso: cierre (aprobar nuevo + baja viejo)", { v231: "ok", v232: "ok", v233: "ok" }, async () => { const b = dueno.batch(); b.set(dueno.doc("turnos/nuevo"), { aprobado: true }, { merge: true }); b.set(dueno.doc("turnos/viejo"), { baja: true, fusionado: "nuevo" }, { merge: true }); await b.commit() }],
    ["app v232/v233 · resumen del mes (empresa/datos/meses)", { v231: "ok", v232: "ok", v233: "ok" }, () => dueno.doc("empresa/datos/meses/2026-12").set({ total: 2 })],
    ["app v233 · anular gasto de la empresa", { v231: "ok", v232: "ok", v233: "ok" }, () => dueno.doc("empresa/datos/gastos/eg1").set({ anulado: true, anulPor: "dueno", anulEm: 1 }, { merge: true })],
    ["app v232 · BORRAR gasto de la empresa (con reglas v233 se niega: publicar el app v233 antes que las reglas v233)", { v231: "ok", v232: "ok", v233: "no" }, () => dueno.doc("empresa/datos/gastos/eg2").delete()],
    ["gasto ya anulado no se modifica", { v231: "ok", v232: "ok", v233: "no" }, () => dueno.doc("empresa/datos/gastos/eg1").update({ valor: 99 })],
    ["delivery borra su aviso de permiso", { v231: "ok", v232: "no", v233: "no" }, () => gabi.doc("turnos/gabi/alertas/a0").delete()],
    ["Libro (el app v233 todavía no escribe)", { v231: "no", v232: "no", v233: "ok" }, () => dueno.doc("livro/gabi/mov/x").set({ tipo: "pago", valor: -1, dia: hoy, em: 1, por: "dueno" })],
  ];
  console.log(`## Reglas ${ver}`);
  for (const [n, exp, fn] of filas) { const e = exp[ver]; try { await (e === "ok" ? assertSucceeds(fn()) : assertFails(fn())); t(`${n} → ${e === "ok" ? "permitido" : "negado"}`, true) } catch (x) { t(`${n} → esperaba ${e === "ok" ? "permitido" : "negado"}`, false, x.message) } }
  // verificador: dice la versión correcta y NUNCA borra un documento existente, aunque las reglas lo permitan
  t(`verificador (dueño) dice ${ver}`, await versionReglas(dueno, "dueno") === ver);
  let msg = ""; try { await _intentar(dueno, "turnos/dueno/alertas/real") } catch (e) { msg = e.message }
  let sigue = null; await env.withSecurityRulesDisabled(async c => { sigue = (await c.firestore().doc("turnos/dueno/alertas/real").get()).exists });
  t("verificador frente a un documento que existe: se detiene sin borrar", /existe/.test(msg) && sigue === true, msg + " · sigue=" + sigue);
  await env.cleanup();
}
const n = R.reduce((a, b) => a + b, 0); console.log(`\n${n}/${R.length} pruebas pasaron (matriz app × reglas)`);
process.exit(n === R.length ? 0 : 1);
