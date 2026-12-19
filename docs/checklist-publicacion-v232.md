# Checklist de publicación · Caja de Entregas v232

Antes
- [ ] Pull request #4 revisado; pruebas automáticas en verde en el último commit.
- [ ] Recomendado: backup diario activado (docs/backup-firestore.md) o, como mínimo, Excel del mes descargado.
- [ ] Copia de las reglas actuales del Console guardada (v231).
- [ ] Horario de poco movimiento; ninguna liquidación ni traspaso en curso.

Publicar el app
- [ ] Merge del pull request #4 (main → v232). GitHub Pages publica en 1–2 minutos.
- [ ] `version.txt` en el sitio responde 232.
- [ ] Celular del dueño, de Rose y de Dani muestran "versión 232" (si no, cerrar y abrir el app).
- [ ] Prueba en un celular real, con una cuenta de prueba (sin dinero real): abrir Saldar todo → ver valores → Cancelar.
- [ ] Liquidar requiere internet: confirmar que con conexión "Pagó este día" funciona en la cuenta de prueba.

Publicar las reglas v232 (solo agrega el bloque `alertas`)
- [ ] Console → Firestore → Reglas → pegar firestore.rules de la v232 → Publicar.
- [ ] Simulador: delivery crea `turnos/<uid>/alertas/x` con `{"tipo":"permiso"}` → Permitido; borra → Negado.

Después (primeras 48 h)
- [ ] Panel: revisar "errores de permiso de deliverys".
- [ ] Un delivery registra entregas normalmente y aparecen en el celular del dueño.

Reversión
- App: volver a la rama backup-v230 o a la v231 (commit c45ae44) con un pull request de reversión.
- Reglas: Console → Reglas → historial → versión anterior → Publicar.
- Nada de esto borra datos.

## Verificar qué reglas están publicadas (v233, Ajustes › Reglas de seguridad)
- El dueño o un socio abre **Ajustes › Reglas de seguridad**. El app intenta **borrar documentos que no existen**
  (`turnos/<uid>/alertas/diag-regras-x9` y `empresa/datos/gastos/diag-regras-x9`); borrar algo inexistente no cambia ningún dato.
- Resultado: permitido + permitido = **v231**; negado + permitido = **v232**; negado + negado = **v233**.
- Probado en el emulador con las tres versiones de reglas y con dueño y socio ficticios (9/9), incluida la comprobación de que ningún dato cambia.
- Disponible solo cuando la v233 esté publicada en el sitio. Hasta entonces, la confirmación es por la API de Reglas (projects.releases.get de `cloud.firestore`, solo lectura) o por el historial del Console en una computadora.

## v233 · días atrasados (más de 31 días) en la cuenta
- Antes: la app solo escuchaba los últimos 31 días; un día sin liquidar más viejo desaparecía de la cuenta y del total al salir de la ventana.
- Ahora: al abrir una cuenta se leen una vez (solo lectura) las entregas y liquidaciones de los 120 días anteriores a la ventana; los días pendientes vuelven, marcados "atrasado". Saldar todo espera esa revisión para no dejar días afuera.
- Límite conocido: el total del Panel incluye los días atrasados de una cuenta después de abrirla. La solución definitiva es el Libro Financiero Central.
- Pruebas: tests/v233_cuenta_vieja_test.py (12).

## Publicación v233 y reversión
1. Merge del PR #5 (autorización del dueño) → GitHub Pages publica; version.txt = 233.
2. Abrir el app en los 3 celulares de administración y confirmar versión 233.
3. Recién entonces publicar las reglas v233 (firestore.rules) en el Console.
4. Ajustes › Reglas de seguridad debe decir "reglas v233".
Reversión: app → revertir el merge del PR #5 en GitHub (vuelve a main d544b4d = v232); reglas → publicar de nuevo tests/compat/firestore-v232.rules. Ninguna de las dos cosas borra datos.
