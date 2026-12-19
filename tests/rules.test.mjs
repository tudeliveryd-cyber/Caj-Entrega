// Pruebas de las reglas de Firestore (v231): acceso permitido y NO permitido para cada colección.
// Corren SOLO en el emulador (proyecto demo-caja, datos ficticios), nunca en el proyecto real.
//   cp tests/firebase.json firebase.json && npx firebase emulators:exec --only firestore --project demo-caja "node tests/rules.test.mjs"
import { readFileSync, writeFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, collection, writeBatch } from "firebase/firestore";

const env = await initializeTestEnvironment({ projectId: "demo-caja", firestore: { rules: readFileSync(process.env.RULES || "firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const ayer = new Date(Date.now() - 27 * 3600e3).toISOString().slice(0, 10);
const db = (uid, tok) => env.authenticatedContext(uid, tok || {}).firestore();
const dueno = db("dueno", { email: "tudeliveryd@gmail.com", email_verified: true });
const falso = db("intruso", { email: "tudeliveryd@gmail.com", email_verified: false });   // mismo e-mail sin verificar
const socio = db("socio1"), gabi = db("gabi"), juan = db("juan"), nuevo = db("nuevo"), anon = env.unauthenticatedContext().firestore();
const R = []; let grupo = "";
async function t(nombre, p, esperado) { try { await p; R.push({ grupo, nombre, esperado, ok: true }); console.log("PASA  · " + nombre) } catch (e) { R.push({ grupo, nombre, esperado, ok: false, error: e.message }); console.log("FALLA · " + nombre + " · " + e.message) } }
const ok = (n, p) => t(n, assertSucceeds(p), "permitido"), no = (n, p) => t(n, assertFails(p), "bloqueado");
const G = g => { grupo = g; console.log("\n## " + g) };

await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore(), S = (p, d) => setDoc(doc(f, p), d);
  await S("config/roles", { socios: ["socio1"] });
  await S("config/comisiones", { por: { gabi: 30, roque: 15 } });
  for (const u of ["gabi", "juan", "nuevo"]) await S("turnos/" + u, { nome: u, aprobado: true });
  await S("turnos/viejo", { nome: "Pedro", aprobado: true, sinApp: true });
  await S("turnos/gabi/entregas/legado", { valor: 30000, metodo: "anotado", dia: "2026-01-05" });
  await S("turnos/gabi/entregas/cam1", { valor: 20000, metodo: "efectivo", estado: "camino", dia: hoy });
  await S("turnos/gabi/entregas/pend1", { valor: 40000, metodo: "anotado", conf: "pend", dia: hoy });
  await S("turnos/juan/entregas/e1", { valor: 30000, metodo: "efectivo", dia: hoy });
  await S("turnos/gabi/entregas/hecha", { valor: 30000, metodo: "efectivo", dia: hoy });
  await S("turnos/gabi/log/l1", { por: "gabi", acc: "editó", em: 1 });
  await S("turnos/gabi/solicitudes/q1", { tipo: "pagoqr", monto: 20000, estado: "pendiente" });
  await S("turnos/gabi/cambios/c1", { tipo: "editar", estado: "pendiente" });
  await S("turnos/gabi/gastos/g0", { valor: 5000, dia: hoy });
  await S("liq/gabi/dias/2026-12-01", { monto: 9000, sentido: "paga" });
  await S("liq/gabi/dias/" + ayer, { monto: 9000, sentido: "paga" });
  await S("liq/gabi/movs/m1", { tipo: "abono", monto: 30000, abierto: true });
  await S("liq/gabi/movs/fjX", { tipo: "abono", monto: 5000, abierto: true, fijo: 1 });
  await S("liq/gabi/hist/h1", { tipo: "abono", monto: -30000, em: 1, por: "dueno" });
  for (let i = 0; i < 16; i++) await S("turnos/viejo/entregas/v" + i, { valor: 10000, metodo: "efectivo", dia: "2026-11-0" + (i % 9 + 1) });
  await S("turnos/viejo/log/vl", { por: "dueno", em: 1 });
  await S("liq/viejo/dias/2026-11-01", { monto: 3000, sentido: "paga" });
  await S("liq/viejo/movs/v1", { tipo: "abono", monto: 1000, abierto: true });
  await S("liq/viejo/hist/vh", { tipo: "liquidacion", monto: 3000, em: 1, por: "dueno" });
});
const E = (x = {}) => ({ valor: 25000, metodo: "efectivo", cliente: "C", dia: hoy, criadoEm: Date.now(), ...x });

G("Anotados");
await ok("delivery crea anotado pendiente", setDoc(doc(gabi, "turnos/gabi/entregas/a1"), E({ metodo: "anotado", conf: "pend" })));
await no("delivery crea anotado ya confirmado", setDoc(doc(gabi, "turnos/gabi/entregas/a2"), E({ metodo: "anotado", conf: "ok" })));
await no("delivery crea anotado sin estado", setDoc(doc(gabi, "turnos/gabi/entregas/a3"), E({ metodo: "anotado" })));
await no("delivery crea anotado como \"no llegó\"", setDoc(doc(gabi, "turnos/gabi/entregas/a4"), E({ metodo: "anotado", conf: "no" })));
await no("delivery confirma su propio anotado", updateDoc(doc(gabi, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await no("otro delivery confirma el anotado de Gabi", updateDoc(doc(juan, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await no("usuario con el e-mail del dueño SIN verificar confirma", updateDoc(doc(falso, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await ok("dueño confirma anotado", updateDoc(doc(dueno, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await ok("socio marca anotado \"no llegó\"", updateDoc(doc(socio, "turnos/gabi/entregas/pend1"), { conf: "no" }));
await ok("pedido en camino se crea como anotado sin conf", setDoc(doc(gabi, "turnos/gabi/entregas/cam2"), E({ metodo: "anotado", estado: "camino" })));
await ok("delivery finaliza en camino como anotado pendiente", updateDoc(doc(gabi, "turnos/gabi/entregas/cam1"), { estado: "ok", metodo: "anotado", conf: "pend" }));
await no("delivery finaliza en camino como anotado confirmado", updateDoc(doc(gabi, "turnos/gabi/entregas/cam2"), { estado: "ok", conf: "ok" }));
await no("delivery toca un anotado antiguo (sin conf)", updateDoc(doc(gabi, "turnos/gabi/entregas/legado"), { valor: 1 }));
await ok("anotado antiguo sigue legible (cuenta como confirmado)", getDoc(doc(gabi, "turnos/gabi/entregas/legado")));

G("Entregas · datos que mueven dinero");
await ok("delivery carga efectivo", setDoc(doc(gabi, "turnos/gabi/entregas/e1"), E()));
await ok("delivery carga transferencia", setDoc(doc(gabi, "turnos/gabi/entregas/e2"), E({ metodo: "transferencia" })));
await ok("delivery carga pedido pago", setDoc(doc(gabi, "turnos/gabi/entregas/p1"), E({ metodo: "pagado" })));
await no("delivery carga cliente fijo (sin comisión)", setDoc(doc(gabi, "turnos/gabi/entregas/f1"), E({ metodo: "fijo" })));
await ok("dueño carga cliente fijo", setDoc(doc(dueno, "turnos/gabi/entregas/f2"), E({ metodo: "fijo", diario: true, via: "empresa" })));
await no("delivery carga valor negativo", setDoc(doc(gabi, "turnos/gabi/entregas/neg"), E({ valor: -50000 })));
await no("delivery carga valor como texto", setDoc(doc(gabi, "turnos/gabi/entregas/txt"), E({ valor: "50000" })));
await no("delivery carga en un día ya liquidado", setDoc(doc(gabi, "turnos/gabi/entregas/liq"), E({ dia: ayer })));
await no("delivery carga hace un mes", setDoc(doc(gabi, "turnos/gabi/entregas/vieja"), E({ dia: "2026-01-01" })));
await no("delivery edita una entrega ya terminada (baja el valor)", updateDoc(doc(gabi, "turnos/gabi/entregas/hecha"), { valor: 1000 }));
await no("delivery borra una entrega ya terminada", deleteDoc(doc(gabi, "turnos/gabi/entregas/hecha")));
await ok("dueño anula una entrega (no la borra)", updateDoc(doc(dueno, "turnos/gabi/entregas/hecha"), { anulada: true, anulMotivo: "prueba" }));
await no("dueño borra una entrega terminada", deleteDoc(doc(dueno, "turnos/gabi/entregas/hecha")));
await ok("delivery borra su pedido en camino", deleteDoc(doc(gabi, "turnos/gabi/entregas/cam2")));
await no("Gabi carga en la cuenta de Juan", setDoc(doc(gabi, "turnos/juan/entregas/x"), E()));
await no("Gabi lee entregas de Juan", getDocs(collection(gabi, "turnos/juan/entregas")));
await no("Gabi edita una entrega de Juan", updateDoc(doc(gabi, "turnos/juan/entregas/e1"), { valor: 1 }));
await no("sin sesión lee entregas", getDoc(doc(anon, "turnos/gabi/entregas/e1")));
await no("sin sesión carga entregas", setDoc(doc(anon, "turnos/gabi/entregas/z"), E()));

G("Comisión y permisos");
await no("delivery cambia su comisión en el perfil", updateDoc(doc(gabi, "turnos/gabi"), { pct: 0 }));
await no("delivery cambia la tabla de comisiones", setDoc(doc(gabi, "config/comisiones"), { por: { gabi: 0 } }));
await no("delivery lee la tabla de comisiones", getDoc(doc(gabi, "config/comisiones")));
await no("delivery se hace socio", setDoc(doc(gabi, "config/roles"), { socios: ["gabi"] }));
await no("socio nombra otro socio (solo el dueño)", setDoc(doc(socio, "config/roles"), { socios: ["socio1", "gabi"] }));
await no("delivery se aprueba a sí mismo", updateDoc(doc(gabi, "turnos/gabi"), { aprobado: true, baja: false, aux: true }));
await ok("delivery cambia su nombre", updateDoc(doc(gabi, "turnos/gabi"), { nome: "Gabi R." }));

G("Liquidaciones (días pagados)");
await ok("delivery lee sus días pagados", getDoc(doc(gabi, "liq/gabi/dias/2026-12-01")));
await no("Juan lee los días pagados de Gabi", getDoc(doc(juan, "liq/gabi/dias/2026-12-01")));
await no("delivery marca un día como pagado", setDoc(doc(gabi, "liq/gabi/dias/" + hoy), { monto: 0, sentido: "paga" }));
await no("delivery cambia el monto de un día pagado", updateDoc(doc(gabi, "liq/gabi/dias/2026-12-01"), { monto: 99999 }));
await no("delivery deshace una liquidación", deleteDoc(doc(gabi, "liq/gabi/dias/2026-12-01")));
await ok("dueño liquida un día", setDoc(doc(dueno, "liq/gabi/dias/2026-12-02"), { monto: 9000, sentido: "paga" }));
await ok("socio liquida un día", setDoc(doc(socio, "liq/gabi/dias/2026-12-03"), { monto: 9000, sentido: "paga" }));
await ok("dueño deshace = anula la liquidación", updateDoc(doc(dueno, "liq/gabi/dias/" + ayer), { anulado: true, anuladoEm: 1 }));
await ok("día anulado vuelve a aceptar entregas del delivery", setDoc(doc(gabi, "turnos/gabi/entregas/reab"), E({ dia: ayer })));
await no("dueño BORRA una liquidación", deleteDoc(doc(dueno, "liq/gabi/dias/2026-12-02")));
await no("socio BORRA una liquidación", deleteDoc(doc(socio, "liq/gabi/dias/2026-12-03")));

G("Pagos, deudas y préstamos");
await ok("delivery lee sus pagos", getDoc(doc(gabi, "liq/gabi/movs/m1")));
await no("Juan lee los pagos de Gabi", getDoc(doc(juan, "liq/gabi/movs/m1")));
await no("delivery registra un pago a su favor", setDoc(doc(gabi, "liq/gabi/movs/m9"), { tipo: "abono", monto: 500000, abierto: true }));
await no("delivery cambia el monto de un pago", updateDoc(doc(gabi, "liq/gabi/movs/m1"), { monto: 999999 }));
await no("delivery anula su deuda", updateDoc(doc(gabi, "liq/gabi/movs/m1"), { abierto: false }));
await no("delivery borra un pago", deleteDoc(doc(gabi, "liq/gabi/movs/m1")));
await ok("dueño registra un pago", setDoc(doc(dueno, "liq/gabi/movs/m2"), { tipo: "abono", monto: 10000, abierto: true }));
await ok("dueño registra deuda / préstamo", setDoc(doc(dueno, "liq/gabi/movs/d1"), { tipo: "deuda", monto: 50000, abierto: true }));
await ok("dueño quita = anula el pago", updateDoc(doc(dueno, "liq/gabi/movs/m1"), { abierto: false, anulado: true }));
await ok("cliente fijo: el descuento automático se anula y se rehace", updateDoc(doc(dueno, "liq/gabi/movs/fjX"), { abierto: false, anulado: true }));
await no("dueño BORRA un pago", deleteDoc(doc(dueno, "liq/gabi/movs/m2")));
await no("dueño BORRA una deuda", deleteDoc(doc(dueno, "liq/gabi/movs/d1")));
await no("dueño BORRA un descuento de cliente fijo", deleteDoc(doc(dueno, "liq/gabi/movs/fjX")));
await no("socio BORRA un pago", deleteDoc(doc(socio, "liq/gabi/movs/m2")));

G("Historial financiero");
await ok("delivery lee su historial", getDoc(doc(gabi, "liq/gabi/hist/h1")));
await no("Juan lee el historial de Gabi", getDoc(doc(juan, "liq/gabi/hist/h1")));
await no("delivery agrega registros a su historial", setDoc(doc(gabi, "liq/gabi/hist/h2"), { tipo: "abono", monto: -900000, em: 2, por: "gabi" }));
await no("delivery modifica su historial", updateDoc(doc(gabi, "liq/gabi/hist/h1"), { monto: 0 }));
await no("delivery borra su historial", deleteDoc(doc(gabi, "liq/gabi/hist/h1")));
await ok("dueño agrega registro firmado por él", setDoc(doc(dueno, "liq/gabi/hist/h3"), { tipo: "liquidacion", monto: 9000, em: 3, por: "dueno" }));
await no("dueño agrega registro firmado por otro", setDoc(doc(dueno, "liq/gabi/hist/h4"), { tipo: "liquidacion", monto: 9000, em: 3, por: "gabi" }));
await no("dueño agrega registro sin fecha", setDoc(doc(dueno, "liq/gabi/hist/h5"), { tipo: "liquidacion", monto: 9000, por: "dueno" }));
await no("dueño agrega registro sin tipo", setDoc(doc(dueno, "liq/gabi/hist/h6"), { monto: 9000, em: 3, por: "dueno" }));
await no("dueño modifica el historial", updateDoc(doc(dueno, "liq/gabi/hist/h1"), { monto: 0 }));
await no("dueño reescribe un registro (set encima)", setDoc(doc(dueno, "liq/gabi/hist/h1"), { tipo: "abono", monto: 0, em: 9, por: "dueno" }));
await no("dueño BORRA el historial", deleteDoc(doc(dueno, "liq/gabi/hist/h1")));
await no("socio BORRA el historial", deleteDoc(doc(socio, "liq/gabi/hist/h1")));

G("Log de alterações");
await ok("delivery agrega al registro firmado por él", setDoc(doc(gabi, "turnos/gabi/log/l2"), { por: "gabi", acc: "editó", em: 2 }));
await no("delivery firma el registro como otro", setDoc(doc(gabi, "turnos/gabi/log/l3"), { por: "dueno", acc: "editó", em: 2 }));
await no("delivery modifica el registro", updateDoc(doc(gabi, "turnos/gabi/log/l1"), { acc: "nada" }));
await no("delivery borra el registro", deleteDoc(doc(gabi, "turnos/gabi/log/l1")));
await ok("dueño agrega al registro de un delivery", setDoc(doc(dueno, "turnos/gabi/log/l4"), { por: "dueno", acc: "anuló", em: 3 }));
await no("dueño BORRA el registro", deleteDoc(doc(dueno, "turnos/gabi/log/l1")));
await no("Juan escribe en el registro de Gabi", setDoc(doc(juan, "turnos/gabi/log/l5"), { por: "juan", em: 1 }));

G("Solicitudes y pedidos QR");
await ok("delivery pide confirmar pago por QR", setDoc(doc(gabi, "turnos/gabi/solicitudes/q2"), { tipo: "pagoqr", monto: 15000, estado: "pendiente" }));
await no("delivery crea solicitud ya aprobada", setDoc(doc(gabi, "turnos/gabi/solicitudes/q3"), { tipo: "pagoqr", monto: 15000, estado: "listo" }));
await no("delivery cambia el monto del pago por QR", updateDoc(doc(gabi, "turnos/gabi/solicitudes/q1"), { monto: 200000 }));
await no("delivery aprueba su solicitud", updateDoc(doc(gabi, "turnos/gabi/solicitudes/q1"), { estado: "listo" }));
await ok("delivery cancela su solicitud pendiente", deleteDoc(doc(gabi, "turnos/gabi/solicitudes/q2")));
await ok("dueño confirma el pago por QR", updateDoc(doc(dueno, "turnos/gabi/solicitudes/q1"), { estado: "listo" }));
await no("delivery borra una solicitud ya confirmada", deleteDoc(doc(gabi, "turnos/gabi/solicitudes/q1")));
await no("Juan crea una solicitud en nombre de Gabi", setDoc(doc(juan, "turnos/gabi/solicitudes/q4"), { tipo: "pagoqr", monto: 1, estado: "pendiente" }));

G("Pedidos de cambio");
await ok("delivery pide un cambio", setDoc(doc(gabi, "turnos/gabi/cambios/c2"), { tipo: "editar", estado: "pendiente" }));
await no("delivery aprueba su pedido de cambio", updateDoc(doc(gabi, "turnos/gabi/cambios/c1"), { estado: "aprobado" }));
await no("delivery borra un pedido de cambio", deleteDoc(doc(gabi, "turnos/gabi/cambios/c1")));
await ok("dueño aprueba el pedido de cambio", updateDoc(doc(dueno, "turnos/gabi/cambios/c1"), { estado: "aprobado" }));

G("Caja, gastos, transferencias, chat (sin cambios)");
await ok("delivery abre su caja", setDoc(doc(gabi, "turnos/gabi/caja/" + hoy), { dia: hoy, abre: 50000 }));
await ok("delivery borra su caja de hoy", deleteDoc(doc(gabi, "turnos/gabi/caja/" + hoy)));
await ok("delivery guarda un gasto", setDoc(doc(gabi, "turnos/gabi/gastos/g1"), { valor: 10000, dia: hoy }));
await ok("delivery borra un gasto suyo", deleteDoc(doc(gabi, "turnos/gabi/gastos/g1")));
await ok("dueño borra un gasto cargado por error", deleteDoc(doc(dueno, "turnos/gabi/gastos/g0")));
await ok("delivery anota transferencia por cobrar", setDoc(doc(gabi, "turnos/gabi/pendientes/p1"), { cliente: "C", monto: 1, abierto: true }));
await ok("delivery escribe en el chat", setDoc(doc(gabi, "turnos/gabi/chat/c1"), { txt: "hola" }));
await no("Gabi escribe en la caja de Juan", setDoc(doc(gabi, "turnos/juan/caja/" + hoy), { dia: hoy }));
await no("Gabi lee el chat de Juan", getDocs(collection(gabi, "turnos/juan/chat")));
await ok("dueño lee premios de la cuenta", getDoc(doc(dueno, "liq/gabi/premios/x")));

G("Transferencia de cuentas (cuenta sin app → cuenta nueva)");
await no("borrar de la cuenta vieja SIN archivar antes", deleteDoc(doc(dueno, "turnos/viejo/entregas/v0")));
await no("delivery escribe en el archivo", setDoc(doc(nuevo, "archivo/viejo/entregas/v0"), { valor: 0 }));
// 1) el dueño archiva todo, 2) copia a la cuenta nueva, 3) borra lo vivo de a 15
const vivos = ["turnos/viejo/entregas", "turnos/viejo/log", "liq/viejo/dias", "liq/viejo/movs"];
const arq = p => p.startsWith("liq/") ? "liq_" + p.split("/")[2] : p.split("/")[2];
let docsV = [];
await env.withSecurityRulesDisabled(async c => { for (const p of vivos) for (const d of (await getDocs(collection(c.firestore(), p))).docs) docsV.push({ p, id: d.id, data: d.data() }) });
await ok("dueño archiva la cuenta vieja (" + docsV.length + " documentos)", (async () => { const b = writeBatch(dueno); for (const d of docsV) b.set(doc(dueno, "archivo/viejo/" + arq(d.p) + "/" + d.id), { ...d.data, _arq: { de: d.p + "/" + d.id, para: "nuevo" } }); await b.commit() })());
await no("dueño modifica el archivo", updateDoc(doc(dueno, "archivo/viejo/entregas/v0"), { valor: 0 }));
await no("dueño borra el archivo", deleteDoc(doc(dueno, "archivo/viejo/entregas/v0")));
await ok("dueño copia todo a la cuenta nueva", (async () => { const b = writeBatch(dueno); for (const d of docsV) b.set(doc(dueno, d.p.replace("viejo", "nuevo") + "/" + d.id), d.data); await b.commit() })());
await ok("historial copiado a la cuenta nueva (marcado como traspaso)", setDoc(doc(dueno, "liq/nuevo/hist/vh"), { tipo: "liquidacion", monto: 3000, em: 1, por: "dueno", trasDe: "viejo", trasPor: "dueno" }));
await ok("borra lo vivo de la cuenta vieja ya archivado (lotes de 15)", (async () => { for (let i = 0; i < docsV.length; i += 15) { const b = writeBatch(dueno); for (const d of docsV.slice(i, i + 15)) b.delete(doc(dueno, d.p + "/" + d.id)); await b.commit() } })());
await no("borrar el historial de la cuenta vieja", deleteDoc(doc(dueno, "liq/viejo/hist/vh")));
await no("borrar en una cuenta CON app (no está en traspaso)", deleteDoc(doc(dueno, "turnos/gabi/log/l1")));
await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore(), n = async p => (await getDocs(collection(f, p))).size;
  const vivosViejo = (await Promise.all(vivos.map(n))).reduce((a, b) => a + b, 0);
  const vivosNuevo = (await Promise.all(vivos.map(p => n(p.replace("viejo", "nuevo"))))).reduce((a, b) => a + b, 0);
  const archivados = (await Promise.all(["entregas", "log", "liq_dias", "liq_movs"].map(x => n("archivo/viejo/" + x)))).reduce((a, b) => a + b, 0);
  const histViejo = await n("liq/viejo/hist");
  await t(`resultado: vieja ${vivosViejo} vivos · nueva ${vivosNuevo} · archivo ${archivados} · historial viejo ${histViejo}`,
    (vivosViejo === 0 && vivosNuevo === docsV.length && archivados === docsV.length && histViejo === 1) ? Promise.resolve() : Promise.reject(new Error("conteo distinto")), "permitido");
});

G("Avisos de permiso (v232)");
await ok("delivery deja un aviso de permiso", setDoc(doc(gabi, "turnos/gabi/alertas/a1"), { tipo: "permiso", em: 1, ver: "232" }));
await no("delivery deja otro tipo de aviso", setDoc(doc(gabi, "turnos/gabi/alertas/a2"), { tipo: "otro", em: 1 }));
await no("delivery borra su aviso", deleteDoc(doc(gabi, "turnos/gabi/alertas/a1")));
await no("delivery edita su aviso", updateDoc(doc(gabi, "turnos/gabi/alertas/a1"), { em: 2 }));
await no("Juan deja un aviso en la cuenta de Gabi", setDoc(doc(juan, "turnos/gabi/alertas/a3"), { tipo: "permiso", em: 1 }));
await ok("dueño lee los avisos", getDoc(doc(dueno, "turnos/gabi/alertas/a1")));
await no("Juan lee los avisos de Gabi", getDoc(doc(juan, "turnos/gabi/alertas/a1")));

G("Transferencia retomada después de cortarse (v232)");
await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
  await setDoc(doc(f, "turnos/viejo2"), { nome: "Ana", aprobado: true, sinApp: true });
  for (const i of [0, 1, 2]) await setDoc(doc(f, "turnos/viejo2/entregas/w" + i), { valor: 10000, metodo: "efectivo", dia: "2026-11-02" });
  await setDoc(doc(f, "archivo/viejo2/entregas/w0"), { valor: 10000, metodo: "efectivo", dia: "2026-11-02", _arq: { de: "turnos/viejo2/entregas/w0" } }); });
await no("reintento que reescribe lo ya archivado es rechazado (por eso el app v232 lo saltea)", setDoc(doc(dueno, "archivo/viejo2/entregas/w0"), { valor: 10000 }));
await ok("reintento archiva solo lo que faltaba", (async () => { const b = writeBatch(dueno); for (const i of [1, 2]) b.set(doc(dueno, "archivo/viejo2/entregas/w" + i), { valor: 10000, _arq: { de: "turnos/viejo2/entregas/w" + i } }); await b.commit() })());
await ok("y después borra lo vivo ya archivado", (async () => { const b = writeBatch(dueno); for (const i of [0, 1, 2]) b.delete(doc(dueno, "turnos/viejo2/entregas/w" + i)); await b.commit() })());

G("Traspaso v232: mover en un lote atómico (crear en la nueva + borrar de la vieja)");
await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
  await setDoc(doc(f, "turnos/viejo3"), { nome: "Luis", aprobado: true, sinApp: true });
  await setDoc(doc(f, "turnos/nuevo3"), { nome: "Luis", aprobado: false, conv: "viejo3" });
  for (const i of [0, 1, 2]) await setDoc(doc(f, "turnos/viejo3/entregas/z" + i), { valor: 10000, metodo: "efectivo", dia: "2026-11-03" });
  for (const i of [0, 1]) await setDoc(doc(f, "archivo/viejo3/entregas/z" + i), { valor: 10000, _arq: { de: "turnos/viejo3/entregas/z" + i } }); });
await ok("dueño marca la cuenta vieja como 'en traspaso'", setDoc(doc(dueno, "turnos/viejo3"), { trasPara: "nuevo3", trasEm: 1 }, { merge: true }));
await no("lote con un documento SIN archivar es rechazado entero (no crea nada en la nueva)", (async () => { const b = writeBatch(dueno); for (const i of [0, 2]) { b.set(doc(dueno, "turnos/nuevo3/entregas/z" + i), { valor: 10000 }); b.delete(doc(dueno, "turnos/viejo3/entregas/z" + i)) } await b.commit() })());
await env.withSecurityRulesDisabled(async c => { const n = (await getDocs(collection(c.firestore(), "turnos/nuevo3/entregas"))).size;
  await t("tras el rechazo la cuenta nueva sigue vacía (" + n + ")", n === 0 ? Promise.resolve() : Promise.reject(new Error("se creó algo")), "permitido") });
await ok("lote con documentos archivados: se mueven (crear + borrar juntos)", (async () => { const b = writeBatch(dueno); for (const i of [0, 1]) { b.set(doc(dueno, "turnos/nuevo3/entregas/z" + i), { valor: 10000 }); b.delete(doc(dueno, "turnos/viejo3/entregas/z" + i)) } await b.commit() })());
await ok("lote de 15 movimientos (30 escrituras) dentro del límite de las reglas", (async () => {
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (let i = 0; i < 15; i++) { await setDoc(doc(f, "turnos/viejo3/gastos/q" + i), { valor: 1 }); await setDoc(doc(f, "archivo/viejo3/gastos/q" + i), { valor: 1 }) } });
  const b = writeBatch(dueno); for (let i = 0; i < 15; i++) { b.set(doc(dueno, "turnos/nuevo3/gastos/q" + i), { valor: 1 }); b.delete(doc(dueno, "turnos/viejo3/gastos/q" + i)) } await b.commit() })());
await no("la cuenta nueva (sin aprobar) no puede aprobarse a sí misma", updateDoc(doc(db("nuevo3"), "turnos/nuevo3"), { aprobado: true }));
await no("la cuenta nueva no puede mover documentos de la vieja", (async () => { const n3 = db("nuevo3"); const b = writeBatch(n3); b.set(doc(n3, "turnos/nuevo3/entregas/z2"), { valor: 10000 }); b.delete(doc(n3, "turnos/viejo3/entregas/z2")); await b.commit() })());
await ok("cierre en una gravación: nueva aprobada + vieja de baja", (async () => { const b = writeBatch(dueno); b.set(doc(dueno, "turnos/nuevo3"), { aprobado: true, conv: null }, { merge: true }); b.set(doc(dueno, "turnos/viejo3"), { baja: true, fusionado: "nuevo3", trasPara: null }, { merge: true }); await b.commit() })());

G("Liquidación idempotente con concurrencia REAL (liquidacion.js del app, varias conexiones al mismo tiempo)");
new Function(readFileSync("liquidacion.js", "utf8"))();
const { liquidar } = globalThis.CajaLiq;
const sembrar = async (u, abonos) => env.withSecurityRulesDisabled(async c => { const f = c.firestore();
  await setDoc(doc(f, "turnos/" + u), { nome: u, aprobado: true });
  for (const [id, monto] of abonos) await setDoc(doc(f, "liq/" + u + "/movs/" + id), { tipo: "abono", monto, abierto: true, em: 1 }); });
const contar = async u => { let r = {}; await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
  const h = (await getDocs(collection(f, "liq/" + u + "/hist"))).docs.map(d => d.data());
  const m = (await getDocs(collection(f, "liq/" + u + "/movs"))).docs.map(d => ({ id: d.id, ...d.data() }));
  const d = (await getDocs(collection(f, "liq/" + u + "/dias"))).docs.map(x => x.data());
  r = { cero: h.filter(x => x.tipo === "saldo_cero").length, liq: h.filter(x => x.tipo === "liquidacion").length, uso: h.filter(x => x.tipo === "uso_abono"), movs: m, dias: d, ops: new Set(d.map(x => x.op)).size } }); return r };
const planDias = [{ dia: "2026-12-10", saldo: 9000, full: { saldo: 9000, total: 30000 }, pagado: null }, { dia: "2026-12-11", saldo: 6000, full: { saldo: 6000, total: 20000 }, pagado: null }];
const exito = rs => rs.filter(r => r.status === "fulfilled").length;
const motivos = rs => rs.filter(r => r.status === "rejected").map(r => r.reason && (r.reason.caja || r.reason.code || r.reason.message));
const chequear = (nombre, cond, det) => t(nombre + " · " + det, cond ? Promise.resolve() : Promise.reject(new Error(det)), "permitido");

await sembrar("c1", [["ab1", 5000]]);
{ const rs = await Promise.allSettled([dueno, socio].map(db_ => liquidar(db_, "c1", { modo: "todo", dias: planDias, cerrar: [{ id: "ab1", monto: 5000 }], saldo: 10000, nota: "Cobrado 10.000" }, { me: db_ === dueno ? "dueno" : "socio1", now: Date.now() })));
  const c = await contar("c1");
  await chequear("dos administradores saldan la misma cuenta al mismo tiempo: solo uno lo logra", exito(rs) === 1, `éxitos ${exito(rs)} · rechazo ${motivos(rs)}`);
  await chequear("…y el historial queda una sola vez", c.cero === 1 && c.liq === 2 && c.ops === 1, `saldo_cero ${c.cero} · liquidaciones ${c.liq} · operaciones ${c.ops}`);
  await chequear("…y el pago se cerró una vez", c.movs.length === 1 && c.movs[0].abierto === false, JSON.stringify(c.movs.map(m => m.abierto))); }

await sembrar("c2", []);
{ const rs = await Promise.allSettled([1, 2, 3, 4, 5].map(() => liquidar(dueno, "c2", { modo: "todo", dias: planDias, cerrar: [], saldo: 15000, nota: "" }, { me: "dueno", now: Date.now() })));
  const c = await contar("c2");
  await chequear("5 toques simultáneos del mismo administrador: una sola liquidación", exito(rs) === 1 && c.cero === 1 && c.liq === 2, `éxitos ${exito(rs)} · saldo_cero ${c.cero} · liquidaciones ${c.liq}`); }

await sembrar("c3", [["p1", 4000], ["p2", 20000]]);
{ const plan = { modo: "dias", dias: planDias, consumir: [{ id: "p1", monto: 4000 }, { id: "p2", monto: 20000 }] };
  const rs = await Promise.allSettled([dueno, socio, dueno].map(db_ => liquidar(db_, "c3", plan, { me: db_ === dueno ? "dueno" : "socio1", now: Date.now() })));
  const c = await contar("c3"); const p2 = c.movs.find(m => m.id === "p2");
  await chequear("'Pagó hasta ayer' en 3 conexiones a la vez: una sola liquidación", exito(rs) === 1 && c.liq === 2, `éxitos ${exito(rs)} · liquidaciones ${c.liq}`);
  await chequear("…los pagos parciales se usan una sola vez (15.000 de 24.000)", c.uso.length === 2 && c.uso.reduce((a, x) => a + x.monto, 0) === 15000 && p2.abierto === true && p2.monto === 9000, `usos ${c.uso.length} · total ${c.uso.reduce((a, x) => a + x.monto, 0)} · p2 ${p2.monto}`); }

await sembrar("c4", [["ab4", 3000]]);
{ const hoyPlan = [...planDias, { dia: "2026-12-12", saldo: 1500, full: { saldo: 1500, total: 5000 }, pagado: null }];
  const rs = await Promise.allSettled([liquidar(dueno, "c4", { modo: "todo", dias: hoyPlan, cerrar: [{ id: "ab4", monto: 3000 }], saldo: 13500 }, { me: "dueno", now: Date.now() }),
                                       liquidar(socio, "c4", { modo: "exhoy", dias: planDias, cerrar: [{ id: "ab4", monto: 3000 }], saldo: 12000 }, { me: "socio1", now: Date.now() })]);
  const c = await contar("c4");
  await chequear("'Saldar todo' y 'Saldar hasta ayer' al mismo tiempo por dos administradores: solo uno", exito(rs) === 1 && c.cero === 1, `éxitos ${exito(rs)} · saldo_cero ${c.cero}`); }

await sembrar("c5", []);
await liquidar(dueno, "c5", { modo: "dias", dias: planDias, consumir: [] }, { me: "dueno", now: Date.now() });
{ let e = null; try { await liquidar(dueno, "c5", { modo: "dias", dias: planDias, consumir: [] }, { me: "dueno", now: Date.now() }) } catch (x) { e = x }
  const c = await contar("c5");
  await chequear("repetir la misma liquidación después: se rechaza (ya liquidado) y no duplica", e && e.caja === "CAMBIO" && c.liq === 2, `rechazo ${e && e.caja} · liquidaciones ${c.liq}`); }
await no("delivery intenta liquidar su propia cuenta con la misma función", liquidar(gabi, "gabi", { modo: "dias", dias: [{ dia: "2026-12-20", saldo: 1, full: { saldo: 1, total: 1 }, pagado: null }], consumir: [] }, { me: "gabi", now: Date.now() }));

G("Gastos de la empresa (v233): anular en vez de borrar");
await ok("dueño carga un gasto de la empresa", setDoc(doc(dueno, "empresa/datos/gastos/eg1"), { valor: 50000, tipo: "premio", dia: "2026-12-19" }));
await ok("dueño corrige un gasto", updateDoc(doc(dueno, "empresa/datos/gastos/eg1"), { valor: 60000 }));
await ok("dueño anula el gasto (queda guardado)", updateDoc(doc(dueno, "empresa/datos/gastos/eg1"), { anulado: true, anulPor: "dueno", anulEm: 1 }));
await no("dueño modifica un gasto ya anulado", updateDoc(doc(dueno, "empresa/datos/gastos/eg1"), { valor: 1, anulado: false }));
await no("dueño BORRA un gasto de la empresa", deleteDoc(doc(dueno, "empresa/datos/gastos/eg1")));
await no("socio BORRA un gasto de la empresa", deleteDoc(doc(socio, "empresa/datos/gastos/eg1")));
await no("delivery lee los gastos de la empresa", getDoc(doc(gabi, "empresa/datos/gastos/eg1")));
await no("delivery carga un gasto de la empresa", setDoc(doc(gabi, "empresa/datos/gastos/eg2"), { valor: 1 }));
await ok("cierre del mes de la empresa sigue funcionando", setDoc(doc(dueno, "empresa/datos/meses/2026-12"), { total: 1 }));

G("Livro Financeiro Central (v233, etapa 1)");
const L = (x = {}) => ({ tipo: "pago", valor: -30000, dia: "2026-12-19", em: 1, por: "dueno", ...x });
await ok("dueño agrega una línea válida", setDoc(doc(dueno, "livro/gabi/mov/l1"), L()));
await ok("socio agrega una línea firmada por él", setDoc(doc(socio, "livro/gabi/mov/l2"), L({ tipo: "deuda", valor: 50000, por: "socio1" })));
await no("valor con decimales", setDoc(doc(dueno, "livro/gabi/mov/l3"), L({ valor: 100.5 })));
await no("valor como texto", setDoc(doc(dueno, "livro/gabi/mov/l4"), L({ valor: "100" })));
await no("tipo desconocido", setDoc(doc(dueno, "livro/gabi/mov/l5"), L({ tipo: "regalo" })));
await no("línea firmada por otro", setDoc(doc(dueno, "livro/gabi/mov/l6"), L({ por: "socio1" })));
await no("línea sin día", setDoc(doc(dueno, "livro/gabi/mov/l7"), { tipo: "pago", valor: -1, em: 1, por: "dueno" }));
await no("estorno sin decir qué corrige", setDoc(doc(dueno, "livro/gabi/mov/l8"), L({ tipo: "estorno", valor: 30000 })));
await ok("estorno que apunta a la línea original", setDoc(doc(dueno, "livro/gabi/mov/l9"), L({ tipo: "estorno", valor: 30000, estornoDe: "l1" })));
await no("dueño modifica una línea", updateDoc(doc(dueno, "livro/gabi/mov/l1"), { valor: 0 }));
await no("dueño reescribe una línea", setDoc(doc(dueno, "livro/gabi/mov/l1"), L({ valor: 0 })));
await no("dueño BORRA una línea", deleteDoc(doc(dueno, "livro/gabi/mov/l1")));
await no("delivery agrega una línea a su favor", setDoc(doc(gabi, "livro/gabi/mov/x"), L({ valor: -999999, por: "gabi" })));
await ok("delivery lee su libro", getDoc(doc(gabi, "livro/gabi/mov/l1")));
await no("Juan lee el libro de Gabi", getDoc(doc(juan, "livro/gabi/mov/l1")));
await sembrar("c6", [["p6", 4000]]);
{ const plan = { modo: "dias", dias: planDias, consumir: [{ id: "p6", monto: 4000 }], livro: true };
  const rs = await Promise.allSettled([dueno, socio].map(db_ => liquidar(db_, "c6", plan, { me: db_ === dueno ? "dueno" : "socio1", now: Date.now(), dia: "2026-12-19" })));
  let lin = []; await env.withSecurityRulesDisabled(async c => { lin = (await getDocs(collection(c.firestore(), "livro/c6/mov"))).docs.map(d => d.data()) });
  await chequear("liquidación concurrente con el Libro: una sola línea, por el dinero recibido (15.000 − 4.000 ya pagados)", exito(rs) === 1 && lin.length === 1 && lin[0].valor === -11000, `éxitos ${exito(rs)} · líneas ${lin.length} · valor ${lin[0] && lin[0].valor}`); }
await sembrar("c7", [["ab7", 2000]]);
{ const rs = await Promise.allSettled([1, 2, 3].map(() => liquidar(dueno, "c7", { modo: "todo", dias: planDias, cerrar: [{ id: "ab7", monto: 2000 }], saldo: 13000, livro: true }, { me: "dueno", now: Date.now(), dia: "2026-12-19" })));
  let lin = []; await env.withSecurityRulesDisabled(async c => { lin = (await getDocs(collection(c.firestore(), "livro/c7/mov"))).docs.map(d => d.data()) });
  await chequear("Saldar todo con el Libro, 3 toques a la vez: una sola línea de 13.000", exito(rs) === 1 && lin.length === 1 && lin[0].valor === -13000, `éxitos ${exito(rs)} · líneas ${lin.length}`); }

G("Compatibilidad: lo que hace el app v230 con las reglas nuevas");
await ok("v230 delivery: carga entrega (igual que v231)", setDoc(doc(gabi, "turnos/gabi/entregas/c230"), E()));
await ok("v230 delivery: anotado nace pendiente (igual que v231)", setDoc(doc(gabi, "turnos/gabi/entregas/c231"), E({ metodo: "anotado", conf: "pend" })));
await ok("v230 delivery: escribe su registro de cambios", setDoc(doc(gabi, "turnos/gabi/log/c230"), { por: "gabi", em: 5 }));
await ok("v230 delivery: consulta su cuenta", getDocs(collection(gabi, "liq/gabi/movs")));
await ok("v230 delivery: consulta sus días pagados", getDocs(collection(gabi, "liq/gabi/dias")));
await no("v230 dueño: \"quitar\" borraba el pago → ahora bloqueado", deleteDoc(doc(dueno, "liq/gabi/movs/m2")));
await no("v230 dueño: \"deshacer\" borraba el día → ahora bloqueado", deleteDoc(doc(dueno, "liq/gabi/dias/2026-12-01")));
await no("v230 dueño: cliente fijo borraba el descuento → ahora bloqueado", deleteDoc(doc(dueno, "liq/gabi/movs/fjX")));

const pasan = R.filter(r => r.ok).length;
console.log(`\n${pasan}/${R.length} pruebas pasaron · ${R.filter(r => r.esperado === "bloqueado").length} intentos no autorizados probados`);
writeFileSync("tests/resultado-reglas.json", JSON.stringify(R, null, 1));
await env.cleanup(); process.exit(pasan === R.length ? 0 : 1);
