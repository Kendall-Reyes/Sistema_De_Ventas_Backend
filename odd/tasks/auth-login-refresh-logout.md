# Login/Logout/Refresh (mobile)

## Specs
- S1. `POST /auth/login` con `email` y `password` (email normalizado trim+lowercase como en user). Respuesta JSON: `accessToken` (JWT, 15 min), `refreshToken` (opaco aleatorio, entregado en JSON), y `user` con datos públicos (`id`, `email`, `firstName`, `lastName`, `phone`).
- S2. Validación login: buscar usuario por email + `auth_provider` LOCAL activo/no borrado; si no existe/no es LOCAL/no tiene `passwordHash`/usuario borrado o bcrypt no coincide => `401` genérico "Invalid credentials" (no filtrar existencia). Comparación con bcrypt.
- S3. Sesión/refresh: refresh token opaco aleatorio; en DB guardar solo hash (`sha256`) en `session.token_hash`; `expires_at` 30 días; `family_id` nuevo en login; guardar `ip_address`/`user_agent`.
- S4. `POST /auth/refresh` con `refreshToken`: valida hash, no borrada/no revocada/no expirada/no reemplazada; rota en transacción (nueva sesión misma `familyId`, nuevo hash/expires, marca anterior `replace_by_id`). Si token inválido/expirado/revocado/reemplazado (reuso) => `401`; en reuso revoca toda la familia.
- S5. `POST /auth/logout` con `refreshToken`: revoca sesión/familia actual. Respuesta 200/204 sin filtrar secretos.
- S6. JWT access corto 15 min, firmado por secret de env. Refresh 30 días.
- S7. Pruebas: unitarias auth service (login ok/falla, refresh ok/reuso/expirado, logout), colección Postman, y e2e crear usuario + login + logout.

## Tasks
- [x] T1 (S1-S6) Repo/DTOs/service/controller/module para login+refresh+logout, JWT 15m, refresh 30d hash+rotación.
- [x] T2 (S7) Tests unitarios + e2e + colección Postman.

## Log
- L1 (2026-12-22): "Ya tenemos el endpoint para crear un usuario..." (solicitud original del usuario). Decisiones confirmadas: incluir logout; JWT 15 min; sesión 30 días; refresh en JSON body (recomendado para app mobile, guardar en Keychain/Keystore); respuesta incluye user básico; agregar Postman collection y e2e crear usuario+login+logout.
