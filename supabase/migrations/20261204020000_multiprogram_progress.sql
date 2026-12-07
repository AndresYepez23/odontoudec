-- Existing academic_progress rows remain the Odontología record for each account.
-- A null program keeps the legacy Odontología profile behavior.
alter table public.profiles
  add column if not exists program_slug text;

alter table public.profiles
  add constraint profiles_program_slug_check
  check (program_slug is null or program_slug in (
    'programa-odontologia', 'programa-medicina', 'programa-enfermeria',
    'programa-derecho', 'programa-ingenieria-de-sistemas',
    'programa-ingenieria-civil', 'programa-administracion-de-empresas',
    'programa-contaduria-publica', 'programa-economia',
    'programa-trabajo-social', 'programa-comunicacion-social',
    'programa-quimica-farmaceutica', 'programa-biologia',
    'programa-matematicas', 'programa-ingenieria-de-alimentos',
    'programa-historia'
  ));

create table public.program_subject_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_slug text not null,
  subject_name text not null check (char_length(btrim(subject_name)) between 2 and 120),
  semester smallint not null check (semester between 1 and 12),
  status text not null default 'in_progress'
    check (status in ('pending', 'in_progress', 'approved', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint program_subject_progress_program_check
    check (program_slug in (
      'programa-medicina', 'programa-enfermeria', 'programa-derecho',
      'programa-ingenieria-de-sistemas', 'programa-ingenieria-civil',
      'programa-administracion-de-empresas', 'programa-contaduria-publica',
      'programa-economia', 'programa-trabajo-social',
      'programa-comunicacion-social', 'programa-quimica-farmaceutica',
      'programa-biologia', 'programa-matematicas',
      'programa-ingenieria-de-alimentos', 'programa-historia'
    )),
  constraint program_subject_progress_unique
    unique (user_id, program_slug, subject_name, semester)
);

create index program_subject_progress_user_program_idx
  on public.program_subject_progress (user_id, program_slug, semester);

alter table public.program_subject_progress enable row level security;

revoke all on public.program_subject_progress from anon;
grant select, insert, update, delete on public.program_subject_progress to authenticated;

create policy "Students read own program subjects"
  on public.program_subject_progress for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Students add own program subjects"
  on public.program_subject_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Students update own program subjects"
  on public.program_subject_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Students remove own program subjects"
  on public.program_subject_progress for delete to authenticated
  using ((select auth.uid()) = user_id);
