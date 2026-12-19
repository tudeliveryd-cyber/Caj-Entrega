/* Caja de Entregas · v233 · ¿qué reglas están publicadas en el Firebase?
   El app del dueño intenta BORRAR documentos que NO existen (borrar algo inexistente no cambia ningún dato):
   - turnos/<dueño>/alertas/diag-regras-x9 : las reglas v231 lo permiten (no hace nada); v232 y v233 lo niegan.
   - empresa/datos/gastos/diag-regras-x9   : v231 y v232 lo permiten (no hace nada); v233 lo niega.
   Así se sabe qué versión de reglas está en vigor, sin leer el Console y sin tocar datos reales.
   Lo usan el app (index.html) y las pruebas en el emulador (tests/diag_regras.test.mjs). */
(function (g) {
  "use strict";
  async function negado(p) { try { await p; return false; } catch (e) { if (e && (e.code === "permission-denied" || /PERMISSION_DENIED/.test(String(e.message || "")))) return true; throw e; } }
  async function versionReglas(db, me) {
    const a = await negado(db.doc("turnos/" + me + "/alertas/diag-regras-x9").delete());
    if (!a) return "v231";
    const b = await negado(db.doc("empresa/datos/gastos/diag-regras-x9").delete());
    return b ? "v233" : "v232";
  }
  g.CajaDiag = { versionReglas };
})(typeof window !== "undefined" ? window : globalThis);
