-- ÖDEME (IBAN) + YÖNETİCİ SİSTEMİ
-- Supabase > SQL Editor'da bir kez çalıştırın. Tekrar çalıştırmak zararsızdır.
-- 1) Aşağıdaki YONETICI_EPOSTASI yerine kendi e-posta adresinizi yazın (siteye bu adresle üye olmuş olmalısınız).
-- 2) Müşteriden ödeme istemek için en alttaki 'kodsuz' ayarını 'hayir' yapın.

create table if not exists public.ayarlar (anahtar text primary key, deger text);
alter table public.ayarlar enable row level security;

create table if not exists public.yoneticiler (email text primary key);
alter table public.yoneticiler enable row level security;
insert into public.yoneticiler (email) values ('YONETICI_EPOSTASI') on conflict do nothing;

create table if not exists public.haklar (
  user_id uuid primary key,
  kalan int not null default 0 check (kalan >= 0),
  toplam int not null default 0
);
alter table public.haklar enable row level security;

create table if not exists public.odeme_talepleri (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  email text,
  ad text,
  durum text not null default 'beklemede' check (durum in ('beklemede','onaylandi','reddedildi')),
  created_at timestamptz not null default now(),
  islem_at timestamptz
);
alter table public.odeme_talepleri enable row level security;

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.yoneticiler where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Müşteri: kendi durumu
create or replace function public.hak_durumu() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  return jsonb_build_object(
    'kodsuz', coalesce((select deger from public.ayarlar where anahtar = 'kodsuz'), 'hayir'),
    'kalan', coalesce((select kalan from public.haklar where user_id = auth.uid()), 0),
    'bekleyen', exists (select 1 from public.odeme_talepleri where user_id = auth.uid() and durum = 'beklemede'));
end $$;

-- Müşteri: "Ödeme yaptım"
create or replace function public.odeme_bildir() returns void
language plpgsql security definer set search_path = public as $$
declare v_email text; v_ad text;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if exists (select 1 from public.odeme_talepleri where user_id = auth.uid() and durum = 'beklemede') then return; end if;
  select email, coalesce(raw_user_meta_data ->> 'full_name', '') into v_email, v_ad from auth.users where id = auth.uid();
  insert into public.odeme_talepleri (user_id, email, ad) values (auth.uid(), v_email, v_ad);
end $$;

-- Yayın: kodsuz, hak veya kod ile
create or replace function public.reserve_invite(p_code text, p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_id !~ '^[a-z0-9]{8,32}$' then raise exception 'invalid_id'; end if;
  if p_code = 'ACIK' then
    if coalesce((select deger from public.ayarlar where anahtar = 'kodsuz'), 'hayir') <> 'evet' then raise exception 'invalid_code'; end if;
    if (select count(*) from public.invitations where owner = auth.uid()) >= 3 then raise exception 'limit'; end if;
    insert into public.codes (code, invite_id, note) values ('ACIK-' || p_id, p_id, 'kodsuz') on conflict (code) do nothing;
    return;
  end if;
  if p_code = 'HAK' then
    if coalesce((select kalan from public.haklar where user_id = auth.uid()), 0) < 1 then raise exception 'no_credit'; end if;
    insert into public.codes (code, invite_id, note) values ('HAK-' || p_id, p_id, 'hak') on conflict (code) do nothing;
    return;
  end if;
  update public.codes set invite_id = p_id
   where code = p_code and used_at is null and (invite_id is null or invite_id = p_id);
  if not found then raise exception 'invalid_code'; end if;
end $$;

create or replace function public.publish_invite(p_code text, p_id text, p_config jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text := case when p_code = 'ACIK' then 'ACIK-' || p_id when p_code = 'HAK' then 'HAK-' || p_id else p_code end;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if pg_column_size(p_config) > 20000 then raise exception 'too_large'; end if;
  if p_code = 'HAK' then
    update public.haklar set kalan = kalan - 1 where user_id = auth.uid() and kalan > 0;
    if not found then raise exception 'no_credit'; end if;
  end if;
  update public.codes set used_at = now() where code = v_code and used_at is null and invite_id = p_id;
  if not found then raise exception 'invalid_code'; end if;
  insert into public.invitations (id, config, owner) values (p_id, p_config, auth.uid());
  return p_id;
end $$;

-- Yönetici
create or replace function public.admin_liste() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'talepler', coalesce((select jsonb_agg(t order by t.created_at desc) from (
        select id, user_id, email, ad, durum, created_at, islem_at from public.odeme_talepleri order by created_at desc limit 300) t), '[]'::jsonb),
    'uyeler', coalesce((select jsonb_agg(u order by u.created_at desc) from (
        select a.id, a.email, coalesce(a.raw_user_meta_data ->> 'full_name', '') as ad, a.created_at, a.last_sign_in_at,
               coalesce(h.kalan, 0) as kalan, coalesce(h.toplam, 0) as toplam,
               (select count(*) from public.invitations i where i.owner = a.id) as davetiye
          from auth.users a left join public.haklar h on h.user_id = a.id order by a.created_at desc limit 1000) u), '[]'::jsonb),
    'davetiyeler', coalesce((select jsonb_agg(d order by d.created_at desc) from (
        select id, owner, config ->> 'title' as baslik, config ->> 'template' as sayfa, created_at from public.invitations order by created_at desc limit 1000) d), '[]'::jsonb));
end $$;

create or replace function public.admin_onayla(p_talep bigint, p_adet int default 1) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.odeme_talepleri set durum = 'onaylandi', islem_at = now() where id = p_talep and durum = 'beklemede' returning user_id into v_user;
  if v_user is null then raise exception 'not_found'; end if;
  insert into public.haklar (user_id, kalan, toplam) values (v_user, greatest(p_adet, 1), greatest(p_adet, 1))
    on conflict (user_id) do update set kalan = public.haklar.kalan + greatest(p_adet, 1), toplam = public.haklar.toplam + greatest(p_adet, 1);
end $$;

create or replace function public.admin_reddet(p_talep bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.odeme_talepleri set durum = 'reddedildi', islem_at = now() where id = p_talep and durum = 'beklemede';
end $$;

create or replace function public.admin_hak_ver(p_user uuid, p_adet int default 1) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  insert into public.haklar (user_id, kalan, toplam) values (p_user, greatest(p_adet, 0), greatest(p_adet, 0))
    on conflict (user_id) do update set kalan = greatest(public.haklar.kalan + p_adet, 0), toplam = public.haklar.toplam + greatest(p_adet, 0);
end $$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.hak_durumu() from public, anon;
revoke all on function public.odeme_bildir() from public, anon;
revoke all on function public.reserve_invite(text, text) from public, anon;
revoke all on function public.publish_invite(text, text, jsonb) from public, anon;
revoke all on function public.admin_liste() from public, anon;
revoke all on function public.admin_onayla(bigint, int) from public, anon;
revoke all on function public.admin_reddet(bigint) from public, anon;
revoke all on function public.admin_hak_ver(uuid, int) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.hak_durumu() to authenticated;
grant execute on function public.odeme_bildir() to authenticated;
grant execute on function public.reserve_invite(text, text) to authenticated;
grant execute on function public.publish_invite(text, text, jsonb) to authenticated;
grant execute on function public.admin_liste() to authenticated;
grant execute on function public.admin_onayla(bigint, int) to authenticated;
grant execute on function public.admin_reddet(bigint) to authenticated;
grant execute on function public.admin_hak_ver(uuid, int) to authenticated;

-- AÇ / KAPAT: 'evet' = ödemesiz yayın (hesap başına en çok 3), 'hayir' = ödeme ve onay gerekir
insert into public.ayarlar (anahtar, deger) values ('kodsuz', 'evet')
  on conflict (anahtar) do update set deger = excluded.deger;
