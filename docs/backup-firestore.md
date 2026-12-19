# Backup automático diario del Firestore · Tu Delivery (proyecto tu-delivery-1eb61)

## Qué se configura
- **Backup diario** de la base `(default)`, guardado **4 semanas** (se puede hasta 14 semanas).
- Opcional: **recuperación a un momento anterior (PITR)** de los últimos 7 días.
- Los backups no incluyen las reglas de seguridad: las reglas quedan en GitHub (`firestore.rules`).

## Requisito
Plan **Blaze** (pago por uso) en el proyecto. La cuota gratuita del Firestore se mantiene; el backup no tiene cuota gratuita.
Recomendado: crear un **presupuesto con alerta** en Google Cloud → Facturación → Presupuestos (ej.: alerta a los US$ 5/mes) para que nada sorprenda.

## Pasos (en la computadora, ~15 minutos)
1. Firebase Console → ⚙ Uso y facturación → Detalles y configuración → **Modificar plan → Blaze** y vincular una tarjeta.
2. Google Cloud Console (console.cloud.google.com) → proyecto `tu-delivery-1eb61` → **Firestore → Bases de datos → (default)**.
3. En "Recuperación ante desastres": **Backups programados → Editar → Diario**, retención **4 semanas** → Guardar.
   (Equivalente por línea de comando: `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=4w`)
4. Opcional: en la misma pantalla, activar **PITR**.
5. Al día siguiente, en "Backups" tiene que aparecer el primero.

## Costo estimado (precios publicados por Google; confirmar en la factura)
- Backup guardado: ~US$ 0,03 por GiB por mes (US$ 0,000041096 por GiB-hora).
- Restaurar: US$ 0,20 por GiB, una vez, solo si se usa.
- Tamaño de la base: ver en Firestore → Uso. Ejemplo: con 0,1 GiB y 28 backups guardados → 2,8 GiB → ~US$ 0,08/mes (cálculo prudente: suponiendo que cada backup ocupa el tamaño completo).

## Recuperación
- Restaurar un backup crea una **base nueva** (ej.: `restaurada-AAAAMMDD`); la base en uso no se toca.
- Se revisan los datos en la base nueva y se copia solo lo necesario a la base en uso (con ayuda técnica).
- Con PITR se puede leer cómo estaba un documento hasta 7 días atrás y reescribirlo.
- Probar una restauración una vez (a una base nueva) para confirmar que el procedimiento funciona.
