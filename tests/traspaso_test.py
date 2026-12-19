"""Traspaso de cuenta (v231) en modo demo: una cuenta sin app pasa a la cuenta nueva del delivery.
Verifica: archivo permanente del original, copia completa en la cuenta nueva, historial preservado y nada contado dos veces.
Uso: python3 -m http.server 8765 (en la carpeta del app) y luego python3 tests/traspaso_test.py"""
import sys, time, json
exec(open(__file__.replace("traspaso_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])

def keys(pg, pref): return pg.evaluate(f"[...__T.store.keys()].filter(k=>k.startsWith('{pref}'))")

with sync_playwright() as pw:
    b, pg = nueva(pw)
    ahora = int(time.time() * 1000)
    put(pg, "turnos/viejo", {"nome": "Pedro", "aprobado": True, "sinApp": True, "invCode": "X1"})
    put(pg, "turnos/nuevo", {"nome": "Pedro", "aprobado": True, "conv": "viejo", "invCode": "X1"})
    for i, (n, v, m) in enumerate([(3, 100000, "efectivo"), (2, 50000, "transferencia"), (1, 80000, "efectivo"), (1, 20000, "anotado")]):
        d = dia(pg, n); extra = {"conf": "ok"} if m == "anotado" else {}
        put(pg, f"turnos/viejo/entregas/v{i}", {"valor": v, "metodo": m, "cliente": "C" + str(i), "obs": "", "dia": d, "criadoEm": ahora, **extra})
    put(pg, f"liq/viejo/dias/{dia(pg,3)}", {"dia": dia(pg, 3), "monto": 30000, "sentido": "paga", "total": 100000, "pagadoEm": ahora})
    put(pg, "liq/viejo/movs/m1", {"tipo": "abono", "monto": 10000, "abierto": True, "em": ahora, "por": "demo"})
    put(pg, "liq/viejo/hist/h1", {"tipo": "liquidacion", "dia": dia(pg, 3), "monto": 30000, "em": ahora, "por": "demo"})
    put(pg, "turnos/viejo/log/l1", {"por": "demo", "acc": "editó", "em": ahora})
    pg.wait_for_timeout(800)
    antes = pg.evaluate("__T.cuenta('viejo').saldo")
    n_ent = len(keys(pg, "turnos/viejo/entregas/"))
    ok("X01 cuenta vieja antes del traspaso", antes == 15000, f"saldo {antes} (día 2: 15.000 + día 1: 30.000 − anotado 20.000 − pago 10.000; día 3 ya liquidado)")

    pg.evaluate("__T.traspaso('viejo','nuevo')"); pg.wait_for_timeout(2500)

    ok("X02 lo vivo de la cuenta vieja se vació", not keys(pg, "turnos/viejo/entregas/") and not keys(pg, "liq/viejo/dias/") and not keys(pg, "liq/viejo/movs/") and not keys(pg, "turnos/viejo/log/"))
    arq = {c: len(keys(pg, f"archivo/viejo/{c}/")) for c in ["entregas", "liq_dias", "liq_movs", "log"]}
    ok("X03 el original quedó en el archivo permanente", arq == {"entregas": n_ent, "liq_dias": 1, "liq_movs": 1, "log": 1}, json.dumps(arq))
    orig = pg.evaluate("__T.store.get('archivo/viejo/entregas/v0')")
    ok("X04 el archivo guarda el dato original + de dónde vino", orig["valor"] == 100000 and orig["_arq"]["de"] == "turnos/viejo/entregas/v0" and orig["_arq"]["para"] == "nuevo", json.dumps(orig["_arq"]))
    ok("X05 la cuenta nueva recibió todo", len(keys(pg, "turnos/nuevo/entregas/")) == n_ent and len(keys(pg, "liq/nuevo/dias/")) == 1 and len(keys(pg, "liq/nuevo/movs/")) == 1)
    ok("X06 historial de la cuenta vieja preservado (no se borra)", keys(pg, "liq/viejo/hist/") == ["liq/viejo/hist/h1"])
    hn = pg.evaluate("[...__T.store.entries()].filter(([k])=>k.startsWith('liq/nuevo/hist/')).map(([k,v])=>({id:k.split('/').pop(),tipo:v.tipo,trasDe:v.trasDe||''}))")
    ok("X07 historial copiado a la cuenta nueva y registro del traspaso", any(h["id"] == "h1" and h["trasDe"] == "viejo" for h in hn) and any(h["tipo"] == "traspaso" for h in hn), json.dumps(hn))
    despues = pg.evaluate("__T.cuenta('nuevo').saldo"); vieja = pg.evaluate("__T.cuenta('viejo').saldo")
    ok("X08 mismo saldo en la cuenta nueva, cero en la vieja (nada contado dos veces)", despues == antes and vieja == 0, f"nueva {despues} · vieja {vieja}")
    tot = pg.evaluate("[...__T.S.items.values()].filter(d=>d._u==='viejo'||d._u==='nuevo').reduce((a,d)=>a+d.valor,0)")
    ok("X09 total de entregas no se duplica", tot == 250000, f"total {tot}")
    fus = pg.evaluate("__T.store.get('turnos/viejo')")
    ok("X10 cuenta vieja queda desactivada y apuntando a la nueva", fus.get("baja") is True and fus.get("fusionado") == "nuevo")
    b.close()

fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
