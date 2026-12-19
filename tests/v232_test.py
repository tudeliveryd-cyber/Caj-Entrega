"""Pruebas de la v232 en modo demo (datos ficticios en memoria, nunca Firebase real).
Uso: python3 -m http.server 8765 (en la carpeta del app) y luego python3 tests/v232_test.py"""
import sys, time, json
exec(open(__file__.replace("v232_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])
keys = lambda pg, pref: pg.evaluate(f"[...__T.store.keys()].filter(k=>k.startsWith('{pref}'))")

with sync_playwright() as pw:
    # A · Saldar todo con confirmación
    b, pg = nueva(pw)
    cuenta(pg); pg.click("[data-saldar]"); pg.wait_for_selector('[aria-label="Saldar todo"]')
    txt = pg.inner_text('[aria-label="Saldar todo"]')
    ok("S01 primer toque abre la confirmación y no salda nada", saldo(pg) == 84900 and "84.900" in txt, f"saldo {saldo(pg)}")
    ok("S02 la confirmación lista los 4 días con valor y avisa que incluye hoy", "Incluye hoy" in txt and all(x in txt for x in ["27.000", "15.900", "31.500", "10.500"]), txt.replace("\n", " | ")[:220])
    pg.click('[aria-label="Saldar todo"] button.ghost:has-text("Cancelar")'); pg.wait_for_timeout(300)
    ok("S07 Cancelar no salda nada", saldo(pg) == 84900 and not [h for h in hist(pg) if h["tipo"] == "saldo_cero"])
    pg.click("[data-saldar]"); pg.wait_for_selector('[aria-label="Saldar todo"]')
    pg.click('[data-saldarok$="|exhoy"]'); pg.wait_for_timeout(800)
    ds = dias(pg)
    ok("S03 'Saldar hasta ayer' deja abierto solo hoy", saldo(pg) == 10500 and [d["dia"] for d in ds] == [dia(pg, 0)], f"saldo {saldo(pg)} · {ds}")
    entrega(pg, "s1", 0, 20000)
    ok("S04 con hoy abierto el delivery sigue sumando entregas de hoy", saldo(pg) == 16500, f"saldo {saldo(pg)}")
    cuenta(pg); pg.click("[data-saldar]"); pg.wait_for_selector('[aria-label="Saldar todo"]')
    ok("S05 sin días anteriores no ofrece 'hasta ayer' (no hay nada que saldar sin hoy)", pg.locator('[data-saldarok$="|exhoy"]').count() == 0)
    pg.click('[data-saldarok$="|todo"]'); pg.wait_for_timeout(800)
    hs = [h for h in hist(pg) if h["tipo"] == "saldo_cero"]
    ok("S06 confirmar deja en cero y registra valor y período en el historial", saldo(pg) == 0 and len(hs) == 2 and any("hoy sigue abierto" in h.get("nota", "") for h in hs), json.dumps([h.get("nota") for h in hs], ensure_ascii=False))
    b.close()

    # B · Traspaso cortado a la mitad y retomado
    b, pg = nueva(pw)
    ahora = int(time.time() * 1000)
    put(pg, "turnos/viejo", {"nome": "Pedro", "aprobado": True, "sinApp": True})
    put(pg, "turnos/nuevo", {"nome": "Pedro", "aprobado": True})
    for i in range(5): put(pg, f"turnos/viejo/entregas/v{i}", {"valor": 20000, "metodo": "efectivo", "cliente": "C", "obs": "", "dia": dia(pg, 1 + i % 3), "criadoEm": ahora})
    put(pg, "liq/viejo/movs/m1", {"tipo": "abono", "monto": 5000, "abierto": True, "em": ahora})
    put(pg, "liq/viejo/hist/h1", {"tipo": "abono", "monto": -5000, "em": ahora, "por": "demo"})
    put(pg, "liq/viejo/hist/h2", {"tipo": "deuda", "monto": 1000, "em": ahora, "por": "demo"})
    # simula el corte: ya estaban archivadas 2 entregas y copiado 1 registro del historial
    for i in (0, 1): put(pg, f"archivo/viejo/entregas/v{i}", {"valor": 20000, "_arq": {"de": f"turnos/viejo/entregas/v{i}", "para": "nuevo", "em": 1}})
    put(pg, "liq/nuevo/hist/h1", {"tipo": "abono", "monto": -5000, "em": ahora, "por": "demo", "trasDe": "viejo", "trasPor": "demo"})
    pg.wait_for_timeout(600)
    antes = pg.evaluate("__T.cuenta('viejo').saldo")
    # vigila: el app no debe reescribir nada que ya exista en el archivo ni en el historial (las reglas lo rechazarían)
    pg.evaluate("""(()=>{const st=__T.store,orig=st.set.bind(st);window.__reesc=[];st.set=(k,v)=>{if((k.startsWith('archivo/')||k.startsWith('liq/nuevo/hist/'))&&st.has(k))window.__reesc.push(k);return orig(k,v)}})()""")
    pg.evaluate("__T.traspaso('viejo','nuevo')"); pg.wait_for_timeout(2500)
    re_ = pg.evaluate("window.__reesc")
    ok("T01 al retomar no reescribe nada ya archivado ni ya copiado", re_ == [], json.dumps(re_))
    ok("T02 archivo completo (5 entregas + 1 pago)", len(keys(pg, "archivo/viejo/entregas/")) == 5 and len(keys(pg, "archivo/viejo/liq_movs/")) == 1)
    ok("T03 el archivo previo quedó como estaba", pg.evaluate("__T.store.get('archivo/viejo/entregas/v0')._arq.em") == 1)
    hn = sorted(k.split("/")[-1] for k in keys(pg, "liq/nuevo/hist/"))
    ok("T04 historial completo en la cuenta nueva, sin duplicar", hn == ["h1", "h2", "tras_viejo"], json.dumps(hn))
    ok("T05 historial de la cuenta vieja preservado", sorted(k.split("/")[-1] for k in keys(pg, "liq/viejo/hist/")) == ["h1", "h2"])
    desp = pg.evaluate("__T.cuenta('nuevo').saldo")
    ok("T06 mismo saldo en la cuenta nueva, vieja vacía", desp == antes and not keys(pg, "turnos/viejo/entregas/") and pg.evaluate("__T.cuenta('viejo').saldo") == 0, f"antes {antes} · nueva {desp}")
    pg.evaluate("__T.traspaso('viejo','nuevo')"); pg.wait_for_timeout(1500)
    ok("T07 un segundo intento no duplica nada", len(keys(pg, "turnos/nuevo/entregas/")) == 5 and pg.evaluate("__T.cuenta('nuevo').saldo") == desp and pg.evaluate("window.__reesc") == [])
    b.close()

    # C · Aviso de errores de permiso
    b, pg = nueva(pw)
    pg.evaluate("__T.S.owner=false;__T.S.mode='db'"); pg.evaluate("__T.noPerm()"); pg.evaluate("__T.noPerm()"); pg.wait_for_timeout(300)
    av = keys(pg, "turnos/demo/alertas/")
    ok("P01 el app del delivery registra el 'sin permiso' una sola vez (no repite en 5 min)", len(av) == 1, json.dumps(av))
    d0 = pg.evaluate(f"__T.store.get('{av[0]}')") if av else {}
    ok("P02 el aviso guarda tipo, fecha y versión", d0.get("tipo") == "permiso" and d0.get("ver") == open("version.txt").read().strip(), json.dumps(d0))
    pg.evaluate("__T.S.owner=true;__T.S.mode='demo'")
    put(pg, "turnos/gabi/alertas/x1", {"tipo": "permiso", "em": int(time.time() * 1000), "ver": "230", "dia": dia(pg, 0)}); pg.wait_for_timeout(500)
    html = pg.evaluate("__T.panel()")
    ok("P03 el Panel del dueño muestra el error de permiso con el nombre", "error de permiso" in html and "Gabi" in html)
    put(pg, "turnos/gabi/alertas/x0", {"tipo": "permiso", "em": int(time.time() * 1000) - 9 * 864e5, "ver": "230"}); pg.wait_for_timeout(400)
    ok("P04 avisos de más de 7 días no aparecen", "1</b><span>error de permiso" in pg.evaluate("__T.panel()"))
    b.close()

fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
