// Pruebas de las reglas de Firestore (Fase 6 · v231) — acceso permitido y no permitido para cada operación.
// Corren contra el emulador de Firestore, nunca contra el proyecto real:
//   npm i -D firebase-tools @firebase/rules-unit-testing firebase
//   npx firebase emulators:exec --only firestore --project demo-caja "node tests/rules.test.mjs"
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, deleteDoc, getDoc } from "firebase/firestore";

const OWNER = { email: "tudeliveryd@gmail.com", email_verified: true };
const env = await initializeTestEnvironment({ projectId: "demo-caja", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const db = (uid, tok) => env.authenticatedContext(uid, tok || {}).firestore();
const dueno = db("dueno", OWNER), socio = db("socio1"), gabi = db("gabi"), juan = db("juan"), anon = env.unauthenticatedContext().firestore();
let n = 0, fallas = 0;
async function t(nombre, p) { n++; try { await p; console.log("PASA  · " + nombre) } catch (e) { fallas++; console.log("FALLA · " + nombre + " · " + e.message) } }
const ok = (nombre, p) => t(nombre, assertSucceeds(p)), no = (nombre, p) => t(nombre, assertFails(p));

await env.withSecurityRulesDisabled(async c => {
  const f = c.firestore();
  await setDoc(doc(f, "config/roles"), { socios: ["socio1"] });
  for (const u of ["gabi", "juan"]) await setDoc(doc(f, "turnos/" + u), { nome: u, aprobado: true });
  await setDoc(doc(f, "turnos/viejo"), { nome: "Viejo", aprobado: true, sinApp: true });
  await setDoc(doc(f, "turnos/gabi/entregas/legado"), { valor: 30000, metodo: "anotado", dia: "2026-01-05" });           // anotado antiguo, sin "conf"
  await setDoc(doc(f, "turnos/gabi/entregas/cam1"), { valor: 20000, metodo: "efectivo", estado: "camino", dia: hoy });
  await setDoc(doc(f, "turnos/gabi/entregas/pend1"), { valor: 40000, metodo: "anotado", conf: "pend", dia: hoy });
  await setDoc(doc(f, "turnos/gabi/log/l1"), { por: "gabi", acc: "editó", em: 1 });
  await setDoc(doc(f, "turnos/gabi/solicitudes/q1"), { tipo: "pagoqr", monto: 20000, estado: "pendiente" });
  await setDoc(doc(f, "turnos/gabi/cambios/c1"), { tipo: "editar", estado: "pendiente" });
  await setDoc(doc(f, "liq/gabi/dias/2026-12-01"), { monto: 9000, sentido: "paga" });
  await setDoc(doc(f, "liq/gabi/movs/m1"), { tipo: "abono", monto: 30000, abierto: true });
  await setDoc(doc(f, "liq/gabi/movs/fjX"), { tipo: "abono", monto: 5000, abierto: true, fijo: 1 });
  await setDoc(doc(f, "liq/gabi/hist/h1"), { tipo: "abono", monto: -30000, em: 1, por: "dueno" });
  await setDoc(doc(f, "liq/viejo/movs/v1"), { tipo: "abono", monto: 1000, abierto: true });
  await setDoc(doc(f, "turnos/viejo/log/vl"), { por: "viejo", em: 1 });
});
const E = (x = {}) => ({ valor: 25000, metodo: "efectivo", cliente: "C", dia: hoy, criadoEm: Date.now(), ...x });

// 1 · Anotados
await ok("delivery crea anotado pendiente", setDoc(doc(gabi, "turnos/gabi/entregas/a1"), E({ metodo: "anotado", conf: "pend" })));
await no("delivery NO crea anotado ya confirmado", setDoc(doc(gabi, "turnos/gabi/entregas/a2"), E({ metodo: "anotado", conf: "ok" })));
await no("delivery NO crea anotado sin estado (sin \"pend\")", setDoc(doc(gabi, "turnos/gabi/entregas/a3"), E({ metodo: "anotado" })));
await no("delivery NO crea anotado marcado \"no llegó\"", setDoc(doc(gabi, "turnos/gabi/entregas/a4"), E({ metodo: "anotado", conf: "no" })));
await no("delivery NO confirma su anotado", updateDoc(doc(gabi, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await ok("dueño confirma anotado", updateDoc(doc(dueno, "turnos/gabi/entregas/pend1"), { conf: "ok" }));
await ok("socio confirma anotado", updateDoc(doc(socio, "turnos/gabi/entregas/pend1"), { conf: "no" }));
await ok("pedido en camino se crea sin conf", setDoc(doc(gabi, "turnos/gabi/entregas/cam2"), E({ metodo: "anotado", estado: "camino" })));
await ok("delivery finaliza pedido en camino como anotado pendiente", updateDoc(doc(gabi, "turnos/gabi/entregas/cam1"), { estado: "ok", metodo: "anotado", conf: "pend" }));
await no("delivery NO finaliza en camino como anotado confirmado", updateDoc(doc(gabi, "turnos/gabi/entregas/cam2"), { estado: "ok", conf: "ok" }));
await no("delivery NO toca un anotado antiguo", updateDoc(doc(gabi, "turnos/gabi/entregas/legado"), { conf: "pend" }));
await ok("dueño lee el anotado antiguo (sigue contando como confirmado)", getDoc(doc(dueno, "turnos/gabi/entregas/legado")));
// otros datos de entregas que afectan el dinero
await no("delivery NO carga cliente fijo (sin comisión)", setDoc(doc(gabi, "turnos/gabi/entregas/f1"), E({ metodo: "fijo" })));
await no("delivery NO carga valor negativo", setDoc(doc(gabi, "turnos/gabi/entregas/neg"), E({ valor: -50000 })));
await ok("delivery carga efectivo normal", setDoc(doc(gabi, "turnos/gabi/entregas/e1"), E()));
await ok("delivery carga pedido pago", setDoc(doc(gabi, "turnos/gabi/entregas/p1"), E({ metodo: "pagado" })));
await no("delivery NO carga en la cuenta de otro", setDoc(doc(gabi, "turnos/juan/entregas/x"), E()));
await no("delivery NO lee entregas de otro", getDoc(doc(gabi, "turnos/juan/entregas/x")));
await no("sin sesión no lee nada", getDoc(doc(anon, "turnos/gabi/entregas/e1")));

// 2 · Historial financiero
await ok("delivery lee su historial", getDoc(doc(gabi, "liq/gabi/hist/h1")));
await no("delivery NO lee historial de otro", getDoc(doc(juan, "liq/gabi/hist/h1")));
await no("delivery NO crea registros en su historial", setDoc(doc(gabi, "liq/gabi/hist/h2"), { tipo: "abono", monto: -900000, em: 2, por: "gabi" }));
await no("delivery NO modifica su historial", updateDoc(doc(gabi, "liq/gabi/hist/h1"), { monto: 0 }));
await no("delivery NO borra su historial", deleteDoc(doc(gabi, "liq/gabi/hist/h1")));
await ok("dueño agrega registro con su firma", setDoc(doc(dueno, "liq/gabi/hist/h3"), { tipo: "liquidacion", monto: 9000, em: 3, por: "dueno" }));
await no("dueño NO agrega registro con firma de otro", setDoc(doc(dueno, "liq/gabi/hist/h4"), { tipo: "liquidacion", monto: 9000, em: 3, por: "gabi" }));
await no("dueño NO modifica el historial", updateDoc(doc(dueno, "liq/gabi/hist/h1"), { monto: 0 }));
await no("dueño NO borra el historial", deleteDoc(doc(dueno, "liq/gabi/hist/h1")));
await no("socio NO borra el historial", deleteDoc(doc(socio, "liq/gabi/hist/h1")));
await ok("traspaso copia el historial marcado", setDoc(doc(dueno, "liq/gabi/hist/t1"), { tipo: "abono", monto: 1, em: 1, por: "viejo", trasDe: "viejo", trasPor: "dueno" }));

// 3 · Cuentas, pagos y liquidaciones
await ok("delivery lee su cuenta (pagos)", getDoc(doc(gabi, "liq/gabi/movs/m1")));
await no("delivery NO lee la cuenta de otro", getDoc(doc(juan, "liq/gabi/movs/m1")));
await no("delivery NO registra un pago a su favor", setDoc(doc(gabi, "liq/gabi/movs/m9"), { tipo: "abono", monto: 500000, abierto: true }));
await no("delivery NO cambia el monto de un pago", updateDoc(doc(gabi, "liq/gabi/movs/m1"), { monto: 999999 }));
await no("delivery NO marca un día como pagado", setDoc(doc(gabi, "liq/gabi/dias/" + hoy), { monto: 0, sentido: "paga" }));
await no("delivery NO deshace una liquidación", deleteDoc(doc(gabi, "liq/gabi/dias/2026-12-01")));
await ok("dueño registra pago", setDoc(doc(dueno, "liq/gabi/movs/m2"), { tipo: "abono", monto: 10000, abierto: true }));
await ok("dueño quita (anula) un pago", updateDoc(doc(dueno, "liq/gabi/movs/m1"), { abierto: false, anulado: true }));
await no("dueño NO borra un pago (se anula)", deleteDoc(doc(dueno, "liq/gabi/movs/m2")));
await ok("descuento automático de cliente fijo se puede rehacer", deleteDoc(doc(dueno, "liq/gabi/movs/fjX")));
await ok("traspaso de cuenta sin app borra sus pagos viejos", deleteDoc(doc(dueno, "liq/viejo/movs/v1")));
await ok("dueño liquida un día", setDoc(doc(dueno, "liq/gabi/dias/2026-12-02"), { monto: 9000, sentido: "paga" }));
await ok("dueño deshace una liquidación", deleteDoc(doc(dueno, "liq/gabi/dias/2026-12-02")));
await ok("socio liquida un día", setDoc(doc(socio, "liq/gabi/dias/2026-12-03"), { monto: 9000, sentido: "paga" }));
await no("delivery NO cambia su comisión (perfil)", updateDoc(doc(gabi, "turnos/gabi"), { pct: 0 }));
await no("delivery NO cambia la configuración de comisiones", setDoc(doc(gabi, "config/comisiones"), { por: { gabi: 0 } }));
await no("delivery NO se hace socio", setDoc(doc(gabi, "config/roles"), { socios: ["gabi"] }));

// 4 · Registro de cambios (auditoría)
await ok("delivery agrega al registro con su firma", setDoc(doc(gabi, "turnos/gabi/log/l2"), { por: "gabi", acc: "editó", em: 2 }));
await no("delivery NO firma por otro", setDoc(doc(gabi, "turnos/gabi/log/l3"), { por: "dueno", acc: "editó", em: 2 }));
await no("delivery NO modifica el registro", updateDoc(doc(gabi, "turnos/gabi/log/l1"), { acc: "nada" }));
await no("delivery NO borra el registro", deleteDoc(doc(gabi, "turnos/gabi/log/l1")));
await no("dueño NO borra registro de cuenta activa", deleteDoc(doc(dueno, "turnos/gabi/log/l1")));
await ok("traspaso borra registro de cuenta sin app", deleteDoc(doc(dueno, "turnos/viejo/log/vl")));

// 5 · Solicitudes y pedidos de cambio
await ok("delivery pide pago por QR", setDoc(doc(gabi, "turnos/gabi/solicitudes/q2"), { tipo: "pagoqr", monto: 15000, estado: "pendiente" }));
await no("delivery NO crea solicitud ya aprobada", setDoc(doc(gabi, "turnos/gabi/solicitudes/q3"), { tipo: "pagoqr", monto: 15000, estado: "listo" }));
await no("delivery NO cambia el monto del pago por QR", updateDoc(doc(gabi, "turnos/gabi/solicitudes/q1"), { monto: 200000 }));
await no("delivery NO aprueba su solicitud", updateDoc(doc(gabi, "turnos/gabi/solicitudes/q1"), { estado: "listo" }));
await ok("dueño confirma la solicitud", updateDoc(doc(dueno, "turnos/gabi/solicitudes/q1"), { estado: "listo" }));
await no("delivery NO aprueba su pedido de cambio", updateDoc(doc(gabi, "turnos/gabi/cambios/c1"), { estado: "aprobado" }));
await ok("dueño resuelve el pedido de cambio", updateDoc(doc(dueno, "turnos/gabi/cambios/c1"), { estado: "aprobado" }));

// 6 · Lo que sigue igual (no se bloquea)
await ok("delivery guarda gastos", setDoc(doc(gabi, "turnos/gabi/gastos/g1"), { valor: 10000, dia: hoy }));
await ok("delivery abre su caja", setDoc(doc(gabi, "turnos/gabi/caja/" + hoy), { dia: hoy, abre: 50000 }));
await ok("delivery borra su caja de hoy", deleteDoc(doc(gabi, "turnos/gabi/caja/" + hoy)));
await ok("delivery anota transferencia por cobrar", setDoc(doc(gabi, "turnos/gabi/pendientes/p1"), { cliente: "C", monto: 1 }));
await ok("delivery escribe en el chat", setDoc(doc(gabi, "turnos/gabi/chat/c1"), { txt: "hola" }));
await ok("delivery borra un pedido en camino", deleteDoc(doc(gabi, "turnos/gabi/entregas/cam2")));
await no("delivery NO escribe en el chat de otro", setDoc(doc(gabi, "turnos/juan/chat/c1"), { txt: "hola" }));
await ok("dueño lee premios", getDoc(doc(dueno, "liq/gabi/premios/x")));

console.log(`\n${n - fallas}/${n} pruebas pasaron`);
await env.cleanup(); process.exit(fallas ? 1 : 0);
