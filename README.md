# Correos Microsoft

App local para leer correos de varias cuentas personales de Microsoft, con foco en códigos de verificación (OTP).

## Registro en Azure (una sola vez)

1. Entra a https://portal.azure.com → **Microsoft Entra ID** → **App registrations** → **New registration**.
2. Nombre: el que quieras. **Supported account types:** "Personal Microsoft accounts only" (o la opción que incluye cuentas personales).
3. **Redirect URI:** tipo *Web*, valor `http://localhost:3000/api/auth/callback`.
4. Tras crear, copia el **Application (client) ID**.
5. En **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated** → agrega `Mail.Read`, `offline_access`, `User.Read`.
6. En **Authentication**, asegúrate de permitir el flujo de código (PKCE; no se necesita client secret).

## Configuración local

1. Copia `.env.local.example` a `.env.local` y pon tu `AZURE_CLIENT_ID`.
2. Instala dependencias: `pnpm install`.

## Uso

1. `pnpm dev` y abre http://localhost:3000.
2. Clic en **+ Agregar cuenta**, inicia sesión con una cuenta Microsoft y concede permisos.
3. La cuenta queda guardada; repite para cada cuenta.
4. Selecciona una cuenta en el combo para ver sus últimos correos (bandeja + no deseado). Los códigos detectados aparecen como badge; **Refrescar** vuelve a consultar.

## Tests

`pnpm test`
