// Compatibilidad: lo que hace el app v232/v233 contra las reglas v231 (las que siguen publicadas hasta que se publiquen las nuevas).
// Corre en el emulador con tests/compat/firestore-v231.rules. Datos ficticios.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, deleteDoc, getDocs, collection, writeBatch } from "firebase/firestore";
const env = await initializeTestEnvironment({ projectId: "demo-compat", firestore: { rules: readFileSync("tests/compat/firestore-v231.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
new Function(readFileSync("liquidacion.js", "utf8"))(); const { liquidar } = globalThis.CajaLiq;
const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dueno = env.authenticatedContext("dueno", { email: "tudeliveryd@gmail.com", email_verified: true }).firestore();
const socio = env.authenticatedContext("socio1").firestore(), gabi = env.authenticatedContext("gabi").firestore();
const R = []; async function t(n, p, e) { try { await p; R.push(1); console.log("PASA  · " + n) } catch (x) { R.push(0); console.log("FALLA · " + n + " · " + x.message) } }
const ok = (n, p) => t(n, assertSucceeds(p)), no = (n, p) => t(n, assertFails(p));
await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
  await setDoc(doc(f, "config/roles"), { socios: ["socio1"] });
  for (const u of ["gabi", "nuevo"]) await setDoc(doc(f, "turnos/" + u), { nome: u, aprobado: u === "gabi" });
  await setDoc(doc(f, "turnos/viejo"), { nome: "P", aprobado: true, sinApp: true });
  for (const i of [0, 1]) { await setDoc(doc(f, "turnos/viejo/entregas/v" + i), { valor: 1, metodo: "efectivo", dia: "2026-11-01" }) }
  await setDoc(doc(f, "liq/c1/movs/ab1"), { tipo: "abono", monto: 5000, abierto: true, em: 1 });
  await setDoc(doc(f, "empresa/datos/gastos/eg1"), { valor: 1, dia: hoy }); });
const plan = [{ dia: "2026-12-10", saldo: 9000, full: { saldo: 9000, total: 30000 }, pagado: null }];
console.log("## Operaciones del app v232/v233 con reglas v231");
await ok("delivery registra entrega (efectivo)", setDoc(doc(gabi, "turnos/gabi/entregas/e1"), { valor: 10000, metodo: "efectivo", dia: hoy, criadoEm: 1 }));
await ok("delivery registra anotado pendiente", setDoc(doc(gabi, "turnos/gabi/entregas/e2"), { valor: 10000, metodo: "anotado", conf: "pend", dia: hoy, criadoEm: 1 }));
await ok("delivery deja aviso de permiso (v232)", setDoc(doc(gabi, "turnos/gabi/alertas/a1"), { tipo: "permiso", em: 1 }));
{ const rs = await Promise.allSettled([dueno, socio].map(d => liquidar(d, "c1", { modo: "todo", dias: plan, cerrar: [{ id: "ab1", monto: 5000 }], saldo: 4000 }, { me: d === dueno ? "dueno" : "socio1", now: 1 })));
  await t("Saldar todo transaccional (v232) concurrente: uno solo lo logra", rs.filter(r => r.status === "fulfilled").length === 1 ? Promise.resolve() : Promise.reject(new Error("éxitos " + rs.filter(r => r.status === "fulfilled").length))); }
await ok("Pagó este día transaccional (v232)", liquidar(dueno, "c2", { modo: "dias", dias: plan, consumir: [] }, { me: "dueno", now: 1 }));
await ok("traspaso v232: archivar", (async () => { const b = writeBatch(dueno); for (const i of [0, 1]) b.set(doc(dueno, "archivo/viejo/entregas/v" + i), { valor: 1 }); await b.commit() })());
await ok("traspaso v232: mover en lote atómico", (async () => { const b = writeBatch(dueno); for (const i of [0, 1]) { b.set(doc(dueno, "turnos/nuevo/entregas/v" + i), { valor: 1 }); b.delete(doc(dueno, "turnos/viejo/entregas/v" + i)) } await b.commit() })());
await ok("traspaso v232: cierre en una gravación", (async () => { const b = writeBatch(dueno); b.set(doc(dueno, "turnos/nuevo"), { aprobado: true }, { merge: true }); b.set(doc(dueno, "turnos/viejo"), { baja: true, fusionado: "nuevo" }, { merge: true }); await b.commit() })());
await ok("anular gasto de la empresa (v233)", updateDoc(doc(dueno, "empresa/datos/gastos/eg1"), { anulado: true }));
console.log("## Lo que solo protegen las reglas nuevas (con v231 todavía se permite o se bloquea distinto)");
await ok("v231 todavía deja al delivery borrar su aviso de permiso (lo bloquea la v232)", deleteDoc(doc(gabi, "turnos/gabi/alertas/a1")));
await ok("v231 todavía deja borrar un gasto de la empresa (lo bloquea la v233)", deleteDoc(doc(dueno, "empresa/datos/gastos/eg1")));
await no("Libro (v233) sin reglas publicadas: escribir es rechazado (el app todavía no escribe ahí)", setDoc(doc(dueno, "livro/gabi/mov/x"), { tipo: "pago", valor: -1, dia: hoy, em: 1, por: "dueno" }));
const n = R.reduce((a, b) => a + b, 0); console.log(`\n${n}/${R.length} pruebas pasaron (compatibilidad con reglas v231)`);
await env.cleanup(); process.exit(n === R.length ? 0 : 1);
