"""Pruebas de las 2 correcciones de la v232 (modo demo, datos ficticios en memoria; nunca Firebase real).
A · Saldar todo: no se salda un valor distinto del que se mostró.
B · Traspaso: corte de internet en CADA etapa → nada se cuenta dos veces, nada se pierde, el reintento termina bien.
Uso: python3 -m http.server 8765 (en la carpeta del app) y luego python3 tests/v232_correcoes_test.py"""
import sys, time, json
exec(open(__file__.replace("v232_correcoes_test.py", "fase2_test.py")).read().split("with sync_playwright() as pw:")[0])
keys = lambda pg, pref: pg.evaluate(f"[...__T.store.keys()].filter(k=>k.startsWith('{pref}'))")
cero = lambda pg: [h for h in hist(pg) if h["tipo"] == "saldo_cero"]

def abrir(pg):
    cuenta(pg); pg.click("[data-saldar]"); pg.wait_for_selector('[aria-label="Saldar todo"]')
def confirmar(pg, modo="todo", doble=False):
    if doble: pg.evaluate(f"(()=>{{const b=document.querySelector('[data-saldarok$=\"|{modo}\"]');b.click();b.click()}})()")
    else: pg.click(f'[data-saldarok$="|{modo}"]')
    pg.wait_for_timeout(800)
def cambio_cancela(pg, nombre, accion):
    abrir(pg); antes = saldo(pg); accion(); despues = saldo(pg); confirmar(pg)
    aviso = pg.locator('[aria-label="Saldar todo"]').count() and "cambió mientras confirmabas" in pg.inner_text('[aria-label="Saldar todo"]')
    ok(nombre, despues != antes and saldo(pg) == despues and not cero(pg) and aviso, f"mostrado {antes} · nuevo {despues} · saldo {saldo(pg)} · aviso {bool(aviso)}")
    pg.click('[aria-label="Saldar todo"] button.ghost:has-text("Cancelar")'); pg.wait_for_timeout(200)

with sync_playwright() as pw:
    # ---------------- A · Saldar todo ----------------
    b, pg = nueva(pw)
    cambio_cancela(pg, "A01 entrega nueva en un día anterior → no salda y muestra el valor nuevo", lambda: entrega(pg, "n1", 1, 50000))
    cambio_cancela(pg, "A02 entrega anulada → no salda", lambda: pg.evaluate("(()=>{const k='turnos/gabi/entregas/tn1';__T.store.set(k,{...__T.store.get(k),anulada:true,anulMotivo:'prueba'});__T.notify()})()") or pg.wait_for_timeout(400))
    cambio_cancela(pg, "A03 valor de una entrega alterado → no salda", lambda: pg.evaluate("(()=>{const k=[...__T.store.keys()].find(k=>k.startsWith('turnos/gabi/entregas/')&&!__T.store.get(k).anulada&&__T.store.get(k).metodo==='efectivo');__T.store.set(k,{...__T.store.get(k),valor:__T.store.get(k).valor+10000});__T.notify()})()") or pg.wait_for_timeout(400))
    cambio_cancela(pg, "A04 otro administrador registra un pago → no salda", lambda: put(pg, "liq/gabi/movs/otro", {"tipo": "abono", "monto": 7000, "abierto": True, "em": int(time.time()*1000)}) or pg.wait_for_timeout(400))
    cambio_cancela(pg, "A05 se confirma un anotado → no salda", lambda: pg.evaluate("(()=>{const k=[...__T.store.keys()].find(k=>k.startsWith('turnos/gabi/entregas/')&&__T.store.get(k).conf==='pend');__T.store.set(k,{...__T.store.get(k),conf:'ok'});__T.notify()})()") or pg.wait_for_timeout(400))
    cambio_cancela(pg, "A06 cambia el día de HOY en 'saldar todo' → no salda", lambda: entrega(pg, "h1", 0, 30000))
    abrir(pg); mostrado = saldo(pg); entrega(pg, "h2", 0, 20000); confirmar(pg, "exhoy")
    ok("A07 'hasta ayer' con cambio solo en hoy: salda lo mostrado y hoy queda abierto", len(cero(pg)) == 1 and [d["dia"] for d in dias(pg)] == [dia(pg, 0)], f"días abiertos {dias(pg)}")
    b.close()
    b, pg = nueva(pw)
    abrir(pg); mostrado = pg.get_attribute('[data-saldarok$="|todo"]', "data-ver"); confirmar(pg, "todo", doble=True)
    hs = cero(pg)
    ok("A08 sin cambios: salda exactamente el valor mostrado, una sola vez aunque se toque dos veces", saldo(pg) == 0 and len(hs) == 1 and hs[0]["monto"] == -int(mostrado), f"mostrado {mostrado} · registros {len(hs)} · {hs[0]['monto'] if hs else None}")
    b.close()
    b, pg = nueva(pw)
    abrir(pg); entrega(pg, "r1", 2, 10000); confirmar(pg)
    nuevo = saldo(pg); confirmar(pg)
    ok("A09 después del aviso, confirmar de nuevo salda el valor nuevo", saldo(pg) == 0 and len(cero(pg)) == 1 and cero(pg)[0]["monto"] == -nuevo, f"nuevo {nuevo}")
    b.close()

    # ---------------- B · Traspaso con cortes en cada etapa ----------------
    def preparar(pg):
        ahora = int(time.time()*1000)
        put(pg, "turnos/viejo", {"nome": "Pedro", "aprobado": True, "sinApp": True, "invCode": "X"})
        put(pg, "turnos/nuevo", {"nome": "Pedro", "aprobado": False, "conv": "viejo", "invCode": "X"})
        for i in range(20): put(pg, f"turnos/viejo/entregas/v{i:02d}", {"valor": 10000, "metodo": "efectivo", "cliente": "C", "obs": "", "dia": dia(pg, 1 + i % 3), "criadoEm": ahora})
        put(pg, "turnos/viejo/gastos/g1", {"valor": 5000, "dia": dia(pg, 1)})
        put(pg, "turnos/viejo/log/l1", {"por": "demo", "em": ahora, "acc": "editó"})
        put(pg, f"liq/viejo/dias/{dia(pg,3)}", {"dia": dia(pg, 3), "monto": 21000, "sentido": "paga", "total": 70000, "pagadoEm": ahora})
        put(pg, "liq/viejo/movs/m1", {"tipo": "abono", "monto": 5000, "abierto": True, "em": ahora})
        put(pg, "liq/viejo/hist/h1", {"tipo": "liquidacion", "monto": 21000, "em": ahora, "por": "demo"})
        put(pg, "liq/viejo/hist/h2", {"tipo": "abono", "monto": -5000, "em": ahora, "por": "demo"})
        put(pg, "ranking/viejo", {"nome": "Pedro"})
        pg.wait_for_timeout(500)
    COLS = ["turnos/{u}/entregas", "turnos/{u}/gastos", "turnos/{u}/log", "liq/{u}/dias", "liq/{u}/movs"]
    def vivos(pg, u): return {c.split("/")[-1]: sorted(k.split("/")[-1] for k in keys(pg, c.format(u=u) + "/")) for c in COLS}
    def total_items(pg): return {c: len(v) for c, v in vivos(pg, "viejo").items()}
    def invariante(pg, orig):
        v, n = vivos(pg, "viejo"), vivos(pg, "nuevo"); prob = []
        for c in orig:
            if set(v[c]) & set(n[c]): prob.append(f"{c}: en las dos cuentas {sorted(set(v[c]) & set(n[c]))[:3]}")
            if set(v[c]) | set(n[c]) != set(orig[c]): prob.append(f"{c}: falta {sorted(set(orig[c]) - set(v[c]) - set(n[c]))[:3]}")
        arq = {c: set(k.split('/')[-1] for k in keys(pg, f"archivo/viejo/{'liq_'+c if c in ('dias','movs') else c}/")) for c in orig}
        for c in orig:
            if not set(n[c]) <= arq[c]: prob.append(f"{c}: movido sin archivo")
        if pg.evaluate("__T.store.get('turnos/nuevo').aprobado") and v["entregas"]: prob.append("cuenta nueva aprobada con la vieja sin vaciar")
        hv = sorted(k.split("/")[-1] for k in keys(pg, "liq/viejo/hist/"))
        if hv != ["h1", "h2"]: prob.append("historial viejo alterado")
        return prob
    def vigilar(pg):
        pg.evaluate("""(()=>{const st=__T.store,o=st.set.bind(st);window.__reesc=[];st.set=(k,v)=>{if((k.startsWith('archivo/')||k.startsWith('liq/nuevo/hist/'))&&st.has(k))window.__reesc.push(k);return o(k,v)}})()""")
    def cortar_lote(pg, n):
        pg.evaluate(f"""(()=>{{const fs=__T.fs,orig=fs.__b||fs.batch;fs.__b=orig;let c=0;fs.batch=()=>{{const b=orig.call(fs),cm=b.commit;b.commit=()=>{{c++;if(c==={n})return Promise.reject(new Error('sin señal'));return cm.call(b)}};return b}}}})()""")
    def cortar_set(pg, pref):
        pg.evaluate(f"""(()=>{{const st=__T.store,o=st.set;window.__prevSet=o;let hecho=false;st.set=function(k,v){{if(!hecho&&k.startsWith('{pref}')){{hecho=true;throw new Error('sin señal')}}return o.call(st,k,v)}}}})()""")
    def restaurar(pg): pg.evaluate("(()=>{if(__T.fs.__b)__T.fs.batch=__T.fs.__b})()")

    # cuántos lotes hace un traspaso completo
    b, pg = nueva(pw); preparar(pg)
    pg.evaluate("(()=>{const fs=__T.fs,o=fs.batch;window.__nb=0;fs.batch=()=>{const b=o.call(fs),c=b.commit;b.commit=()=>{window.__nb++;return c.call(b)};return b}})()")
    orig = total_items(pg); orig_ids = vivos(pg, "viejo")
    antes = pg.evaluate("__T.cuenta('viejo').saldo"); pg.evaluate("__T.traspaso('viejo','nuevo')"); pg.wait_for_timeout(2500)
    nb = pg.evaluate("window.__nb"); final_ok = not any(vivos(pg, "viejo").values()) and pg.evaluate("__T.store.get('turnos/nuevo').aprobado") is True
    ok("B00 traspaso sin cortes termina bien", final_ok and pg.evaluate("__T.cuenta('nuevo').saldo") == antes, f"{nb} lotes · saldo {antes}")
    b.close()

    puntos = [("lote", i) for i in range(1, nb + 1)] + [("set", "liq/nuevo/hist/"), ("set", "ranking/nuevo")]
    for tipo, n in puntos:
        b, pg = nueva(pw); preparar(pg); vigilar(pg)
        if tipo == "lote": cortar_lote(pg, n)
        else: cortar_set(pg, n)
        err = pg.evaluate("__T.traspaso('viejo','nuevo').then(()=>'terminó').catch(e=>String(e))"); pg.wait_for_timeout(1500)
        prob = invariante(pg, orig_ids)
        aprob_mitad = pg.evaluate("__T.store.get('turnos/nuevo').aprobado")
        restaurar(pg)
        if tipo == "set": pg.evaluate("(()=>{__T.store.set=window.__prevSet})()")
        pg.evaluate("__T.traspaso('viejo','nuevo')"); pg.wait_for_timeout(2500)
        v, nn = vivos(pg, "viejo"), vivos(pg, "nuevo")
        hn = sorted(k.split("/")[-1] for k in keys(pg, "liq/nuevo/hist/"))
        fin = (not any(v.values()) and nn == orig_ids and hn == ["h1", "h2", "tras_viejo"] and pg.evaluate("__T.store.get('turnos/nuevo').aprobado") is True
               and pg.evaluate("__T.store.get('turnos/viejo').fusionado") == "nuevo" and pg.evaluate("__T.cuenta('nuevo').saldo") == antes and pg.evaluate("window.__reesc") == [])
        etapa = (f"lote {n} de {nb}" if tipo == "lote" else ("copia del historial" if "hist" in n else "ranking"))
        if etapa == "ranking":  # el ranking (nombre y foto) no es financiero: si falla, el traspaso igual termina
            ok("B corte en ranking: no frena el traspaso y no toca nada financiero", err == "terminó" and not prob, f"{err} · {prob}")
        else:
            ok(f"B corte en {etapa}: durante el corte nada duplicado ni perdido, cuenta nueva sin aprobar", err != "terminó" and not prob and not aprob_mitad, f"{err} · {prob}")
        ok(f"B corte en {etapa}: el reintento termina igual que sin corte", fin, f"vieja {sum(map(len, v.values()))} · nueva {sum(map(len, nn.values()))} · hist {hn} · reescrituras {pg.evaluate('window.__reesc')}")
        b.close()

fallas = [r for r in RES if not r[1]]
print(f"\n{len(RES)-len(fallas)}/{len(RES)} pruebas pasaron")
sys.exit(1 if fallas else 0)
