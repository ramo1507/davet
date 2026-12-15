# Supabase e-posta şablonları (Türkçe)

Supabase > Authentication > Email Templates. İki şablona da aynı metni yapıştır:
**Magic Link** (kayıtlı üyeler) ve **Confirm signup** (ilk kez üye olanlar).

**Subject (Konu):** linkdavet.com giriş kodunuz

**Message body:**

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#2B1B14;line-height:1.6">
  <p style="font-size:16px;margin:0 0 4px">Sayın {{ if .Data.full_name }}{{ .Data.full_name }}{{ else }}Üyemiz{{ end }},</p>
  <p style="font-size:16px;margin:0 0 20px"><b>linkdavet.com</b>'a hoş geldiniz.</p>
  <p style="margin:0 0 6px">Giriş kodunuz:</p>
  <p style="font-size:30px;letter-spacing:6px;font-weight:700;margin:0 0 24px">{{ .Token }}</p>
  <p style="margin:0 0 24px"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#C93E16;color:#ffffff;text-decoration:none;font-weight:700">Giriş yapmak için tıklayınız</a></p>
  <p style="font-size:12px;color:#6B5B52;margin:0">Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın.</p>
</div>
```
