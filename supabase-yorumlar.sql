-- MÜŞTERİ YORUMLARI: üye yorum yazar, yönetici onaylar, onaylananlar ana sayfada akar.
-- Supabase > SQL Editor'da bir kez çalıştırın. Tekrar çalıştırmak zararsızdır.

create table if not exists public.yorumlar (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  ad text not null,
  puan int not null check (puan between 1 and 5),
  metin text not null,
  durum text not null default 'beklemede' check (durum in ('beklemede','onaylandi','gizli')),
  created_at timestamptz not null default now()
);
create unique index if not exists yorumlar_user_uidx on public.yorumlar (user_id);
alter table public.yorumlar enable row level security;

-- Üye: kendi yorumunu gönderir (en az bir yayınlanmış davetiyesi olmalı; tek yorum, tekrar yazarsa güncellenir ve yeniden onaya düşer)
create or replace function public.yorum_gonder(p_ad text, p_puan int, p_metin text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ad text; v_metin text;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if not exists (select 1 from public.invitations where owner = auth.uid()) then raise exception 'no_invite'; end if;
  v_ad := left(trim(coalesce(p_ad, '')), 40);
  v_metin := left(trim(coalesce(p_metin, '')), 400);
  if length(v_ad) < 2 then raise exception 'bad_name'; end if;
  if length(v_metin) < 10 then raise exception 'bad_text'; end if;
  if p_puan is null or p_puan < 1 or p_puan > 5 then raise exception 'bad_rating'; end if;
  insert into public.yorumlar (user_id, ad, puan, metin) values (auth.uid(), v_ad, p_puan, v_metin)
  on conflict (user_id) do update set ad = excluded.ad, puan = excluded.puan, metin = excluded.metin, durum = 'beklemede', created_at = now();
end $$;

-- Üye: kendi yorumunu görür
create or replace function public.yorumum() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  return (select to_jsonb(y) from (select ad, puan, metin, durum from public.yorumlar where user_id = auth.uid()) y);
end $$;

-- Herkes: onaylı yorumlar
create or replace function public.yorumlar_listele() returns jsonb
language sql security definer stable set search_path = public as $$
  select coalesce(jsonb_agg(y order by y.created_at desc), '[]'::jsonb)
  from (select ad, puan, metin, created_at from public.yorumlar where durum = 'onaylandi' order by created_at desc limit 40) y;
$$;

-- Yönetici
create or replace function public.admin_yorumlar() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return coalesce((select jsonb_agg(y order by y.created_at desc) from (
    select id, ad, puan, metin, durum, created_at from public.yorumlar order by created_at desc limit 200) y), '[]'::jsonb);
end $$;

create or replace function public.admin_yorum_durum(p_id bigint, p_durum text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_durum not in ('beklemede','onaylandi','gizli') then raise exception 'bad_status'; end if;
  update public.yorumlar set durum = p_durum where id = p_id;
end $$;

create or replace function public.admin_yorum_sil(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.yorumlar where id = p_id;
end $$;

revoke all on function public.yorum_gonder(text, int, text) from public, anon;
revoke all on function public.yorumum() from public, anon;
revoke all on function public.yorumlar_listele() from public;
revoke all on function public.admin_yorumlar() from public, anon;
revoke all on function public.admin_yorum_durum(bigint, text) from public, anon;
revoke all on function public.admin_yorum_sil(bigint) from public, anon;
grant execute on function public.yorum_gonder(text, int, text) to authenticated;
grant execute on function public.yorumum() to authenticated;
grant execute on function public.yorumlar_listele() to anon, authenticated;
grant execute on function public.admin_yorumlar() to authenticated;
grant execute on function public.admin_yorum_durum(bigint, text) to authenticated;
grant execute on function public.admin_yorum_sil(bigint) to authenticated;
