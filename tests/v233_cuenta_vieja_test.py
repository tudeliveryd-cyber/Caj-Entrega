"""v233 · días sin liquidar más viejos que la ventana de 31 días: siguen contando en la cuenta (modo demo, datos ficticios)."""
import sys, time, json
exec(open(__file__.replace("v233_cuenta_vieja_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])
def esperar_viejos(pg):
    pg.wait_for_function("(()=>{const o=__T.oldacc('gabi');return o&&o.st==='ok'})()", timeout=8000); pg.wait_for_timeout(300)
with sync_playwright() as pw:
    b, pg = nueva(pw)
    base = saldo(pg)
    # día 40: 100.000 efectivo → debe 30.000; día 45: ya liquidado; día 50: anulada; día 60: 40.000 + anotado 20.000 → 18.000 − 20.000 = −2.000
    d40, d45, d50, d60, d400 = dia(pg, 40), dia(pg, 45), dia(pg, 50), dia(pg, 60), dia(pg, 400)
    put(pg, "turnos/gabi/entregas/o1", {"valor": 100000, "metodo": "efectivo", "dia": d40, "criadoEm": 1})
    put(pg, "turnos/gabi/entregas/o2", {"valor": 50000, "metodo": "efectivo", "dia": d45, "criadoEm": 1})
    put(pg, "liq/gabi/dias/" + d45, {"dia": d45, "monto": 15000, "saldo": 15000, "total": 50000, "n": 1, "em": 1})
    put(pg, "turnos/gabi/entregas/o3", {"valor": 90000, "metodo": "efectivo", "dia": d50, "criadoEm": 1, "anulada": True})
    put(pg, "turnos/gabi/entregas/o4", {"valor": 40000, "metodo": "efectivo", "dia": d60, "criadoEm": 1})
    put(pg, "turnos/gabi/entregas/o5", {"valor": 20000, "metodo": "anotado", "conf": "ok", "dia": d60, "criadoEm": 1})
    put(pg, "turnos/gabi/entregas/o6", {"valor": 70000, "metodo": "efectivo", "dia": d400, "criadoEm": 1})
    ok("V01 antes de revisar: la ventana de 31 días no ve los días viejos (era el bug)", saldo(pg) == base, f"{saldo(pg)} vs {base}")
    cuenta(pg)
    txt0 = pg.inner_text("#layer")
    esperar_viejos(pg)
    ds = {x["dia"]: x for x in dias(pg)}
    ok("V02 día viejo sin liquidar vuelve a la cuenta (30 % de 100.000)", ds.get(d40, {}).get("saldo") == 30000, json.dumps(ds.get(d40)))
    ok("V03 día viejo ya liquidado no aparece", d45 not in ds, json.dumps(ds.get(d45)) + " " + json.dumps(pg.evaluate("(()=>{const o=__T.oldacc('gabi');return [[...o.pagos.keys()],[...o.items.keys()],o.leidas]})()")))
    ok("V04 entrega anulada no cuenta", d50 not in ds)
    ok("V05 anotado descontado en día viejo (30 % de 60.000 − 20.000 = −2.000)", ds.get(d60, {}).get("saldo") == -2000, json.dumps(ds.get(d60)))
    ok("V06 más viejo que 120 días antes de la ventana no se lee", d400 not in ds)
    ok("V07 total incluye los días viejos", saldo(pg) == base + 30000 - 2000, f"{saldo(pg)} esperado {base + 28000}")
    pg.wait_for_timeout(400); txt = pg.inner_text("#layer")
    ok("V08 la cuenta avisa y marca los días atrasados", "atrasado" in txt and "Incluye días anteriores" in txt, txt[:300])
    # Pagó este día en el día viejo
    sel = f'[data-diapaga="gabi|{d40}"]'
    pg.click(sel); pg.wait_for_timeout(100); pg.click(sel); pg.wait_for_timeout(900); esperar_viejos(pg)
    liq = pg.evaluate(f"__T.store.get('liq/gabi/dias/{d40}')")
    ok("V09 Pagó este día en día atrasado: queda liquidado", liq is not None and liq.get("monto") == 30000, json.dumps(liq))
    ok("V10 y sale de la cuenta (total baja 30.000)", saldo(pg) == base - 2000 and d40 not in {x["dia"] for x in dias(pg)}, f"{saldo(pg)}")
    # segundo toque/repetición no duplica
    n_hist = len([h for h in hist(pg) if h.get("dia") == d40])
    pg.evaluate(f"__T.liquidar('gabi',[{{dia:'{d40}',s:{{saldo:30000,total:100000,n:1}},full:{{saldo:30000,total:100000,n:1}},pagado:null}}]).catch(e=>window.__e=e.caja||e.message)"); pg.wait_for_timeout(600)
    ok("V11 repetir la liquidación del mismo día es rechazada (sin duplicar)", pg.evaluate("window.__e") in ("YA", "CAMBIO") and len([h for h in hist(pg) if h.get("dia") == d40]) == n_hist, str(pg.evaluate("window.__e")))
    # Saldar todo incluye el día viejo restante
    cuenta(pg); esperar_viejos(pg); pg.click('[data-saldar="gabi"]'); pg.wait_for_timeout(600)
    st = pg.inner_text("#layer")
    ok("V12 Saldar todo muestra el día atrasado", pg.evaluate(f"!!document.querySelector('#layer').innerText.includes('{d60[8:10]}/{d60[5:7]}')"), st[:200])
    lei = pg.evaluate("__T.oldacc('gabi').leidas")
    ok("V13 v234: revisar días atrasados lee pocos documentos (solo días sin liquidar)", lei is not None and lei < 40, f"{lei} lecturas")
    b.close()
fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
