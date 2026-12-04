# Constructor Express de Micro-Innovación

App web (React + Node/Express) para armar una prueba de innovación en pequeña escala, paso a paso.

- **Acceso**: correo + enlace mágico (ZeptoMail de Zoho). Sin contraseñas.
- **Datos**: cada ficha se guarda automáticamente en **PostgreSQL** (también queda copia local en el navegador por si se va la conexión).
- **Multimedia**: al descargar el **PDF del reporte**, se guarda una copia en **Google Drive** (una subcarpeta por participante dentro de una Unidad compartida).
- **Admin**: `/admin` con contraseña — listado, avance, semáforo, enlaces a los reportes en Drive y exportación CSV.

## Estructura

```
client/            Frontend (Vite + React). Lógica original en Constructor.jsx, vista en View.jsx
client/public/     Archivos estáticos (logo.jpg: ícono de Futuro Rural, usado en la cabecera y el PDF)
server/index.js    API, sesiones, rutas de admin y servidor del frontend
server/db.js       Conexión y migraciones (se crean las tablas al arrancar)
server/mail.js     Envío por API de ZeptoMail
server/drive.js    Subida a Google Drive con cuenta de servicio
server/admin.html  Panel de administración
original/          Exportación original del artifact (referencia)
```

## Variables de entorno

Ver `.env.example`. En Railway:

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Referencia al Postgres de Railway: `${{Postgres.DATABASE_URL}}` |
| `APP_URL` | Dominio público de la app (sin `/` final) |
| `SESSION_SECRET` | Cadena aleatoria larga |
| `ADMIN_PASSWORD` | Contraseña de `/admin` |
| `ZEPTOMAIL_TOKEN` | Token "Send Mail" del Mail Agent (con o sin el prefijo `Zoho-enczapikey`) |
| `MAIL_FROM` / `MAIL_FROM_NAME` | Remitente de un dominio verificado en ZeptoMail |
| `ZEPTOMAIL_API_URL` | Opcional. Solo para cuentas de región UE (`https://api.zeptomail.eu/v1.1/email`) o India |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | JSON completo de la clave de la cuenta de servicio (o en base64) |
| `GOOGLE_CLIENT_EMAIL` + `GOOGLE_PRIVATE_KEY` | Alternativa al JSON: correo de la cuenta de servicio y su clave privada (acepta `\n` literales) |
| `DRIVE_FOLDER_ID` | ID de la carpeta destino dentro de la Unidad compartida |

## Configurar Google Drive (cuenta de servicio + Unidad compartida)

1. En Google Cloud Console: crea (o elige) un proyecto y **habilita la Google Drive API**.
2. *IAM y administración → Cuentas de servicio* → crear cuenta → pestaña *Claves* → *Agregar clave → JSON*. Descarga el archivo.
3. En Google Drive: crea una **Unidad compartida** (p. ej. "Micro-Innovación – Reportes") y, dentro, una carpeta.
4. *Administrar miembros* de la Unidad compartida → agrega el correo de la cuenta de servicio (`...@...iam.gserviceaccount.com`) con rol **Administrador de contenido**.
5. Copia el ID de la carpeta (lo que va después de `/folders/` en la URL) en `DRIVE_FOLDER_ID`, y el contenido del JSON en `GOOGLE_SERVICE_ACCOUNT_JSON`.
6. Entra a `/admin`: la píldora de Drive debe quedar en verde y decir "(Unidad compartida)".

## Configurar ZeptoMail

1. En ZeptoMail agrega y **verifica tu dominio** (registros SPF/DKIM).
2. *Mail Agents → (tu agente) → SMTP/API → API* → copia el **Send Mail token**.
3. Pon el token en `ZEPTOMAIL_TOKEN` y un remitente de ese dominio en `MAIL_FROM`.

## Desarrollo local

```bash
npm install
cp .env.example .env   # y completa DATABASE_URL como mínimo
npm run build && node --env-file=.env server/index.js
```

Sin ZeptoMail configurado, en local la pantalla de acceso muestra el enlace directamente (nunca en producción).
