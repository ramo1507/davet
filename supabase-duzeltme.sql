-- Linkdavet DÜZELTME BLOĞU — tekrar çalıştırılabilir (güvenli). Ödeme ayarlarını (kodsuz) DEĞİŞTİRMEZ.
-- 1) Tablo yetkileri (yeni Supabase projelerinde RLS politikası olsa da GRANT yoksa "permission denied" verir)
grant usage on schema public to anon, authenticated;
grant select on public.invitations to authenticated;
grant select, delete on public.rsvps to authenticated;
grant insert on public.rsvps to anon, authenticated;

-- 2) Katılım tablosu kısıtları gevşetilir (Kuşbakışı/diğer şablonlar farklı metin/sayı gönderebiliyor)
alter table public.rsvps drop constraint if exists rsvps_status_check;
alter table public.rsvps add constraint rsvps_status_check check (char_length(status) between 1 and 60);
alter table public.rsvps drop constraint if exists rsvps_guests_check;
alter table public.rsvps add constraint rsvps_guests_check check (guests between 0 and 100);

-- 3) RLS politikaları (yeniden kurulur)
alter table public.invitations enable row level security;
alter table public.rsvps enable row level security;
drop policy if exists "davetiye sahibi okur" on public.invitations;
create policy "davetiye sahibi okur" on public.invitations for select to authenticated using (owner = auth.uid());
drop policy if exists "yanit ekleme" on public.rsvps;
create policy "yanit ekleme" on public.rsvps for insert to anon, authenticated with check (true);
drop policy if exists "yanit sahibi okur" on public.rsvps;
create policy "yanit sahibi okur" on public.rsvps for select to authenticated
  using (exists (select 1 from public.invitations i where i.id = rsvps.invite_id and i.owner = auth.uid()));
drop policy if exists "yanit sahibi siler" on public.rsvps;
create policy "yanit sahibi siler" on public.rsvps for delete to authenticated
  using (exists (select 1 from public.invitations i where i.id = rsvps.invite_id and i.owner = auth.uid()));

-- 4) FOTOĞRAF DEPOSU: bucket + yardımcı fonksiyonlar + 4 politika (hepsi baştan kurulur)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invites', 'invites', true, 41943040,
        array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = 41943040,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','video/mp4','video/webm','video/quicktime'];

create or replace function public.is_reserved(folder text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.codes where invite_id = folder and used_at is null);
$$;
create or replace function public.is_owned(folder text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.invitations where id = folder and owner = auth.uid());
$$;
revoke all on function public.is_reserved(text) from public, anon;
revoke all on function public.is_owned(text) from public, anon;
grant execute on function public.is_reserved(text) to authenticated;
grant execute on function public.is_owned(text) to authenticated;

drop policy if exists "davetiye dosya yukleme" on storage.objects;
drop policy if exists "davetiye dosya ekleme" on storage.objects;
create policy "davetiye dosya ekleme" on storage.objects for insert to authenticated
  with check (bucket_id = 'invites'
              and (public.is_reserved((storage.foldername(name))[1]) or public.is_owned((storage.foldername(name))[1])));
drop policy if exists "davetiye dosya guncelleme" on storage.objects;
create policy "davetiye dosya guncelleme" on storage.objects for update to authenticated
  using (bucket_id = 'invites' and (public.is_reserved((storage.foldername(name))[1]) or public.is_owned((storage.foldername(name))[1])))
  with check (bucket_id = 'invites' and (public.is_reserved((storage.foldername(name))[1]) or public.is_owned((storage.foldername(name))[1])));
drop policy if exists "davetiye dosya silme" on storage.objects;
create policy "davetiye dosya silme" on storage.objects for delete to authenticated
  using (bucket_id = 'invites' and public.is_owned((storage.foldername(name))[1]));
drop policy if exists "davetiye dosya okuma" on storage.objects;
create policy "davetiye dosya okuma" on storage.objects for select to anon, authenticated
  using (bucket_id = 'invites');

-- 5) Üyeliğimi sil
create or replace function public.hesabimi_sil() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'giris gerekli'; end if;
  delete from public.codes where invite_id in (select id from public.invitations where owner = uid);
  delete from public.invitations where owner = uid;   -- katılım yanıtları (rsvps) zincirleme silinir
  delete from public.odeme_talepleri where user_id = uid;
  delete from public.haklar where user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.hesabimi_sil() from public, anon;
grant execute on function public.hesabimi_sil() to authenticated;
