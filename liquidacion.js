/* Caja de Entregas · v232/v233 · liquidación idempotente (Tu Delivery)
   Una liquidación (Pagó este día, Pagó hasta ayer, Marcar pagado, Saldar todo) es UNA transacción de Firestore:
   - lee los días, los pagos a cerrar y los pagos parciales a usar;
   - si algo no está como se mostró en pantalla (otro administrador ya liquidó, un pago cambió…), no escribe nada;
   - si todo coincide, escribe días, pagos e historial juntos, con identificadores fijos derivados de la operación.
   Dos administradores o dos toques al mismo tiempo: Firestore serializa las transacciones; la segunda se repite,
   ve que ya está liquidado y se cancela. El historial queda registrado una sola vez.
   Este archivo lo usa el app (index.html) y también las pruebas en el emulador de Firebase (tests/rules.test.mjs). */
(function (g) {
  "use strict";
  // huella corta y estable de un texto (cyrb53)
  function huella(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  // lo ya liquidado de un día, con signo (+ el delivery pagó · − la empresa le pagó)
  function conSigno(p, saldo) {
    const m = Math.round(p.monto || 0);
    return p.sentido === "recibe" ? -m : p.sentido === "paga" ? m : (saldo < 0 ? -m : m);
  }
  function error(codigo) { const e = new Error(codigo); e.caja = codigo; return e; }

  /* plan = {
       modo: "dias" | "todo" | "exhoy",
       dias: [{dia, saldo (lo que falta), full:{saldo,total}, pagado (lo ya liquidado con signo, o null)}],
       consumir: [{id, monto}]   pagos parciales abiertos, del más viejo al más nuevo (solo modo "dias")
       cerrar:   [{id, monto}]   pagos/deudas que se cierran (Saldar todo)
       saldo, nota               (Saldar todo) }
     opt = {me, now} */
  async function liquidar(db, u, plan, opt) {
    const dias = plan.dias || [], consumir = plan.consumir || [], cerrar = plan.cerrar || [];
    const op = huella(u + "|" + plan.modo + "|" + JSON.stringify(dias.map(x => [x.dia, x.pagado == null ? null : x.pagado, Math.round(x.full.saldo)])) + "|" + JSON.stringify(cerrar.map(m => [m.id, m.monto])));
    const now = opt.now, me = opt.me;
    return db.runTransaction(async tx => {
      const dRef = dias.map(x => db.doc("liq/" + u + "/dias/" + x.dia));
      const cRef = cerrar.map(m => db.doc("liq/" + u + "/movs/" + m.id));
      const aRef = consumir.map(m => db.doc("liq/" + u + "/movs/" + m.id));
      const marca = plan.modo === "dias" ? null : db.doc("liq/" + u + "/hist/cero_" + op);
      // 1 · lecturas
      const dSn = []; for (const r of dRef) dSn.push(await tx.get(r));
      const cSn = []; for (const r of cRef) cSn.push(await tx.get(r));
      const aSn = []; for (const r of aRef) aSn.push(await tx.get(r));
      const mSn = marca ? await tx.get(marca) : null;
      // 2 · todo tiene que estar exactamente como se mostró
      if (mSn && mSn.exists) throw error("YA");
      dias.forEach((x, i) => {
        const s = dSn[i], d = s.exists ? s.data() : null;
        const actual = d && !d.anulado ? conSigno(d, x.full.saldo) : null;
        if (actual !== (x.pagado == null ? null : x.pagado)) throw error("CAMBIO");
      });
      cerrar.forEach((m, i) => { const d = cSn[i].exists ? cSn[i].data() : null; if (!d || !d.abierto || d.monto !== m.monto) throw error("CAMBIO"); });
      consumir.forEach((m, i) => { const d = aSn[i].exists ? aSn[i].data() : null; if (!d || !d.abierto || d.monto !== m.monto) throw error("CAMBIO"); });
      // 3 · escrituras (historial con identificadores fijos de esta operación)
      const hist = (id, e) => tx.set(db.doc("liq/" + u + "/hist/" + id), Object.assign({}, e, { em: now, por: me, op }));
      let falta = 0;
      dias.forEach((x, i) => {
        const s = dSn[i], prev = s.exists && !s.data().anulado ? s.data() : null, full = x.full;
        const doc = { dia: x.dia, monto: Math.abs(Math.round(full.saldo)), sentido: full.saldo >= 0 ? "paga" : "recibe", total: full.total, pagadoEm: now, por: me, op };
        if (prev) { doc.ant = { monto: prev.monto || 0, sentido: prev.sentido || "", pagadoEm: prev.pagadoEm || 0 }; doc.ajuste = Math.round(full.saldo) - conSigno(prev, full.saldo); }
        tx.set(dRef[i], doc);
        hist("liq_" + x.dia + "_" + op, Object.assign({ tipo: prev ? "ajuste_liq" : "liquidacion", dia: x.dia, monto: prev ? doc.ajuste : Math.round(full.saldo), total: full.total }, prev ? { ant: doc.ant } : {}));
        falta += Math.round(x.saldo);
      });
      let usado = 0;
      if (consumir.length && falta > 0) {
        let resta = falta;
        consumir.forEach((m, i) => {
          if (resta <= 0) return;
          if (m.monto <= resta) { tx.set(aRef[i], { abierto: false, cerradoEm: now, usadoEnDias: true, op }, { merge: true }); hist("uso_" + m.id + "_" + op, { tipo: "uso_abono", monto: m.monto, ref: m.id }); resta -= m.monto; usado += m.monto; }
          else { const nuevo = m.monto - resta; tx.set(aRef[i], { monto: nuevo, montoOrig: aSn[i].data().montoOrig || m.monto, op }, { merge: true }); hist("uso_" + m.id + "_" + op, { tipo: "uso_abono", monto: resta, ref: m.id, resto: nuevo }); usado += resta; resta = 0; }
        });
      }
      cerrar.forEach((m, i) => tx.set(cRef[i], { abierto: false, cerradoEm: now, op }, { merge: true }));
      if (marca) tx.set(marca, { tipo: "saldo_cero", monto: -Math.round(plan.saldo || 0), nota: plan.nota || "", em: now, por: me, op });
      // v233 · Livro Financeiro Central (desligado hasta aprobar el modo sombra): el dinero recibido en esta liquidación,
      // en la misma transacción y con identificador fijo → una sola línea aunque haya concurrencia.
      if (plan.livro) {
        const recibido = plan.modo === "dias" ? falta - usado : Math.round(plan.saldo || 0);
        if (recibido !== 0) tx.set(db.doc("livro/" + u + "/mov/liq_" + op), { tipo: "liquidacion", valor: -recibido, dia: opt.dia || "", em: now, por: me, op, ref: "liq/" + u + "/dias" });
      }
      return { op, usado };
    });
  }
  g.CajaLiq = { liquidar, huella, conSigno };
})(typeof window !== "undefined" ? window : globalThis);
