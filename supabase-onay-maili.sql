-- Linkdavet: ödeme onaylanınca müşteriye otomatik "Ödemeniz onaylandı" e-postası (Resend ile).
-- Güvenli: onay işlemi e-posta gönderilemese bile başarıyla tamamlanır.
--
-- ADIM 1 (bir kez): Resend API anahtarını Supabase kasasına kaydet.
--   Aşağıdaki satırdaki YAZI kısmına KENDİ Resend anahtarını (re_ ile başlar) yazıp çalıştır.
--   Anahtarı kimseyle (bana da) paylaşma; sadece buraya, Supabase SQL ekranına yaz.
--
--   select vault.create_secret('re_BURAYA_KENDI_ANAHTARIN', 'resend_api_key');
--
--   (Anahtarı daha sonra değiştirmen gerekirse: select vault.update_secret(id, 're_yeni') ... veya
--    Supabase > Project Settings > Vault ekranından düzenle.)
--
-- ADIM 2: Bu dosyanın GERİ KALANINI (aşağıdaki kısım) SQL Editor'de çalıştır.

create extension if not exists pg_net with schema extensions;

create or replace function public.odeme_onay_maili() returns trigger
language plpgsql security definer set search_path = public, extensions, vault, net
as $$
declare
  v_key text;
  v_ad text;
  v_html text;
begin
  if not (old.durum = 'beklemede' and new.durum = 'onaylandi') then return new; end if;
  if coalesce(new.email, '') = '' then return new; end if;
  begin
    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
    if v_key is null then return new; end if;
    v_ad := regexp_replace(coalesce(nullif(trim(new.ad), ''), 'Değerli Müşterimiz'), '[<>&"'']', '', 'g');
    v_html :=
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#2B1B14;line-height:1.55">'
      || '<h2 style="color:#C93E16;margin:0 0 12px">Ödemeniz onaylandı</h2>'
      || '<p>Sayın ' || v_ad || ',</p>'
      || '<p>linkdavet.com ödemeniz onaylanmıştır. Davetiye hakkınız hesabınıza tanımlandı.</p>'
      || '<p>Davetiyenizi hazırlayıp yayınlamak için aşağıdaki düğmeye tıklayın, aynı e-posta adresinizle giriş yapın.</p>'
      || '<p style="margin:22px 0"><a href="https://linkdavet.com/sablonlar.html" style="background:#C93E16;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">Davetiyemi hazırla</a></p>'
      || '<p style="font-size:13px;color:#6B5B52">Yayınladıktan sonra çıkan linki WhatsApp''tan paylaşabilirsiniz. Davetiyeniz yayın tarihinden itibaren 6 ay yayında kalır.</p>'
      || '<p style="font-size:13px;color:#6B5B52">linkdavet.com</p></div>';
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', 'Linkdavet <destek@linkdavet.com>',
        'to', jsonb_build_array(new.email),
        'subject', 'linkdavet.com ödemeniz onaylandı',
        'html', v_html)
    );
  exception when others then
    -- e-posta gönderilemese de onay işlemi bozulmasın
    null;
  end;
  return new;
end $$;

drop trigger if exists trg_odeme_onay_maili on public.odeme_talepleri;
create trigger trg_odeme_onay_maili after update on public.odeme_talepleri
  for each row execute function public.odeme_onay_maili();
