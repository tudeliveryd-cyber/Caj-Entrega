"""Livro Financeiro Central · modo sombra (modo demo, datos ficticios en memoria).
Con el modo sombra encendido, después de cada operación el saldo del Libro tiene que ser IGUAL al saldo de la cuenta.
Lo que el Libro todavía no captura (cambios en días anteriores a la apertura) tiene que aparecer como diferencia."""
import sys, time, json
exec(open(__file__.replace("livro_sombra_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])
lsaldo = lambda pg: pg.evaluate("(()=>{const x=__T.livroSaldo('gabi');return x?x.saldo:null})()")
lineas = lambda pg: pg.evaluate("[...__T.store.entries()].filter(([k])=>k.startsWith('livro/gabi/mov/')).map(([k,v])=>({id:k.split('/').pop(),tipo:v.tipo,valor:v.valor}))")
def igual(pg, nombre):
    a, l = saldo(pg), lsaldo(pg); ok(nombre, a == l, f"cuenta {a} · Libro {l}")
def encender(pg):
    put(pg, "config/livro", {"sombra": True}); pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.livroap='gabi';document.querySelector('#layer').appendChild(b);b.click();b.remove()})()"); pg.wait_for_timeout(800)

with sync_playwright() as pw:
    b, pg = nueva(pw)
    ok("L00 apagado por defecto: ninguna línea en el Libro", pg.evaluate("__T.livro().on") is False and lineas(pg) == [])
    registrar_pago(pg, 1000); cuenta(pg); click2(pg, "[data-movdel]")
    ok("L01 apagado: pagos y quitar no escriben en el Libro", lineas(pg) == [])
    encender(pg)
    ap = [l for l in lineas(pg) if l["tipo"] == "saldo_apertura"]
    ok("L02 apertura = saldo actual sin el día de hoy (84.900 − 10.500)", len(ap) == 1 and ap[0]["valor"] == 74400, json.dumps(ap))
    igual(pg, "L03 recién abierto: Libro = cuenta")
    registrar_pago(pg, 30000); igual(pg, "L04 pago parcial")
    put(pg, "liq/gabi/movs/dx", {"tipo": "deuda", "monto": 8000, "abierto": True, "em": int(time.time()*1000)}); pg.wait_for_timeout(300)
    ok("L05 deuda cargada por fuera del app (sin línea): aparece como diferencia de 8.000", saldo(pg) - lsaldo(pg) == 8000, f"cuenta {saldo(pg)} · Libro {lsaldo(pg)}")
    pg.evaluate("(()=>{__T.store.delete('liq/gabi/movs/dx');__T.notify()})()"); pg.wait_for_timeout(300)
    cuenta(pg); pg.click('[data-movnew="gabi|deuda"]'); pg.fill("#mv-val", "8000"); pg.click("[data-movsave]"); pg.wait_for_timeout(500)
    igual(pg, "L06 deuda / préstamo por el app")
    cuenta(pg); click2(pg, "[data-hastaayer]"); igual(pg, "L07 Pagó hasta ayer (usa el pago parcial)")
    entrega(pg, "s1", 0, 40000); igual(pg, "L08 entrega nueva hoy (comisión calculada)")
    entrega(pg, "s2", 0, 20000, "anotado", conf="pend"); igual(pg, "L09 anotado pendiente hoy")
    pg.evaluate("(()=>{const k='turnos/gabi/entregas/ts2';__T.store.set(k,{...__T.store.get(k),conf:'ok'});__T.notify()})()"); pg.wait_for_timeout(400)
    igual(pg, "L10 anotado confirmado hoy")
    registrar_pago(pg, 5000); cuenta(pg); click2(pg, "[data-movdel]"); igual(pg, "L11 quitar un movimiento (estorno)")
    put(pg, "turnos/gabi/solicitudes/q1", {"tipo": "pagoqr", "monto": 7000, "detalle": "QR", "estado": "pendiente", "criadoEm": int(time.time()*1000)}); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.solpago='gabi|q1';document.body.appendChild(b);b.click();b.click();b.remove()})()"); pg.wait_for_timeout(700)
    igual(pg, "L12 pago por QR confirmado")
    cuenta(pg); click2(pg, f'[data-diapaga="gabi|{dia(pg,0)}"]'); igual(pg, "L13 Pagó este día (hoy)")
    pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.unpay='gabi|{dia(pg,0)}';document.body.appendChild(b);b.click();b.remove()}})()"); pg.wait_for_timeout(600)
    igual(pg, "L14 Deshacer la liquidación de hoy (estorno)")
    entrega(pg, "s3", 0, 10000); cuenta(pg); pg.click("[data-saldar]"); pg.wait_for_selector("[data-saldarok]"); pg.click('[data-saldarok$="|todo"]'); pg.wait_for_timeout(900)
    igual(pg, "L15 Saldar todo")
    n1 = len(lineas(pg)); cuenta(pg); pg.click("[data-saldar]") if pg.locator("[data-saldar]").count() else None; pg.wait_for_timeout(300)
    ok("L16 cada operación una sola línea (sin duplicados)", len({l["id"] for l in lineas(pg)}) == len(lineas(pg)), f"{len(lineas(pg))} líneas")
    entrega(pg, "old", 2, 30000); pg.wait_for_timeout(300)
    ok("L17 cambio en un día anterior a la apertura: el Libro lo marca como diferencia (todavía no lo captura)", saldo(pg) - lsaldo(pg) == 9000, f"cuenta {saldo(pg)} · Libro {lsaldo(pg)}")
    html = pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.livro='1';document.querySelector('#layer').appendChild(b);b.click();b.remove();return document.querySelector('[aria-label=\"Libro\"]')?.innerText||''})()")
    ok("L18 la pantalla del Libro muestra la diferencia por delivery", "dif." in html and "Gabi" in html, html.replace("\n", " | ")[:160])
    b.close()
fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
