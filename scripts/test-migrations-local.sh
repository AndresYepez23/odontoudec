#!/usr/bin/env bash
# Prueba aislada de las tres migraciones 20261203/20261204.
# Ejecutar desde cualquier directorio: bash scripts/test-migrations-local.sh
# Requisitos: Docker activo y la imagen postgres:16-alpine disponible localmente
# (si falta, ejecutar una vez: docker pull postgres:16-alpine).
# Usa un contenedor temporal sin puertos ni red. No requiere credenciales ni
# variables de Supabase y no modifica bases de datos externas.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="odontoudec-sql-$RANDOM-$$"
IMAGE="postgres:16-alpine"

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "Docker debe estar instalado y activo." >&2
  exit 1
fi
if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "Falta $IMAGE. Ejecuta: docker pull $IMAGE" >&2
  exit 1
fi

cleanup() { docker stop "$CONTAINER" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

docker run --rm -d --name "$CONTAINER" --network none \
  -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null
for attempt in {1..60}; do
  if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  if (( attempt == 60 )); then echo "PostgreSQL local no arrancó." >&2; exit 1; fi
  sleep 0.5
done

psql_local() {
  docker exec -i -e PGOPTIONS='-c client_min_messages=warning' "$CONTAINER" \
    psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$1"
}

fixture() {
  psql_local "$1" <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.profiles (
  id uuid primary key references auth.users(id),
  profile_visibility text not null default 'public'
);
alter table public.profiles enable row level security;
create policy "Profiles visible by privacy setting" on public.profiles
  for select to anon, authenticated
  using (profile_visibility = 'public' or id = (select auth.uid()));
create function public.is_admin() returns boolean language sql stable as
  $$ select current_setting('request.jwt.claim.role', true) = 'admin' $$;
-- Reproduce el REVOKE de 20261101120000. La migración de mercado debe
-- conceder EXECUTE explícitamente a authenticated.
revoke execute on function public.is_admin() from public, anon, authenticated;
create table storage.buckets (
  id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id), name text
);
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant select on public.profiles to anon, authenticated;
grant select, insert, delete on storage.objects to anon, authenticated;
SQL
}

MIGRATIONS=(
  "$ROOT/supabase/migrations/20261203000000_student_market.sql"
  "$ROOT/supabase/migrations/20261204010000_editorial_queue.sql"
  "$ROOT/supabase/migrations/20261204020000_multiprogram_progress.sql"
)

fixture postgres >/dev/null
for migration in "${MIGRATIONS[@]}"; do
  { printf 'begin;\n'; cat "$migration"; printf '\ncommit;\n'; } | psql_local postgres >/dev/null
done

psql_local postgres >/dev/null <<'SQL'
insert into auth.users(id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');
insert into public.profiles(id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');
do $$
begin
  if not has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE') then
    raise exception 'Falta EXECUTE de is_admin para authenticated';
  end if;
  if has_function_privilege('anon', 'public.is_admin()', 'EXECUTE') then
    raise exception 'anon puede ejecutar is_admin';
  end if;
  if has_table_privilege('authenticated', 'public.editorial_entries', 'SELECT') then
    raise exception 'La cola editorial es visible al navegador';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select set_config('request.jwt.claim.role','student',false);
insert into public.market_listings(seller_id,title,description,category,price_cop)
values ('11111111-1111-4111-8111-111111111111','Libro de prueba',
  'Descripción larga de libro universitario','libros',10000)
returning id as listing_id \gset
select set_config('test.listing_id', :'listing_id', false);
update public.market_listings
set image_path = '11111111-1111-4111-8111-111111111111/' || :'listing_id' ||
  '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp'
where id = :'listing_id';
insert into storage.objects(bucket_id,name) values
  ('market-photos','11111111-1111-4111-8111-111111111111/' || :'listing_id' ||
  '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp');
insert into public.program_subject_progress(user_id,program_slug,subject_name,semester)
values ('11111111-1111-4111-8111-111111111111','programa-medicina','Bioquímica',2);
do $$
begin
  if (select count(*) from public.market_listings where id=current_setting('test.listing_id')::uuid) <> 1 then
    raise exception 'El vendedor no ve su anuncio pendiente';
  end if;
end $$;
reset role;

set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$
begin
  if (select count(*) from public.market_listings where id=current_setting('test.listing_id')::uuid) <> 0 then
    raise exception 'anon ve un anuncio pendiente';
  end if;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select set_config('request.jwt.claim.role','admin',false);
update public.market_listings set status='published'
where id = current_setting('test.listing_id')::uuid;
do $$
begin
  if (select reviewed_by from public.market_listings where id=current_setting('test.listing_id')::uuid)
      is distinct from '22222222-2222-4222-8222-222222222222'::uuid then
    raise exception 'La revisión no registró al administrador';
  end if;
end $$;
reset role;

set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$
begin
  if (select count(*) from public.market_listings where id=current_setting('test.listing_id')::uuid) <> 1 then
    raise exception 'anon no ve el anuncio aprobado';
  end if;
  if (select count(*) from storage.objects where name like '%' || current_setting('test.listing_id') || '%') <> 1 then
    raise exception 'anon no ve la foto aprobada';
  end if;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select set_config('request.jwt.claim.role','student',false);
insert into public.market_favorites(user_id,listing_id)
values ('22222222-2222-4222-8222-222222222222',current_setting('test.listing_id')::uuid);
insert into public.market_reports(listing_id,reporter_id,reason)
values (current_setting('test.listing_id')::uuid,'22222222-2222-4222-8222-222222222222','spam');
do $$
begin
  if exists (select 1 from public.program_subject_progress where subject_name='Bioquímica') then
    raise exception 'Un estudiante ve el progreso de otro';
  end if;
  begin
    insert into public.program_subject_progress(user_id,program_slug,subject_name,semester)
    values ('11111111-1111-4111-8111-111111111111','programa-medicina','Anatomía',1);
    raise exception 'Un estudiante pudo insertar progreso de otro';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
insert into public.editorial_entries(slug,area,title,description,sections,sources,author_id,last_editor_id)
values ('prueba-editorial','odontologia','Título editorial',
  'Descripción suficientemente larga para la prueba',
  '[{"title":"Uno"},{"title":"Dos"}]', '[{"label":"Fuente"}]',
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111111')
returning id as editorial_id \gset
select set_config('test.editorial_id', :'editorial_id', false);
update public.editorial_entries set revision=2,status='review'
where id=:'editorial_id';
do $$
begin
  if (select count(*) from public.editorial_entry_revisions
      where entry_id=current_setting('test.editorial_id')::uuid) <> 2 then
    raise exception 'El historial editorial no registró ambas revisiones';
  end if;
end $$;
reset role;
SQL

# La segunda aplicación editorial debe conservar los datos y recrear triggers.
{ printf 'begin;\n'; cat "${MIGRATIONS[1]}"; printf '\ncommit;\n'; } | psql_local postgres >/dev/null

docker exec "$CONTAINER" createdb -U postgres odonto_rollback
fixture odonto_rollback >/dev/null
{
  printf 'begin;\n'
  cat "${MIGRATIONS[@]}"
  printf '\nrollback;\n'
  cat <<'SQL'
do $$
begin
  if to_regclass('public.market_listings') is not null
    or to_regclass('public.editorial_entries') is not null
    or to_regclass('public.program_subject_progress') is not null
    or exists (select 1 from information_schema.columns
      where table_schema='public' and table_name='profiles' and column_name='program_slug')
    or exists (select 1 from storage.buckets where id='market-photos') then
    raise exception 'Rollback dejó objetos de las migraciones';
  end if;
end $$;
SQL
} | psql_local odonto_rollback >/dev/null

echo "OK: migraciones, permisos, RLS, historial editorial y rollback local."
