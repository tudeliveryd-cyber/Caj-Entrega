"""Pruebas automáticas de la Fase 2 (v231) · corren SOLO en modo demo (datos en memoria, nunca Firebase real).
Uso: python3 -m http.server 8765 (en la carpeta del app) y luego python3 tests/fase2_test.py"""
import sys, json, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8765/index.html?demo"
OWNER = "tudeliveryd@gmail.com"
RES = []

def ok(nombre, cond, det=""):
    RES.append((nombre, bool(cond), det)); print(("PASA " if cond else "FALLA") + " · " + nombre + (" · " + det if det else ""))

def nueva(pw):
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 420, "height": 900})
    pg.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
    pg.on("pageerror", lambda e: print("  [error en la página]", e))
    pg.goto(URL); pg.wait_for_function("window.__T")
    pg.evaluate(f"__T.login('{OWNER}')"); pg.wait_for_function("__T.S.owner===true && __T.S.items.size>5", timeout=15000)
    pg.wait_for_timeout(600)
    return b, pg

saldo = lambda pg: pg.evaluate("__T.cuenta('gabi').saldo")
dias = lambda pg: pg.evaluate("__T.cuenta('gabi').dias.map(x=>({dia:x.dia,saldo:x.s.saldo,pagado:x.pagado??null}))")
abiertos = lambda pg: pg.evaluate("__T.cuenta('gabi').ms.map(m=>({tipo:m.tipo,monto:m.monto}))")
hist = lambda pg: pg.evaluate("[...__T.store.entries()].filter(([k])=>k.startsWith('liq/gabi/hist/')).map(([,v])=>v)")
movdocs = lambda pg: pg.evaluate("[...__T.store.entries()].filter(([k])=>k.startsWith('liq/gabi/movs/')).map(([k,v])=>({id:k,...v}))")
put = lambda pg, path, d: pg.evaluate("([p,d])=>{__T.store.set(p,d);__T.notify()}", [path, d])
dia = lambda pg, n: pg.evaluate(f"(()=>{{const d=new Date();d.setDate(d.getDate()-{n});return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}})()")

def cuenta(pg):
    pg.evaluate("document.querySelector('#layer').innerHTML=''"); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.cuenta='gabi';document.body.appendChild(b);b.click();b.remove()})()")
    pg.wait_for_selector(".cta-big")

def click2(pg, sel, espera=500):
    """botones con confirmación: primer toque arma, segundo ejecuta"""
    pg.click(sel); pg.wait_for_timeout(80); pg.click(sel); pg.wait_for_timeout(espera)

def registrar_pago(pg, monto, doble=False):
    cuenta(pg); pg.click('[data-movnew="gabi|abono"]'); pg.fill("#mv-val", str(monto))
    if doble:  # dos toques en el mismo instante (lo que pasa con un toque doble)
        pg.evaluate("(()=>{const b=document.querySelector('[data-movsave]');b.click();b.click()})()")
    else:
        pg.click("[data-movsave]")
    pg.wait_for_timeout(500)

def entrega(pg, idx, n, valor, metodo="efectivo", **extra):
    d = dia(pg, n); put(pg, f"turnos/gabi/entregas/t{idx}", {"valor": valor, "metodo": metodo, "cliente": "Test " + idx, "obs": "", "dia": d, "criadoEm": int(time.time()*1000), **extra})
    pg.wait_for_timeout(400)

with sync_playwright() as pw:
    # 1 · base: comisión 30 %
    b, pg = nueva(pw)
    ok("T01 comisión 30 % de la cuenta base", saldo(pg) == 84900, f"saldo {saldo(pg)} (esperado 84.900 = 30 % de 283.000)")

    # 2 · pago parcial + Pagó hasta ayer: el pago se usa, no se descuenta dos veces
    registrar_pago(pg, 30000)
    ok("T02 pago parcial baja el saldo", saldo(pg) == 54900, f"saldo {saldo(pg)}")
    cuenta(pg); click2(pg, "[data-hastaayer]")
    ok("T03 Pagó hasta ayer usa el pago parcial (queda solo hoy)", saldo(pg) == 10500 and abiertos(pg) == [], f"saldo {saldo(pg)} · pagos abiertos {abiertos(pg)}")
    hs = hist(pg)
    ok("T04 historial registra liquidaciones y uso del pago", sum(h["tipo"] == "liquidacion" for h in hs) == 3 and any(h["tipo"] == "uso_abono" and h["monto"] == 30000 for h in hs), f"{len(hs)} registros")

    # 3 · entrega nueva en un día ya liquidado → solo la diferencia
    entrega(pg, "a", 1, 20000)
    dd = [x for x in dias(pg) if x["dia"] == dia(pg, 1)]
    ok("T05 entrega nueva en día liquidado cobra solo la diferencia", dd and dd[0]["saldo"] == 6000 and dd[0]["pagado"] == 31500 and saldo(pg) == 16500, f"día {dd} · saldo {saldo(pg)}")

    cuenta(pg); pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.hist='gabi';document.querySelector('#layer .sheet').appendChild(b);b.click()})()")
    pg.wait_for_selector(".ht-wide", timeout=8000); txt = pg.inner_text(".ht-wide")
    ok("T22 pantalla Historial del delivery muestra el mismo saldo que la cuenta", "16.500" in txt, txt.replace("\n", " "))

    # 4 · anotado confirmado después de liquidar
    entrega(pg, "b", 2, 50000, "anotado", conf="pend")
    dd = [x for x in dias(pg) if x["dia"] == dia(pg, 2)]
    ok("T06 anotado pendiente agregado después: diferencia 15.000", dd and dd[0]["saldo"] == 15000, f"{dd}")
    pg.evaluate("([p])=>{__T.store.set(p,{...__T.store.get(p),conf:'ok'});__T.notify()}", ["turnos/gabi/entregas/tb"]); pg.wait_for_timeout(400)
    dd = [x for x in dias(pg) if x["dia"] == dia(pg, 2)]
    ok("T07 anotado confirmado después: la empresa devuelve 35.000", dd and dd[0]["saldo"] == -35000, f"{dd}")
    pg.evaluate("([p])=>{__T.store.set(p,{...__T.store.get(p),conf:'ok'});__T.notify()}", ["turnos/gabi/entregas/tb"]); pg.wait_for_timeout(400)
    dd2 = [x for x in dias(pg) if x["dia"] == dia(pg, 2)]
    ok("T08 confirmar el mismo anotado dos veces no cambia nada", dd2 == dd, f"{dd2}")

    # 5 · Pagó este día sobre un día con diferencia: guarda el día completo y usa pagos solo por la diferencia
    registrar_pago(pg, 10000)
    cuenta(pg); click2(pg, f'[data-diapaga="gabi|{dia(pg,1)}"]')
    dd = [x for x in dias(pg) if x["dia"] == dia(pg, 1)]
    ab = abiertos(pg)
    liq = pg.evaluate(f"__T.store.get('liq/gabi/dias/{dia(pg,1)}')")
    ok("T09 Pagó este día en día con diferencia: usa 6.000 del pago y deja 4.000", not dd and ab == [{"tipo": "abono", "monto": 4000}] and liq["monto"] == 37500 and liq.get("ajuste") == 6000, f"pagos abiertos {ab} · liquidación {liq['monto']} ajuste {liq.get('ajuste')}")
    b.close()

    # 6 · toque doble en Guardar pago
    b, pg = nueva(pw)
    registrar_pago(pg, 25000, doble=True)
    ok("T10 toque doble en Guardar pago registra una sola vez", len(movdocs(pg)) == 1 and saldo(pg) == 59900, f"{len(movdocs(pg))} pagos · saldo {saldo(pg)}")

    # 7 · quitar = estorno con historial
    cuenta(pg); click2(pg, "[data-movdel]")
    md = movdocs(pg)
    ok("T11 Quitar no borra: el pago queda anulado", len(md) == 1 and md[0].get("anulado") is True and md[0].get("abierto") is False, f"{md}")
    ok("T12 Quitar devuelve el saldo y deja estorno en el historial", saldo(pg) == 84900 and any(h["tipo"] == "estorno_mov" and h["monto"] == 25000 for h in hist(pg)), f"saldo {saldo(pg)}")

    # 8 · deshacer una liquidación = estorno con el registro original
    d4 = dia(pg, 4)
    cuenta(pg); click2(pg, f'[data-diapaga="gabi|{d4}"]')
    ok("T13 Pagó este día (día sin cambios)", saldo(pg) == 57900, f"saldo {saldo(pg)}")
    pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.unpay='gabi|{d4}';b.textContent='deshacer';document.body.appendChild(b);b.click();b.remove()}})()"); pg.wait_for_timeout(500)
    est = [h for h in hist(pg) if h["tipo"] == "estorno_liq"]
    ok("T14 Deshacer: el día vuelve y el original queda en el historial", saldo(pg) == 84900 and est and est[0]["original"]["monto"] == 27000, f"saldo {saldo(pg)} · estornos {len(est)}")

    # 9 · Saldar todo y entregas nuevas en el mismo día
    cuenta(pg); pg.click("[data-saldar]"); pg.wait_for_selector("[data-saldarok]"); pg.click('[data-saldarok$="|todo"]'); pg.wait_for_timeout(800)  # v232: confirmación con detalle
    ok("T15 Saldar todo deja la cuenta en cero", saldo(pg) == 0, f"saldo {saldo(pg)}")
    entrega(pg, "c", 0, 40000)
    ok("T16 entrega nueva hoy después de Saldar todo: cobra solo 12.000", saldo(pg) == 12000, f"saldo {saldo(pg)}")
    entrega(pg, "c", 0, 40000)
    ok("T17 la misma entrega sincronizada dos veces (mismo id) no duplica", saldo(pg) == 12000, f"saldo {saldo(pg)}")
    b.close()

    # 10 · confirmación repetida de pago por QR
    b, pg = nueva(pw)
    put(pg, "turnos/gabi/solicitudes/q1", {"tipo": "pagoqr", "monto": 20000, "detalle": "Pagué por QR", "estado": "pendiente", "criadoEm": int(time.time()*1000)})
    pg.wait_for_timeout(400)
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.solpago='gabi|q1';document.body.appendChild(b);b.click();b.click();b.click();b.click();b.remove()})()"); pg.wait_for_timeout(800)
    ok("T18 confirmar el mismo pago por QR varias veces descuenta una sola vez", len(movdocs(pg)) == 1 and saldo(pg) == 64900, f"{len(movdocs(pg))} pagos · saldo {saldo(pg)}")

    # 11 · comisión 15 % y exento (el % de cada uno lo define el dueño en Configuración · Comisiones)
    pg.evaluate("__T.S.cfg.por={...(__T.S.cfg.por||{}),gabi:15}"); pg.wait_for_timeout(200)
    ok("T19 comisión 15 %", saldo(pg) == 42450 - 20000, f"saldo {saldo(pg)} (esperado 22.450 = 15 % de 283.000 − 20.000)")
    pg.evaluate("__T.S.cfg.por={...(__T.S.cfg.por||{}),gabi:0}"); pg.wait_for_timeout(200)
    ok("T20 exento (0 %): sin comisión", saldo(pg) == -20000, f"saldo {saldo(pg)} (solo queda el pago QR a favor)")
    # pantalla sin errores
    cuenta(pg); pg.click("[data-histfin]"); pg.wait_for_timeout(500)
    ok("T21 pantalla Movimientos de la cuenta abre y lista el historial", pg.locator('[aria-label="Historial financiero"] .cta-it').count() == len(hist(pg)) >= 1, f"{pg.locator('[aria-label=\"Historial financiero\"] .cta-it').count()} filas")
    b.close()

fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
json.dump([{"prueba": n, "ok": o, "detalle": d} for n, o, d in RES], open("/tmp/w/resultados.json", "w"), ensure_ascii=False, indent=1)
sys.exit(1 if fallas else 0)
