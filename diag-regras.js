/* Caja de Entregas · v233 · ¿qué reglas están publicadas en el Firebase?
   Solo para dueño y socios. El app intenta BORRAR un documento que NO existe:
   - turnos/<admin>/alertas/<id> : las reglas v231 lo permiten (no hace nada); v232 y v233 lo niegan.
   - empresa/datos/gastos/<id>   : v231 y v232 lo permiten (no hace nada); v233 lo niega.
   Seguridad (no puede borrar nada real):
   1. el id es nuevo en cada prueba ("diag-" + hora + azar): no coincide con ningún id del app;
   2. cada intento es una transacción: lee el documento y, si existe, se detiene SIN borrar;
      Firestore solo acepta el borrado si el documento sigue sin existir al confirmar (si alguien lo creó, la transacción falla).
   Lo usan el app (index.html, Ajustes › Reglas de seguridad) y las pruebas del emulador (tests/diag_regras.test.mjs). */
(function (g) {
  "use strict";
  const nuevoId = () => "diag-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  const esNegado = e => !!e && (e.code === "permission-denied" || /PERMISSION_DENIED/.test(String(e.message || "")));
  async function intentar(db, ruta) {
    const ref = db.doc(ruta);
    try {
      await db.runTransaction(async tx => {
        const s = await tx.get(ref);
        if (s.exists) { const e = new Error("existe"); e.caja = "EXISTE"; throw e; }
        tx.delete(ref);
      });
      return "permitido";
    } catch (e) {
      if (e && e.caja === "EXISTE") throw new Error("El documento de prueba existe: no se borró nada y no se puede concluir.");
      if (esNegado(e)) return "negado";
      throw e;
    }
  }
  async function versionReglas(db, me) {
    if (!me) throw new Error("sin usuario");
    if (await intentar(db, "turnos/" + me + "/alertas/" + nuevoId()) === "permitido") return "v231";
    return (await intentar(db, "empresa/datos/gastos/" + nuevoId())) === "negado" ? "v233" : "v232";
  }
  g.CajaDiag = { versionReglas, _intentar: intentar };
})(typeof window !== "undefined" ? window : globalThis);
