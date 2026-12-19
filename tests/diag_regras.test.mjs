// Verificador de "qué reglas están publicadas" (diag-regras.js) contra las reglas v231, v232 y v233 en el emulador.
// Datos ficticios. Comprueba también que el verificador NO cambia ningún dato.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
new Function(readFileSync("diag-regras.js", "utf8"))(); const { versionReglas } = globalThis.CajaDiag;
const casos = [["v231", "tests/compat/firestore-v231.rules"], ["v232", "tests/compat/firestore-v232.rules"], ["v233", "firestore.rules"]];
const R = []; const t = (n, c, extra = "") => { R.push(c ? 1 : 0); console.log((c ? "PASA  · " : "FALLA · ") + n + (extra ? " · " + extra : "")) };
let port = 8080;
for (const [esperado, archivo] of casos) {
  const env = await initializeTestEnvironment({ projectId: "demo-diag-" + esperado, firestore: { rules: readFileSync(archivo, "utf8"), host: "127.0.0.1", port } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc("config/roles").set({ socios: ["socio-ficticio"] });
    await f.doc("turnos/uid-teste-001").set({ nome: "Dueño ficticio", aprobado: true });
    await f.doc("turnos/uid-teste-001/alertas/real").set({ tipo: "permiso", em: 1 });
    await f.doc("empresa/datos/gastos/g1").set({ valor: 1000, dia: "2026-12-01" }); });
  const snap = async () => { let out = null; await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); const l = [];
    for (const p of ["turnos/uid-teste-001/alertas", "turnos/socio-ficticio/alertas", "empresa/datos/gastos"]) { const s = await f.collection(p).get(); s.forEach(d => l.push(p + "/" + d.id + JSON.stringify(d.data()))) } out = l.sort().join("|") }); return out };
  const antes = await snap();
  console.log(`## Reglas ${esperado} (${archivo})`);
  const dueno = env.authenticatedContext("uid-teste-001", { email: "tudeliveryd@gmail.com", email_verified: true }).firestore();
  const socio = env.authenticatedContext("socio-ficticio").firestore();
  let v1, v2; try { v1 = await versionReglas(dueno, "uid-teste-001") } catch (e) { v1 = "error " + e.message }
  try { v2 = await versionReglas(socio, "socio-ficticio") } catch (e) { v2 = "error " + e.message }
  t(`dueño ficticio: el verificador dice ${esperado}`, v1 === esperado, "dijo " + v1);
  t(`socio ficticio: el verificador dice ${esperado}`, v2 === esperado, "dijo " + v2);
  const despues = await snap();
  t("ningún dato cambió (los documentos existentes siguen iguales y no se creó nada)", typeof antes === "string" && antes.length > 0 && antes === despues, `antes ${antes && antes.split("|").length} docs · después ${despues && despues.split("|").length}`);
  await env.cleanup();
}
const n = R.reduce((a, b) => a + b, 0); console.log(`\n${n}/${R.length} pruebas pasaron (verificador de reglas publicadas)`);
process.exit(n === R.length ? 0 : 1);
