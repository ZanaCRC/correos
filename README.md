# Correos Microsoft

App local para leer correos de varias cuentas personales de Microsoft, con foco en códigos de verificación (OTP).

## Registro en Azure (una sola vez)

Necesitas un directorio (tenant) para registrar la app. Las cuentas personales ya
no pueden registrar apps "sueltas": si no tienes directorio, crea una **cuenta
gratuita de Azure** en https://azure.microsoft.com/free (pide tarjeta solo para
verificar identidad; no cobra, y el registro de apps y leer correo por Graph son
gratis). El Microsoft 365 Developer Program NO es necesario.

1. Entra a https://entra.microsoft.com → **Identidad → Aplicaciones → Registros de aplicaciones → Nuevo registro**.
2. Nombre: el que quieras. **Tipos de cuenta admitidos:** "Solo cuentas personales de Microsoft".
3. **URI de redirección:** plataforma *Web*, valor `http://localhost:3000/api/auth/callback`.
4. Tras crear, copia el **Application (client) ID**.
5. En **Permisos de API → Agregar permiso → Microsoft Graph → Delegados** agrega `Mail.Read`, `offline_access`, `User.Read`.
6. En **Certificados y secretos → Nuevo secreto de cliente**, crea uno y copia su **Valor** (no el Secret ID; solo se muestra una vez). Las apps registradas como plataforma *Web* son cliente confidencial y Microsoft exige este secreto.

## Configuración local

1. Copia `.env.local.example` a `.env.local` y completa `AZURE_CLIENT_ID` y `AZURE_CLIENT_SECRET`.
2. Instala dependencias: `pnpm install`.

## Uso

1. `pnpm dev` y abre http://localhost:3000.
2. Clic en **+ Agregar cuenta**, elige una cuenta Microsoft y concede permisos. Microsoft siempre muestra el selector, así puedes elegir "Usar otra cuenta".
3. La cuenta queda guardada; repite para cada cuenta.
4. Selecciona una cuenta en el combo para ver sus últimos correos (bandeja + no deseado). Los códigos detectados se muestran resaltados con botón de copiar; **Refrescar** vuelve a consultar.

## Inicio rápido y autoarranque (Windows)

- **`iniciar.cmd`** (doble clic): instala dependencias y construye la primera vez, arranca la app y abre el navegador en http://localhost:3000. Deja esa ventana abierta mientras la uses.
- **`instalar-autoarranque.cmd`** (doble clic): hace que la app arranque sola al encender la PC (ventana minimizada). Ejecútalo una vez, después de un primer `iniciar.cmd` correcto.
- **`desinstalar-autoarranque.cmd`**: desactiva el autoarranque.

## Notas

- El secreto de cliente **expira** (máx. 24 meses). Cuando caduque, crea uno nuevo en Azure y actualiza `AZURE_CLIENT_SECRET`.
- Los tokens se guardan en `accounts.json` (gitignored). Define `STORE_ENCRYPTION_KEY` para cifrarlo.

## Tests

`pnpm test`
