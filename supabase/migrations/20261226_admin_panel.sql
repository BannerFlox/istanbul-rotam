-- İstanbul Rotam: Admin Paneli Rol ve RLS Migration
-- Bu SQL'i Supabase Dashboard > SQL Editor içinde çalıştırın.

-- 1) profiles tablosuna role sütunu ekle
alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'admin'));

-- 1b) Sunucu tarafı supabaseAdmin (service_role) tablo erişim izinleri
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.posts to service_role;

-- 2) Kendi hesabınızı admin yapmak için örnek sorgular:
-- E-posta ile:
-- update public.profiles
-- set role = 'admin'
-- where id = (
--   select id from auth.users where email = 'sizin-epostaniz@ornek.com' limit 1
-- );
--
-- veya doğrudan kullanıcı UUID'si ile:
-- update public.profiles set role = 'admin' where id = 'KULLANICI_UUID';

-- 3) Admin kontrol fonksiyonu (RLS politikalarında kullanılır)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- 4) posts tablosu için admin silme RLS politikası
drop policy if exists "Admins can delete any post" on public.posts;
create policy "Admins can delete any post"
  on public.posts
  for delete
  using (public.is_admin());

-- 5) live_status_reports tablosu varsa admin silme ve okuma RLS politikaları
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'live_status_reports'
  ) then
    execute 'drop policy if exists "Admins can delete any live status report" on public.live_status_reports';
    execute 'create policy "Admins can delete any live status report" on public.live_status_reports for delete using (public.is_admin())';

    execute 'drop policy if exists "Admins can select all live status reports" on public.live_status_reports';
    execute 'create policy "Admins can select all live status reports" on public.live_status_reports for select using (public.is_admin() or true)';
  end if;
end
$$;

-- 6) Kullanıcılar kendi role sütununu admin'e yükseltemesin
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
  );
