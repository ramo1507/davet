-- Linkdavet: Kişiye Özel VIP Dijital Davetiye (1.299 TL) için ayrı yayın hakkı
-- Supabase > SQL Editor'da bir kez çalıştırın. Tekrar çalıştırmak zararsızdır.
-- Normal (699 TL) hak VIP şablonunda, VIP hak da normal şablonlarda geçmez.

create table if not exists public.vip_haklar (
  user_id uuid primary key,
  kalan int not null default 0 check (kalan >= 0),
  toplam int not null default 0
);
alter table public.vip_haklar enable row level security;

alter table public.odeme_talepleri add column if not exists tur text not null default 'standart';

-- Müşteri: kendi durumu
create or replace function public.hak_durumu() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  return jsonb_build_object(
    'kodsuz', coalesce((select deger from public.ayarlar where anahtar = 'kodsuz'), 'hayir'),
    'kalan', coalesce((select kalan from public.haklar where user_id = auth.uid()), 0),
    'vip_kalan', coalesce((select kalan from public.vip_haklar where user_id = auth.uid()), 0),
    'bekleyen', exists (select 1 from public.odeme_talepleri where user_id = auth.uid() and durum = 'beklemede' and tur = 'standart'),
    'bekleyen_vip', exists (select 1 from public.odeme_talepleri where user_id = auth.uid() and durum = 'beklemede' and tur = 'vip'));
end $$;

-- Müşteri: "Ödeme yaptım" (eski parametresiz sürüm kaldırılır)
drop function if exists public.odeme_bildir();
create or replace function public.odeme_bildir(p_tur text default 'standart') returns void
language plpgsql security definer set search_path = public as $$
declare v_email text; v_ad text; v_tur text := case when p_tur = 'vip' then 'vip' else 'standart' end;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if exists (select 1 from public.odeme_talepleri where user_id = auth.uid() and durum = 'beklemede' and tur = v_tur) then return; end if;
  select email, coalesce(raw_user_meta_data ->> 'full_name', '') into v_email, v_ad from auth.users where id = auth.uid();
  insert into public.odeme_talepleri (user_id, email, ad, tur) values (auth.uid(), v_email, v_ad, v_tur);
end $$;

-- Yayın: kodsuz, hak, VIP hak veya kod ile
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
  if p_code = 'VHAK' then
    if coalesce((select kalan from public.vip_haklar where user_id = auth.uid()), 0) < 1 then raise exception 'no_credit'; end if;
    insert into public.codes (code, invite_id, note) values ('VHAK-' || p_id, p_id, 'vip hak') on conflict (code) do nothing;
    return;
  end if;
  update public.codes set invite_id = p_id
   where code = p_code and used_at is null and (invite_id is null or invite_id = p_id);
  if not found then raise exception 'invalid_code'; end if;
end $$;

create or replace function public.publish_invite(p_code text, p_id text, p_config jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text := case when p_code = 'ACIK' then 'ACIK-' || p_id when p_code = 'HAK' then 'HAK-' || p_id when p_code = 'VHAK' then 'VHAK-' || p_id else p_code end;
  v_vip boolean := coalesce(p_config ->> 'template', '') = 'vip-davetiye';
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if pg_column_size(p_config) > 20000 then raise exception 'too_large'; end if;
  if v_vip and p_code in ('ACIK', 'HAK') then raise exception 'vip_required'; end if;
  if (not v_vip) and p_code = 'VHAK' then raise exception 'wrong_type'; end if;
  if p_code = 'HAK' then
    update public.haklar set kalan = kalan - 1 where user_id = auth.uid() and kalan > 0;
    if not found then raise exception 'no_credit'; end if;
  end if;
  if p_code = 'VHAK' then
    update public.vip_haklar set kalan = kalan - 1 where user_id = auth.uid() and kalan > 0;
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
        select id, user_id, email, ad, durum, tur, created_at, islem_at from public.odeme_talepleri order by created_at desc limit 300) t), '[]'::jsonb),
    'uyeler', coalesce((select jsonb_agg(u order by u.created_at desc) from (
        select a.id, a.email, coalesce(a.raw_user_meta_data ->> 'full_name', '') as ad, a.created_at, a.last_sign_in_at,
               coalesce(h.kalan, 0) as kalan, coalesce(h.toplam, 0) as toplam,
               coalesce(v.kalan, 0) as vip_kalan,
               (select count(*) from public.invitations i where i.owner = a.id) as davetiye
          from auth.users a left join public.haklar h on h.user_id = a.id left join public.vip_haklar v on v.user_id = a.id order by a.created_at desc limit 1000) u), '[]'::jsonb),
    'davetiyeler', coalesce((select jsonb_agg(d order by d.created_at desc) from (
        select id, owner, config ->> 'title' as baslik, config ->> 'template' as sayfa, created_at from public.invitations order by created_at desc limit 1000) d), '[]'::jsonb));
end $$;

create or replace function public.admin_onayla(p_talep bigint, p_adet int default 1) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_tur text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.odeme_talepleri set durum = 'onaylandi', islem_at = now() where id = p_talep and durum = 'beklemede' returning user_id, tur into v_user, v_tur;
  if v_user is null then raise exception 'not_found'; end if;
  if v_tur = 'vip' then
    insert into public.vip_haklar (user_id, kalan, toplam) values (v_user, greatest(p_adet, 1), greatest(p_adet, 1))
      on conflict (user_id) do update set kalan = public.vip_haklar.kalan + greatest(p_adet, 1), toplam = public.vip_haklar.toplam + greatest(p_adet, 1);
  else
    insert into public.haklar (user_id, kalan, toplam) values (v_user, greatest(p_adet, 1), greatest(p_adet, 1))
      on conflict (user_id) do update set kalan = public.haklar.kalan + greatest(p_adet, 1), toplam = public.haklar.toplam + greatest(p_adet, 1);
  end if;
end $$;

create or replace function public.admin_vip_hak_ver(p_user uuid, p_adet int default 1) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  insert into public.vip_haklar (user_id, kalan, toplam) values (p_user, greatest(p_adet, 0), greatest(p_adet, 0))
    on conflict (user_id) do update set kalan = greatest(public.vip_haklar.kalan + p_adet, 0), toplam = public.vip_haklar.toplam + greatest(p_adet, 0);
end $$;

-- Üyeliğimi sil: VIP kayıtları da silinsin
create or replace function public.hesabimi_sil() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'giris gerekli'; end if;
  delete from public.codes where invite_id in (select id from public.invitations where owner = uid);
  delete from public.invitations where owner = uid;
  delete from public.odeme_talepleri where user_id = uid;
  delete from public.haklar where user_id = uid;
  delete from public.vip_haklar where user_id = uid;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.hak_durumu() from public, anon;
revoke all on function public.odeme_bildir(text) from public, anon;
revoke all on function public.reserve_invite(text, text) from public, anon;
revoke all on function public.publish_invite(text, text, jsonb) from public, anon;
revoke all on function public.admin_liste() from public, anon;
revoke all on function public.admin_onayla(bigint, int) from public, anon;
revoke all on function public.admin_vip_hak_ver(uuid, int) from public, anon;
revoke all on function public.hesabimi_sil() from public, anon;
grant execute on function public.hak_durumu() to authenticated;
grant execute on function public.odeme_bildir(text) to authenticated;
grant execute on function public.reserve_invite(text, text) to authenticated;
grant execute on function public.publish_invite(text, text, jsonb) to authenticated;
grant execute on function public.admin_liste() to authenticated;
grant execute on function public.admin_onayla(bigint, int) to authenticated;
grant execute on function public.admin_vip_hak_ver(uuid, int) to authenticated;
grant execute on function public.hesabimi_sil() to authenticated;
