-- Supabase > SQL Editor içinde bir kez çalıştırın (tekrar çalıştırmak güvenlidir).

-- 1) Tablolar
create table if not exists public.invitations (
  id text primary key,
  config jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.invitations add column if not exists owner uuid references auth.users(id) on delete set null;

create table if not exists public.codes (
  code text primary key,
  invite_id text,
  used_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  id bigint generated always as identity primary key,
  invite_id text not null references public.invitations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  status text not null check (status in ('Katılıyorum', 'Katılamıyorum')),
  guests int not null check (guests between 0 and 20),
  wish text check (char_length(wish) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists rsvps_invite_idx on public.rsvps (invite_id);

alter table public.invitations enable row level security;
alter table public.codes enable row level security;
alter table public.rsvps enable row level security;

-- 2) Erişim kuralları
-- Davetiyeleri yalnızca sahibi doğrudan okuyabilir (misafirler get_invite fonksiyonunu kullanır, liste çıkaramaz).
drop policy if exists "davetiye okuma" on public.invitations;
drop policy if exists "davetiye sahibi okur" on public.invitations;
create policy "davetiye sahibi okur" on public.invitations for select to authenticated using (owner = auth.uid());

-- Misafir yanıtı eklenebilir; okumayı ve silmeyi yalnızca davetiye sahibi yapar.
drop policy if exists "yanit ekleme" on public.rsvps;
create policy "yanit ekleme" on public.rsvps for insert to anon, authenticated with check (true);
drop policy if exists "yanit sahibi okur" on public.rsvps;
create policy "yanit sahibi okur" on public.rsvps for select to authenticated
  using (exists (select 1 from public.invitations i where i.id = invite_id and i.owner = auth.uid()));
drop policy if exists "yanit sahibi siler" on public.rsvps;
create policy "yanit sahibi siler" on public.rsvps for delete to authenticated
  using (exists (select 1 from public.invitations i where i.id = invite_id and i.owner = auth.uid()));
-- codes tablosuna hiçbir politika yok: kodlar dışarıdan okunamaz.

-- 3) Fonksiyonlar
create or replace function public.reserve_invite(p_code text, p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_id !~ '^[a-z0-9]{8,32}$' then raise exception 'invalid_id'; end if;
  update public.codes set invite_id = p_id
   where code = p_code and used_at is null and (invite_id is null or invite_id = p_id);
  if not found then raise exception 'invalid_code'; end if;
end $$;

create or replace function public.publish_invite(p_code text, p_id text, p_config jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if pg_column_size(p_config) > 20000 then raise exception 'too_large'; end if;
  update public.codes set used_at = now()
   where code = p_code and used_at is null and invite_id = p_id;
  if not found then raise exception 'invalid_code'; end if;
  insert into public.invitations (id, config, owner) values (p_id, p_config, auth.uid());
  return p_id;
end $$;

create or replace function public.update_invite(p_id text, p_config jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if pg_column_size(p_config) > 20000 then raise exception 'too_large'; end if;
  update public.invitations set config = p_config where id = p_id and owner = auth.uid();
  if not found then raise exception 'not_owner'; end if;
end $$;

-- Misafirin davetiyeyi görmesi için (yalnızca bilinen numarayla tek davetiye döner)
create or replace function public.get_invite(p_id text)
returns jsonb language sql security definer set search_path = public stable as $$
  select config from public.invitations where id = p_id;
$$;

-- Anı defteri: yalnızca ad, mesaj ve tarih (katılım durumu ve kişi sayısı gizli)
create or replace function public.public_wishes(p_id text)
returns table (name text, wish text, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select r.name, r.wish, r.created_at from public.rsvps r
   where r.invite_id = p_id and coalesce(r.wish, '') <> ''
   order by r.created_at desc limit 200;
$$;

create or replace function public.is_reserved(folder text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.codes where invite_id = folder and used_at is null);
$$;
create or replace function public.is_owned(folder text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.invitations where id = folder and owner = auth.uid());
$$;

revoke all on function public.reserve_invite(text, text) from public, anon;
revoke all on function public.publish_invite(text, text, jsonb) from public, anon;
revoke all on function public.update_invite(text, jsonb) from public, anon;
revoke all on function public.is_reserved(text) from public, anon;
revoke all on function public.is_owned(text) from public, anon;
grant execute on function public.reserve_invite(text, text) to authenticated;
grant execute on function public.publish_invite(text, text, jsonb) to authenticated;
grant execute on function public.update_invite(text, jsonb) to authenticated;
grant execute on function public.is_reserved(text) to authenticated;
grant execute on function public.is_owned(text) to authenticated;
grant execute on function public.get_invite(text) to anon, authenticated;
grant execute on function public.public_wishes(text) to anon, authenticated;

-- 4) Fotoğraf ve müzik deposu (herkese açık okuma; yazma yalnızca giriş yapmış ve yetkili kişiye)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invites', 'invites', true, 8388608,
        array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "davetiye dosya yukleme" on storage.objects;
drop policy if exists "davetiye dosya ekleme" on storage.objects;
create policy "davetiye dosya ekleme" on storage.objects for insert to authenticated
  with check (bucket_id = 'invites'
              and (public.is_reserved((storage.foldername(name))[1]) or public.is_owned((storage.foldername(name))[1])));
drop policy if exists "davetiye dosya guncelleme" on storage.objects;
create policy "davetiye dosya guncelleme" on storage.objects for update to authenticated
  using (bucket_id = 'invites' and public.is_owned((storage.foldername(name))[1]))
  with check (bucket_id = 'invites' and public.is_owned((storage.foldername(name))[1]));

-- ÖRNEK: satış sonrası müşteriye vereceğiniz kodu şöyle ekleyin:
-- insert into public.codes (code, note) values ('PIRILTI-4821', 'Ayşe Hanım - düğün');
