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
