-- Cola editorial privada. La publicación requiere exportación y generación estática revisada.
create table if not exists public.editorial_entries (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  area text not null check (area in ('universidad', 'cartagena', 'odontologia', 'oportunidades', 'pacientes', 'actualidad', 'biblioteca')),
  title text not null check (char_length(title) between 8 and 150),
  description text not null check (char_length(description) between 30 and 300),
  author_name text,
  category text,
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) between 2 and 12),
  sources jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) between 1 and 12),
  status text not null default 'draft' check (status in ('draft', 'review', 'approved', 'archived')),
  scheduled_at timestamptz,
  author_id uuid not null,
  last_editor_id uuid not null,
  reviewed_by uuid,
  reviewed_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint editorial_approved_has_review check (
    status <> 'approved' or (reviewed_by is not null and reviewed_at is not null)
  ),
  constraint editorial_news_metadata check (
    area <> 'actualidad' or (
      char_length(trim(coalesce(author_name, ''))) between 4 and 100
      and category is not null
      and category in ('universidad', 'cartagena', 'educacion', 'odontologia', 'salud', 'investigacion', 'tecnologia', 'movilidad', 'eventos', 'oportunidades')
    )
  )
);

create table if not exists public.editorial_entry_revisions (
  entry_id uuid not null references public.editorial_entries(id) on delete restrict,
  revision integer not null,
  editor_id uuid not null,
  snapshot jsonb not null,
  recorded_at timestamptz not null default now(),
  primary key (entry_id, revision)
);

create index if not exists editorial_entries_status_updated_idx
  on public.editorial_entries (status, updated_at desc);
create index if not exists editorial_entries_scheduled_idx
  on public.editorial_entries (scheduled_at) where status = 'approved';

create or replace function public.editorial_enforce_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.revision <> old.revision + 1 then
    raise exception 'editorial_revision_conflict';
  end if;
  new.created_at := old.created_at;
  new.author_id := old.author_id;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.editorial_record_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.editorial_entry_revisions (entry_id, revision, editor_id, snapshot)
  values (new.id, new.revision, new.last_editor_id, to_jsonb(new));
  return new;
end;
$$;

drop trigger if exists editorial_enforce_revision_before_update on public.editorial_entries;
create trigger editorial_enforce_revision_before_update
before update on public.editorial_entries
for each row execute function public.editorial_enforce_revision();

drop trigger if exists editorial_record_revision_after_write on public.editorial_entries;
create trigger editorial_record_revision_after_write
after insert or update on public.editorial_entries
for each row execute function public.editorial_record_revision();

alter table public.editorial_entries enable row level security;
alter table public.editorial_entry_revisions enable row level security;

-- El navegador no tiene acceso directo, aunque Data API exponga el esquema public.
revoke all on table public.editorial_entries from public, anon, authenticated;
revoke all on table public.editorial_entry_revisions from public, anon, authenticated;
revoke all on function public.editorial_enforce_revision() from public, anon, authenticated;
revoke all on function public.editorial_record_revision() from public, anon, authenticated;
grant select, insert, update on table public.editorial_entries to service_role;
grant select, insert on table public.editorial_entry_revisions to service_role;

comment on table public.editorial_entries is 'Borradores privados revisados por administradores. La aprobación no publica el contenido automáticamente.';
