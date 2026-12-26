-- İstanbul Rotam: Google OAuth, Cihaz İzi Banı ve Geri Alınabilir Hesap Banı (Soft Ban)
-- Bu SQL'i Supabase Dashboard > SQL Editor içinde çalıştırın.

-- 1) profiles tablosuna soft-ban ve e-posta sütunları
alter table public.profiles
  add column if not exists email text,
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_at timestamptz,
  add column if not exists banned_reason text,
  add column if not exists banned_by uuid references auth.users(id) on delete set null;

create index if not exists idx_profiles_is_banned on public.profiles (is_banned);

-- 2) Kullanıcı cihazları tablosu
create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_hash text not null,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_hash)
);

create index if not exists idx_user_devices_user_id on public.user_devices (user_id);
create index if not exists idx_user_devices_device_hash on public.user_devices (device_hash);

-- 3) Banlı cihazlar tablosu
create table if not exists public.banned_devices (
  device_hash text primary key,
  user_id uuid references auth.users(id) on delete set null,
  reason text,
  banned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_banned_devices_user_id on public.banned_devices (user_id);

-- 4) RLS ve service_role izinleri
alter table public.user_devices enable row level security;
alter table public.banned_devices enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.posts to service_role;
grant select, insert, update, delete on table public.user_devices to service_role;
grant select, insert, update, delete on table public.banned_devices to service_role;

-- Yalnızca admin veya service_role erişimi (anon/auth doğrudan okuyamasın)
drop policy if exists "Service role manages user_devices" on public.user_devices;
create policy "Service role manages user_devices"
  on public.user_devices
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Service role manages banned_devices" on public.banned_devices;
create policy "Service role manages banned_devices"
  on public.banned_devices
  for all
  to service_role
  using (true)
  with check (true);

-- 5) Kullanıcılar kendi is_banned / role alanlarını değiştiremesin
drop policy if exists "Users cannot escalate role" on public.profiles;
create policy "Users cannot escalate role"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and (
      role = (select p.role from public.profiles p where p.id = auth.uid())
      or public.is_admin()
    )
    and (
      is_banned = (select p.is_banned from public.profiles p where p.id = auth.uid())
      or public.is_admin()
    )
  );
