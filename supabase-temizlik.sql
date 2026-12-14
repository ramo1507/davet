-- Linkdavet: yayınlanan davetiyeler 6 ay sonra otomatik silinir (her gece 03:00 TR)
-- Tekrar çalıştırılabilir. Önce Supabase > Database > Extensions bölümünden "pg_cron" etkin olmalı
-- (aşağıdaki satır da etkinleştirmeyi dener).
create extension if not exists pg_cron;

create or replace function public.eski_davetleri_temizle() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record;
begin
  for r in select id from public.invitations where created_at < now() - interval '6 months' loop
    begin
      delete from storage.objects where bucket_id = 'invites' and (storage.foldername(name))[1] = r.id;
    exception when others then
      null; -- Supabase doğrudan dosya silmeyi engelliyorsa kayıtlar yine de silinir
    end;
    delete from public.codes where invite_id = r.id;
    delete from public.invitations where id = r.id;   -- katılım yanıtları zincirleme silinir
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.eski_davetleri_temizle() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('linkdavet-temizlik');
exception when others then null; end $$;
select cron.schedule('linkdavet-temizlik', '0 0 * * *', $$select public.eski_davetleri_temizle()$$);  -- 00:00 UTC = 03:00 TR
