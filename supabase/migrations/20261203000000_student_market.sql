-- Mercado estudiantil. Aplicar después de verificar respaldo y probar con roles.
-- Nuevas tablas: no cambia perfiles, mensajes ni publicaciones anteriores.
create table public.market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 8 and 100),
  description text not null check (char_length(btrim(description)) between 20 and 1200),
  category text not null check (category in (
    'instrumental', 'materiales', 'uniformes', 'libros', 'academicos',
    'habitaciones', 'compartir-vivienda', 'servicios'
  )),
  price_cop integer not null check (price_cop between 0 and 999999999),
  status text not null default 'pending' check (status in ('pending','published','sold','removed','rejected')),
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  constraint market_image_owner_path check (
    image_path is null or image_path ~ (
      '^' || seller_id::text || '/' || id::text || '/[0-9a-f-]{36}[.](jpg|jpeg|webp)$'
    )
  )
);
create index market_listings_public_idx on public.market_listings (created_at desc, id desc)
  where status = 'published';
create index market_listings_seller_idx on public.market_listings (seller_id, created_at desc);
create index market_listings_pending_idx on public.market_listings (created_at)
  where status = 'pending';

create table public.market_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.market_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index market_favorites_listing_idx on public.market_favorites (listing_id);

create table public.market_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.market_listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('prohibido','fraude','spam','informacion','otro')),
  details text not null default '' check (char_length(details) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  unique (listing_id, reporter_id)
);
create index market_reports_listing_idx on public.market_reports (listing_id);

alter table public.market_listings enable row level security;
alter table public.market_favorites enable row level security;
alter table public.market_reports enable row level security;

-- Policies and the moderation UI call this function as authenticated. Earlier
-- migrations revoked PUBLIC access, so grant this role explicitly.
grant execute on function public.is_admin() to authenticated;

revoke all on public.market_listings, public.market_favorites, public.market_reports from public, anon, authenticated;
grant select on public.market_listings to anon, authenticated;
grant insert (seller_id, title, description, category, price_cop) on public.market_listings to authenticated;
grant update (status, image_path) on public.market_listings to authenticated;
grant select, insert, delete on public.market_favorites to authenticated;
grant select, insert on public.market_reports to authenticated;
grant update (resolved_at, resolved_by) on public.market_reports to authenticated;

create policy "Published listings are public" on public.market_listings
  for select to anon, authenticated using (
    status = 'published' and exists (
      select 1 from public.profiles p
      where p.id = seller_id and p.profile_visibility = 'public'
    )
  );
create policy "Owners can read own listings" on public.market_listings
  for select to authenticated using (seller_id = (select auth.uid()));
create policy "Admins can moderate listings" on public.market_listings
  for select to authenticated using ((select public.is_admin()));
create policy "Public profiles can submit pending listings" on public.market_listings
  for insert to authenticated with check (
    seller_id = (select auth.uid()) and status = 'pending'
    and reviewed_at is null and reviewed_by is null
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.profile_visibility = 'public'
    )
  );
create policy "Owners can add image while pending" on public.market_listings
  for update to authenticated
  using (seller_id = (select auth.uid()) and status = 'pending')
  with check (seller_id = (select auth.uid()) and status in ('pending', 'removed'));
create policy "Owners can close published listings" on public.market_listings
  for update to authenticated
  using (seller_id = (select auth.uid()) and status = 'published')
  with check (seller_id = (select auth.uid()) and status in ('sold', 'removed'));
create policy "Admins can update listings" on public.market_listings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Users read own market favorites" on public.market_favorites
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users save published listings" on public.market_favorites
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.market_listings l
      where l.id = listing_id and l.status = 'published'
    )
  );
create policy "Users remove own market favorites" on public.market_favorites
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Reporter or admin reads report" on public.market_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));
create policy "Admins resolve market reports" on public.market_reports
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()) and resolved_by = (select auth.uid()));
create policy "Users report published listings" on public.market_reports
  for insert to authenticated with check (
    reporter_id = (select auth.uid()) and exists (
      select 1 from public.market_listings l
      where l.id = listing_id and l.status = 'published'
        and l.seller_id <> (select auth.uid())
    )
  );

-- Limit submissions within a transaction to avoid a concurrent bypass.
create schema if not exists private;
create function private.market_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.seller_id is distinct from (select auth.uid()) then
    raise exception 'Vendedor inválido' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.seller_id::text));
  if (select count(*) from public.market_listings l
      where l.seller_id = new.seller_id and l.created_at >= now() - interval '24 hours') >= 5 then
    raise exception 'Limite de publicaciones alcanzado' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.market_before_insert() from public, anon, authenticated;
create trigger market_listing_rate_limit before insert on public.market_listings
  for each row execute function private.market_before_insert();

create function private.market_before_update() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.image_path is not null and new.image_path is distinct from old.image_path
      and not (select public.is_admin()) then
    raise exception 'La fotografía ya fue asignada' using errcode = '42501';
  end if;
  new.updated_at := now();
  if new.status is distinct from old.status and new.status in ('published','rejected') then
    new.reviewed_at := now();
    new.reviewed_by := (select auth.uid());
  end if;
  return new;
end;
$$;
revoke all on function private.market_before_update() from public, anon, authenticated;
create trigger market_listing_review before update on public.market_listings
  for each row execute function private.market_before_update();

-- Images stay private until a listing is approved. Only JPEG and WebP are accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('market-photos', 'market-photos', false, 3145728, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "Seller uploads pending market photo" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'market-photos'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and exists (
      select 1 from public.market_listings l
      where l.id::text = split_part(name, '/', 2)
        and l.seller_id = (select auth.uid()) and l.status = 'pending'
        and l.image_path = name
    )
  );
create policy "Published market photo is readable" on storage.objects
  for select to anon, authenticated using (
    bucket_id = 'market-photos'
    and exists (
      select 1 from public.market_listings l
      where l.image_path = name and l.status = 'published'
        and exists (select 1 from public.profiles p where p.id = l.seller_id and p.profile_visibility = 'public')
    )
  );
create policy "Seller or admin reads pending market photo" on storage.objects
  for select to authenticated using (
    bucket_id = 'market-photos' and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or (select public.is_admin())
    )
  );
create policy "Seller can remove pending market photo" on storage.objects
  for delete to authenticated using (
    bucket_id = 'market-photos' and
    exists (
      select 1 from public.market_listings l
      where l.id::text = split_part(name, '/', 2) and l.seller_id = (select auth.uid())
        and l.status = 'pending'
    )
  );
