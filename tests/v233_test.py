"""v233 en modo demo: gastos de la empresa se anulan (no se borran) y salen de los totales."""
import sys, time, json
exec(open(__file__.replace("v233_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])
with sync_playwright() as pw:
    b, pg = nueva(pw)
    put(pg, "empresa/datos/gastos/egT", {"valor": 777000, "tipo": "publicidad", "desc": "Prueba", "dia": dia(pg, 0), "criadoEm": int(time.time()*1000)}); pg.wait_for_timeout(500)
    antes = pg.evaluate("[...__T.S.egastos.values()].reduce((a,d)=>a+d.valor,0)")
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.egdel='egT';document.body.appendChild(b);b.click();setTimeout(()=>{b.click();b.remove()},150)})()"); pg.wait_for_timeout(900)
    d = pg.evaluate("__T.store.get('empresa/datos/gastos/egT')")
    desp = pg.evaluate("[...__T.S.egastos.values()].reduce((a,d)=>a+d.valor,0)")
    ok("G01 anular un gasto de la empresa no lo borra: queda con anulado, quién y cuándo", d is not None and d.get("anulado") is True and d.get("anulPor") == "demo" and d.get("valor") == 777000, json.dumps(d))
    ok("G02 el gasto anulado sale de los totales", antes - desp == 777000, f"antes {antes} · después {desp}")
    ok("G03 versión del app = version.txt", open("version.txt").read().strip() in pg.content() and 'const APPV="' + open("version.txt").read().strip() + '"' in open("index.html").read() and 'caja-v' + open("version.txt").read().strip() in open("sw.js").read())
    ok("G04 el verificador de reglas está cargado (diag-regras.js)", pg.evaluate("typeof CajaDiag==='object'&&typeof CajaDiag.versionReglas==='function'"))
    ok("G05 el dueño ve 'Reglas de seguridad' en Ajustes", pg.evaluate("document.documentElement.innerHTML.includes('data-cfgreglas')"))
    pg.evaluate("__T.reglas()"); pg.wait_for_timeout(300)
    txt = pg.inner_text("#layer")
    ok("G06 en modo demo no verifica nada (no hay base real)", "modo demo" in txt, txt[:120])
    b.close()
fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
