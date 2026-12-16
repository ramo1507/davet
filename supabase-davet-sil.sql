-- Linkdavet: yönetici bir davetiyeyi yayından kaldırır (silir). Tekrar çalıştırılabilir.
-- Hak iade edilmez (hakkı zaten kullanılmış sayılır). Katılım yanıtları zincirleme silinir.
create or replace function public.admin_davet_sil(p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  begin
    delete from storage.objects where bucket_id = 'invites' and (storage.foldername(name))[1] = p_id;
  exception when others then null;
  end;
  delete from public.codes where invite_id = p_id;
  delete from public.invitations where id = p_id;
end $$;
revoke all on function public.admin_davet_sil(text) from public, anon;
grant execute on function public.admin_davet_sil(text) to authenticated;
