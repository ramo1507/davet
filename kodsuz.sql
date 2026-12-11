-- KODSUZ YAYIN MODU
-- Açmak için en alttaki "update" satırında 'evet', kapatmak için 'hayir' yazıp çalıştırın.
-- Kod yazılmazsa yayın serbest olur (hesap başına en çok 3 davetiye). Kodlu yayın her zaman çalışır.

create table if not exists public.ayarlar (anahtar text primary key, deger text);
alter table public.ayarlar enable row level security;

create or replace function public.reserve_invite(p_code text, p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_id !~ '^[a-z0-9]{8,32}$' then raise exception 'invalid_id'; end if;
  if p_code = 'ACIK' then
    if coalesce((select deger from public.ayarlar where anahtar = 'kodsuz'), 'hayir') <> 'evet' then
      raise exception 'invalid_code';
    end if;
    if (select count(*) from public.invitations where owner = auth.uid()) >= 3 then
      raise exception 'limit';
    end if;
    insert into public.codes (code, invite_id, note) values ('ACIK-' || p_id, p_id, 'kodsuz')
      on conflict (code) do nothing;
    return;
  end if;
  update public.codes set invite_id = p_id
   where code = p_code and used_at is null and (invite_id is null or invite_id = p_id);
  if not found then raise exception 'invalid_code'; end if;
end $$;

create or replace function public.publish_invite(p_code text, p_id text, p_config jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text := case when p_code = 'ACIK' then 'ACIK-' || p_id else p_code end;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if pg_column_size(p_config) > 20000 then raise exception 'too_large'; end if;
  update public.codes set used_at = now()
   where code = v_code and used_at is null and invite_id = p_id;
  if not found then raise exception 'invalid_code'; end if;
  insert into public.invitations (id, config, owner) values (p_id, p_config, auth.uid());
  return p_id;
end $$;

revoke all on function public.reserve_invite(text, text) from public, anon;
revoke all on function public.publish_invite(text, text, jsonb) from public, anon;
grant execute on function public.reserve_invite(text, text) to authenticated;
grant execute on function public.publish_invite(text, text, jsonb) to authenticated;

-- AÇ / KAPAT:
insert into public.ayarlar (anahtar, deger) values ('kodsuz', 'evet')
  on conflict (anahtar) do update set deger = excluded.deger;
