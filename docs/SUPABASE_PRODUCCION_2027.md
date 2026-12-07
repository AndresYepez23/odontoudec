# Estado de Supabase para la expansión 2027

Corte: 5 de diciembre de 2026. Proyecto `jqbrheonqqsiijrprsqs` (OdontoUdec). Este documento no contiene credenciales ni datos de estudiantes.

## Base de datos y respaldo

- El proyecto está `ACTIVE_HEALTHY` en PostgreSQL 17 y contiene 150 perfiles existentes. Las tres migraciones de mercado, cola editorial y progreso de otros programas no figuran en el historial remoto. Ninguna se aplicó durante esta revisión.
- La organización usa el plan **Free** y no tiene ramas de desarrollo de Supabase. La [documentación oficial de respaldos](https://supabase.com/docs/guides/platform/backups) reserva los respaldos diarios automáticos para Pro, Team y Enterprise; para Free recomienda exportar periódicamente con `supabase db dump`.
- La conexión disponible permite consultas SQL y despliegue de Edge Functions, pero no ofrece una operación para listar o descargar respaldos. En el entorno de ejecución no están instalados `supabase` ni `pg_dump`, ni hay credencial de conexión a PostgreSQL o token de administración en variables de entorno. Por tanto **no existe un punto de restauración verificado con el acceso actual**. No debe aplicarse una migración a la base activa hasta producir y comprobar una copia fuera de la base, o verificar un respaldo restaurable por otro mecanismo autorizado.
- `scripts/test-migrations-local.sh` pasó en PostgreSQL 16 y 17 aislados con un fixture mínimo. No reemplaza una restauración de producción ni las pruebas con el esquema completo y roles reales.

Para desbloquear SQL: obtener de forma segura una credencial de conexión de solo el tiempo necesario para `supabase db dump`/`pg_dump` (sin guardarla en Git ni en el chat), generar un respaldo cifrado en almacenamiento privado, comprobar su tamaño e integridad y restaurarlo en un entorno de prueba. Allí aplicar las tres migraciones, verificar recuentos y roles, y probar las funciones existentes antes de tocar producción. Si se opta por cambiar de plan, comprobar el costo y la existencia de un respaldo real antes de migrar.

## Edge Functions desplegadas

Las dos funciones nuevas usan únicamente tablas y RPC ya presentes: `survey_submissions(id, survey_key, user_id, answers, submitted_at)`, `user_roles`, `profiles` y `patient_bank_submit(...)->uuid`. Se desplegaron secuencialmente sin modificar la base. Antes del cambio, el código remoto coincidía byte por byte con `main` en `fc4f9c5`; ese commit es la copia de reversión.

| Función | Antes | Ahora | SHA-256 de la versión activa |
| --- | --- | --- | --- |
| `survey-submissions` | v5 | v6 | `7538c6563b91d23ea67d9d82f94861f5ff3b13c0af94399104e1102db9917204` |
| `patient-bank-intake` | v7 | v8 | `295f99699aadbb4378435f12e8df8ace4f3895512af253dd9d8c03a4b4841b5f` |

Después de cada despliegue se leyó la función remota y se comprobó que su fuente coincidía con la rama de expansión. Las pruebas HTTP sin escritura devolvieron: `survey-submissions` sin sesión → 401, `patient-bank-intake` sin consentimiento → 400, y preflight `OPTIONS` → 200 en ambas. Los tests locales de encuesta y privacidad pasaron 7/7. No se generaron respuestas de encuesta ni solicitudes de pacientes de prueba en producción. Aún falta probar el camino de éxito con cuentas reales representativas.

La consulta agregada de logs desde las 19:55 UTC mostró exactamente esas cuatro peticiones en las versiones nuevas (200/401 en encuesta v6; 200/400 en pacientes v8). Los registros de función de v6 y v8 solo tuvieron nivel `log`; no apareció nivel `error`. No se leyeron cuerpos de solicitud ni datos personales. Esta muestra inicial no demuestra ausencia de fallos con tráfico real posterior.

Si una regresión aparece, volver a desplegar el archivo correspondiente de `main: supabase/functions/<nombre>/index.ts` manteniendo `verify_jwt=false`. Versiones previas: encuesta v5, SHA `9fe1950b9cc723ebb7a1b74e759eb6feefa6e1d7caeba81d518d7adcac0368c0`; pacientes v7, SHA `ecf3261dda860f5ae1922009476dcac084eb9aceaafe5465511f392446b604e5`. El despliegue de funciones es reversible por versión de código, pero una reversión no elimina datos que los usuarios hayan enviado.

## Estado de seguridad existente

Las tablas públicas consultadas tienen RLS activo. `public.is_admin()` ya concedía `EXECUTE` a `authenticated` y no a `anon`; el grant de la migración propuesta es compatible. El asesor de Supabase informa advertencias previas: una RPC pública `SECURITY DEFINER`, protección contra contraseñas filtradas desactivada y otras RPC `SECURITY DEFINER` invocables por cuentas autenticadas. Estas requieren revisión específica antes de declarar cerrada la auditoría de seguridad; no se cambiaron durante esta entrega.
