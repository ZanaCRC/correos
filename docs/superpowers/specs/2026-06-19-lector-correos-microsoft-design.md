# Diseño: Lector de correos Microsoft (multi-cuenta, enfoque en códigos OTP)

Fecha: 2026-06-19
Estado: Aprobado (diseño)

## Objetivo

Aplicación local que lee correos de múltiples cuentas personales de Microsoft
(@outlook.com, @hotmail.com, @live.com), con foco en mostrar rápido los códigos
de verificación (OTP). Las cuentas se seleccionan desde un combo y están
siempre disponibles al abrir la app sin volver a iniciar sesión.

## Decisiones tomadas (brainstorming)

- Tipo de cuentas: personales (MSA), no corporativas.
- Escala: 10-50 cuentas; login OAuth una sola vez por cuenta es aceptable.
- Despliegue: solo local, un único usuario (la propia máquina).
- Códigos: detectar el OTP y mostrarlo arriba con botón copiar; igual se puede
  ver el correo completo.
- Frescura: cargar al elegir cuenta + botón de refrescar manual. Sin
  auto-refresco ni tiempo real.

## Enfoque

Next.js 16 (ya scaffolded) hablando con **Microsoft Graph API** vía OAuth2
(authorization code + PKCE). Una sola app registrada en Azure. Cada cuenta hace
login una vez; se guarda su refresh token localmente para que aparezca en el
combo en arranques futuros sin re-login.

Descartado:
- IMAP con contraseña básica: Microsoft lo desactivó en cuentas personales.
- Webhooks / tiempo real: no aplica en un entorno local sin túnel.

## Arquitectura y componentes

Cada unidad tiene un propósito único y una interfaz clara.

### 1. Registro en Azure (manual, una vez)
- Tipo: "Cuentas en cualquier directorio organizativo y cuentas personales de
  Microsoft" (o solo personales).
- Redirect URI: `http://localhost:3000/api/auth/callback`.
- Permisos delegados: `Mail.Read`, `offline_access`, `User.Read`.
- Cliente público (PKCE), sin secreto.
- Resultado: `AZURE_CLIENT_ID` en `.env.local`.

### 2. Almacenamiento local (`src/lib/store.ts`)
- Archivo JSON en la raíz (gitignored), p. ej. `accounts.json`.
- Cifrado opcional con clave en `.env.local` (AES-256-GCM). Por defecto:
  archivo en claro pero gitignored; cifrado activable.
- Estructura por cuenta: `{ id, email, displayName, refreshToken, addedAt }`.
- Interfaz: `listAccounts()`, `getAccount(id)`, `upsertAccount(account)`,
  `removeAccount(id)`.

### 3. Autenticación (rutas API)
- `GET /api/auth/login`: genera PKCE (verifier+challenge), guarda el verifier
  temporal (cookie httpOnly), y redirige al endpoint de autorización de
  Microsoft (`/consumers/oauth2/v2.0/authorize`).
- `GET /api/auth/callback`: recibe el `code`, lo intercambia en
  `/consumers/oauth2/v2.0/token` usando el verifier, obtiene access+refresh
  token, consulta `User.Read` para email/nombre y hace `upsertAccount`.
  Redirige a la home.

### 4. Servicio de tokens (`src/lib/token.ts`)
- `getAccessToken(accountId)`: toma el refresh token guardado, pide un access
  token nuevo al endpoint de token, y si Microsoft rota el refresh token lo
  actualiza en el store. Devuelve el access token (en memoria, no se persiste).

### 5. Servicio Graph (`src/lib/graph.ts`)
- `listMessages(accountId)`: trae los últimos ~15 mensajes de Bandeja de
  entrada y de Correo no deseado, mezclados y ordenados por
  `receivedDateTime` desc. Campos: `id, subject, from, receivedDateTime,
  bodyPreview, isRead`.
- `getMessage(accountId, id)`: trae el mensaje completo incluyendo `body`
  (HTML).
- Maneja errores de Graph (token inválido, 429) de forma explícita.

### 6. Detector de OTP (`src/lib/otp.ts`)
- `extractCode(subject, text)`: heurística que busca tokens de 4-8 caracteres
  (dígitos o alfanuméricos en mayúscula) cercanos a palabras clave (código,
  code, verificación, verification, OTP, security code, contraseña temporal,
  one-time, etc.). Devuelve el candidato más probable o `null`.
- Es la lógica con más casos límite; recibirá la mayor cobertura de pruebas.

### 7. Rutas API de datos
- `GET /api/accounts`: lista cuentas para el combo (sin tokens).
- `GET /api/messages?account=<id>`: usa Graph para devolver la lista.
- `GET /api/messages/[id]?account=<id>`: devuelve el mensaje completo.
- `DELETE /api/accounts/[id]`: quita una cuenta.

### 8. Interfaz (`src/app/page.tsx` + componentes)
- Barra superior: **combo de cuentas** + **"+ Agregar cuenta"** (lleva a
  `/api/auth/login`) + **Refrescar**.
- Lista de correos: remitente, asunto, hora, **badge con el código detectado**
  y botón copiar directo en la fila.
- Detalle del correo: **banner grande con el código y botón Copiar** arriba,
  debajo el cuerpo HTML renderizado de forma segura en un **iframe sandbox**
  (sin scripts, sin permitir formularios externos).

## Flujo de datos

1. Abrir app → `GET /api/accounts` → llena el combo.
2. Elegir cuenta → `GET /api/messages?account=id` → servidor refresca token vía
   `getAccessToken` → llama a Graph → lista con código detectado por fila.
3. Clic en correo → `GET /api/messages/[id]` → banner de código + cuerpo en
   iframe.
4. "+ Agregar cuenta" → flujo OAuth → vuelve y aparece en el combo.

## Seguridad

- Solo local (`localhost`), un usuario.
- `accounts.json` y `.env.local` gitignored; cifrado AES opcional del store.
- HTML de correos saneado/aislado en iframe `sandbox` para evitar ejecución de
  scripts y filtrado de datos.
- Tokens de acceso solo en memoria del servidor; nunca al cliente.

## Pruebas

- Unitarias exhaustivas de `extractCode` (muchos formatos de OTP en español e
  inglés, falsos positivos como números de teléfono/fechas).
- Pruebas de `token.ts` y `graph.ts` con respuestas de Microsoft simuladas
  (mock de fetch): refresh exitoso, refresh rotado, token inválido, 429.
- Prueba del detector integrado en la lista (mensaje con código → badge).

## Fuera de alcance (YAGNI)

- Multi-usuario / despliegue en nube.
- Auto-refresco y webhooks de tiempo real.
- Enviar correos, mover/eliminar mensajes, búsqueda avanzada.
- Cuentas corporativas (Entra) y otros proveedores (Gmail, etc.).
