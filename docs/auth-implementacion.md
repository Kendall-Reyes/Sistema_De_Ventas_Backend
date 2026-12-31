# Implementacion Auth (login / refresh / logout)

## Resumen
Se implemento autenticacion para app mobile sobre el modelo existente `app_user`, `auth_provider` y `session` (Prisma, esquema `core`).

Alcance implementado:
- `POST /auth/login` con email + contrasena.
- `POST /auth/refresh` con rotacion de refresh token.
- `POST /auth/logout` por revocacion de familia de sesion.
- JWT access token corto (15 min).
- Refresh token opaco con sesion de 30 dias.
- Comparacion de contrasena con `bcrypt`.
- Respuesta con datos publicos del usuario.
- Pruebas unitarias, e2e y coleccion Postman.

## Decisiones confirmadas
- Refresh token en **body JSON** (recomendado para mobile). En mobile se debe guardar en almacenamiento seguro del SO (iOS Keychain / Android Keystore); el access token en memoria.
- No se usa cookie HttpOnly para refresh en este flujo mobile.
- El refresh token **no** es JWT: es opaco aleatorio. En base de datos se guarda solo su hash (`sha256`) en `session.token_hash`.
- Access token JWT firmado (HS256) con expiracion de 15 minutos.
- Mensajes de credenciales invalidas genericos para no filtrar existencia de emails.

## Modelo / entidades usadas
- `app_user`: identidad del usuario (`email` unico, `deleted_at`, datos de perfil).
- `auth_provider`: credencial LOCAL (`provider = LOCAL`, `password_hash`). Se busca provider activo/no borrado.
- `session`: sesion de refresh (`token_hash` unico, `family_id`, `replace_by_id`, `expires_at`, `revoked_at`, `ip_address`, `user_agent`, `last_used_at`, `deleted_at`).

## Endpoints

### POST /auth/login
Request:
```json
{
  "email": "usuario@correo.com",
  "password": "Password1234"
}
```

Comportamiento:
- Normaliza email (`trim` + lowercase), igual que en creacion de usuario.
- Busca usuario + `auth_provider` LOCAL activo/no borrado.
- Verifica password con `bcrypt.compare`.
- Si usuario no existe / borrado / sin provider LOCAL / password invalida: `401` con `"Invalid credentials"`.
- Crea sesion nueva (`family_id` nuevo, refresh opaco aleatorio, hash SHA-256, expira en 30 dias, guarda IP/User-Agent).
- Devuelve access token + refresh token + usuario publico.

Response 200:
```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<opaque-refresh-token>",
  "user": {
    "id": 1,
    "email": "usuario@correo.com",
    "firstName": "Ana",
    "lastName": "Gomez",
    "phone": "+50688888888",
    "createdAt": "2026-11-11T12:00:00.000Z"
  }
}
```

### POST /auth/refresh
Request:
```json
{
  "refreshToken": "<opaque-refresh-token>"
}
```

Comportamiento:
- Hashea el refresh recibido y busca la sesion por `token_hash`.
- Rechaza si no existe, esta borrada, revocada, expirada o ya reemplazada.
- Si detecta reuso (token revocado/reemplazado): revoca toda la `family_id` y responde `401`.
- Si es valido: rota en transaccion (crea nueva sesion misma `family_id`, nuevo hash/expiracion; marca sesion anterior con `replace_by_id` y `revoked_at`).
- Devuelve nuevo par access/refresh + usuario publico.

Response 200: mismo shape que login.

Errores:
- `401` `"Invalid refresh token"` (generico).

### POST /auth/logout
Request:
```json
{
  "refreshToken": "<opaque-refresh-token>"
}
```

Comportamiento:
- Hashea el refresh recibido y busca la sesion.
- Si existe, revoca toda la familia (`revoked_at` en sesiones activas de la familia).
- Si no existe, responde igual (idempotente, no filtra existencia).
- Response `204 No Content`.

## Seguridad
- Password verificada con `bcrypt.compare`.
- Access token corto (15 min) para limitar impacto.
- Refresh token opaco aleatorio (64 bytes base64url).
- Solo se persiste `sha256(refreshToken)` en DB, nunca el token en claro.
- Rotacion de refresh token en cada refresh (`replace_by_id` + misma `family_id`).
- Deteccion de reuso: refresh revocado/reemplazado revoca toda la familia.
- `deletedAt` considerado para usuario/proveedor/sesion.
- No se exponen `passwordHash` ni `token_hash`.
- Respuesta de usuario limitada a campos publicos (`id`, `email`, `firstName`, `lastName`, `phone`, `createdAt`).

Nota sobre riesgo: devolver el refresh token no es inseguro por si mismo; el riesgo es su robo. Mitigaciones clave: HTTPS, almacenamiento seguro en mobile, hash en DB, TTL corto de access, rotacion y revocacion por familia.

## Archivos principales
- `src/modules/auth/auth.controller.ts` - endpoints login/refresh/logout + Swagger.
- `src/modules/auth/auth.service.ts` - logica de auth, hash/compare, rotacion, revocacion.
- `src/modules/auth/jwt-token.service.ts` - firma JWT access (HS256, TTL configurable).
- `src/modules/auth/auth.module.ts` - wiring Nest.
- `src/modules/auth/repositories/auth.repository.ts` - contrato repositorio auth.
- `src/modules/auth/repositories/prisma-auth.repository.ts` - Prisma (sesiones/lookup local).
- `src/modules/auth/dto/login.dto.ts` - DTO login.
- `src/modules/auth/dto/refresh-token.dto.ts` - DTO refresh/logout.
- `src/modules/auth/auth.service.spec.ts` - pruebas unitarias.

## Pruebas / artefactos
- Unit: `src/modules/auth/auth.service.spec.ts`
- E2E: `test/auth.e2e-spec.ts` (crea usuario + login + refresh + logout; valida rotacion y rechazo tras logout/reuso).
- Postman: `docs/auth.postman_collection.json`

## Variables de entorno
En `.env.example`:
```env
JWT_ACCESS_SECRET="change-me-in-production"
JWT_ACCESS_TTL_MINUTES=15
REFRESH_TTL_DAYS=30
```

## Como ejecutar pruebas
```bash
pnpm test
pnpm test:e2e
```

Resultado verificado en esta sesion:
- `pnpm test`: OK (4 archivos, 39 tests).
- `pnpm test:e2e`: OK (1 archivo, 1 test) tras ajustes de entorno de test e2e.

## Ajustes de soporte realizados
- `test/setup-e2e.ts`: carga `.env` para e2e.
- `vitest.config.e2e.ts`: agrega `setupFiles`.
- Se elimino `test/app.e2e-spec.ts` (test plantilla roto que esperaba `GET /` 200 "Hello World!").

## Pendientes / siguiente paso sugerido
- (Opcional) Agregar guard/strategy para proteger rutas con `Authorization: Bearer <accessToken>`.
- (Opcional) Endpoint `/auth/me` para validar token y devolver perfil.
- (Opcional) Rate limiting en login/refresh.
- Revisar este documento y continuar manana con la proteccion de endpoints.
