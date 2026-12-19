# App Check y copias de seguridad · Caja de Entregas (v232)

## 1. Firebase App Check (preparado en el código, apagado)

Qué hace: el Firebase solo acepta pedidos que vienen del app verdadero. Un script suelto con la sesión de un delivery queda afuera.
Es invisible para el usuario (reCAPTCHA v3 no pide resolver nada).

Pasos (en la computadora, cuando la v232 ya esté publicada):
1. Registrar el sitio en reCAPTCHA v3 (google.com/recaptcha/admin), dominio `tudeliveryd-cyber.github.io`. Se obtienen la clave del sitio y la clave secreta.
2. Firebase Console → App Check → Apps → registrar la web app con el proveedor reCAPTCHA v3 y la clave secreta.
3. Pegar la clave del sitio en `firebase-config.js` → `window.APPCHECK_SITE_KEY = "…"` y publicar el app.
4. Dejar App Check en modo **monitoreo** (sin aplicar) por 1 o 2 semanas y mirar las métricas: el % de pedidos verificados tiene que estar cerca del 100 %.
5. Recién entonces: App Check → Cloud Firestore → **Aplicar**. Hasta ese paso no se bloquea nada.
Reversión: App Check → Cloud Firestore → dejar de aplicar (inmediato), o vaciar la clave en `firebase-config.js`.

## 2. Copias de seguridad del Firestore (no implementado: depende de la cuenta de Google Cloud)

Requiere el plan Blaze (pago por uso) del proyecto `tu-delivery-1eb61`.
- Copias programadas: diaria con retención de 4 semanas (máximo 14 semanas).
  `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=4w`
  o en Google Cloud Console → Firestore → Bases de datos → (default) → Recuperación ante desastres.
- Recuperación a un momento anterior (PITR): permite leer el estado de los últimos 7 días y reescribir lo necesario.
- Las copias no guardan las reglas de seguridad: las reglas quedan versionadas en GitHub (`firestore.rules`).
- Mientras tanto: el app ya ofrece el Excel mensual (primeros 10 días del mes) como copia manual.
Restaurar una copia crea una base nueva; nunca pisa la actual.
