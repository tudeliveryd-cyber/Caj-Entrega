# Confirmar qué reglas están publicadas, sin capturas (solo lectura)

Dos caminos seguros. Ninguno publica, cambia ni borra reglas, ni lee o escribe datos.

## A. Automático por GitHub (rama `verificar-reglas`)
El workflow `Verificar reglas publicadas` lee la publicación activa `cloud.firestore` del proyecto `tu-delivery-1eb61`
(fechas `createTime`/`updateTime`, `rulesetName`) y el texto publicado, y lo compara con v231, v232 y v233.
El resultado aparece en el resumen del job.

Configuración única (la hace el dueño, en una computadora):
1. Google Cloud Console › proyecto `tu-delivery-1eb61` › IAM y administración › Cuentas de servicio › **Crear cuenta de servicio**
   (nombre: `verificador-reglas`).
2. Rol: **Firebase Rules Viewer** (`roles/firebaserules.viewer`). Ningún otro rol.
3. En la cuenta creada › Claves › Agregar clave › JSON (se descarga un archivo).
4. GitHub › repositorio Caj-Entrega › Settings › Secrets and variables › Actions › New repository secret:
   nombre `FIREBASE_RULES_VIEWER`, valor = contenido del JSON. Después borrar el archivo descargado.
5. Para quitar el acceso: borrar la clave o la cuenta de servicio en Google Cloud.

Ese rol solo permite ver reglas y publicaciones: no puede publicar ni tocar datos.

## B. Dentro del app (desde la v233): Ajustes › Reglas de seguridad
Ver `docs/checklist-publicacion-v232.md`. Intenta borrar un documento de prueba nuevo que no existe, dentro de una
transacción que se detiene sin borrar si el documento existiera. Probado en el emulador con v231, v232 y v233.
