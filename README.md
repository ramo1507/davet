# Dijital Davetiye Platformu — Kurulum

Müşterinin kendi fotoğraf ve müziğiyle davetiye hazırlayıp **kendi linkini alabildiği**, katılım yanıtlarını **e-posta ile giriş yapıp panelden izleyebildiği** sitenin tamamıdır.
Sunucu kiralamaya gerek yok: sayfalar **GitHub Pages**'te, fotoğraf/müzik/veri/giriş **Supabase**'te (ücretsiz katman yeterli) durur.

## Dosyalar
- `davetiye.html` — davetiye + editör (aynı sayfa). `?d=KOD` ile açılırsa misafir görünümü, `?edit=KOD` ile açılırsa düzenleme.
- `panel.html` — "Davetiyelerim": e-posta ile giriş, davetiyeler, linkler, katılım yanıtları, CSV indirme.
- `auth.js` — şifresiz e-posta girişi. `config.js` — Supabase bilgileriniz. `supabase.sql` — veritabanı kurulumu.

## Müşteri akışı
1. Siz ödemeyi alınca müşteriye bir **yayın kodu** verirsiniz (ör. `PIRILTI-4821`).
2. Müşteri `davetiye.html`'i açar, **Özelleştir**'de fotoğraf yükler, hazır telifsiz melodilerden seçer (ya da kendi şarkısını yükler), bilgileri yazar.
3. **E-postasını yazıp giriş linki ister**, mailine gelen linke tıklar (şifre yok), yayın kodunu girip **Davetiyemi Yayınla**'ya basar. Kendine özel link üretilir.
4. Müşteri linki WhatsApp'tan yollar. Misafirler yanıt formunu doldurur; yanıt panele düşer, mesajlar anı defterinde görünür.
5. Müşteri istediği zaman `panel.html`'e girip yanıtları, toplam kişi sayısını görür, Excel için CSV indirir, davetiyesini **düzenler** (yeni kod gerekmez).

Kod her davetiyede **bir kez** geçerlidir. Giriş yapmadan ve geçerli kod olmadan kimse yayın yapamaz. Misafirler birbirinin yanıtını (katılım durumu, kişi sayısı) göremez; yalnızca ad + anı defteri mesajı herkese görünür. Davetiye sahibi kendi yanıtlarının hepsini görür.

## Kurulum (yaklaşık 30 dakika)
1. https://supabase.com adresinde ücretsiz hesap açın, **New project** ile proje oluşturun.
2. **SQL Editor** → `supabase.sql` dosyasının tamamını yapıştırıp **Run** edin. (Daha önce eski sürümü çalıştırdıysanız yine çalıştırın; güvenle üstüne yazar.)
3. **Project Settings → API**'den `Project URL` ve `anon public` anahtarını `config.js`'ye yazın. (`service_role` anahtarını yazmayın.)
4. **Authentication → URL Configuration**:
   - **Site URL**: sitenizin adresi (ör. `https://ramo1507.github.io/pirilti-site/davetiye/`)
   - **Redirect URLs**: aynı adresin `panel.html` sayfası (ör. `https://ramo1507.github.io/pirilti-site/davetiye/panel.html`) ve `…/davetiye/*`
5. **Authentication → Providers → Email**: açık olsun, "Confirm email" açık kalabilir (giriş linki zaten e-posta doğrular).
6. **E-posta gönderimi (önemli):** Supabase'in kendi e-postası ücretsiz planda saatte çok az mesaj gönderir, gerçek müşteride yetmez. **Project Settings → Authentication → SMTP Settings**'ten kendi SMTP'nizi bağlayın. Ücretsiz seçenek: https://resend.com (alan adınızı doğrulayın; Host `smtp.resend.com`, Port `465`, kullanıcı `resend`, şifre = Resend API anahtarı, gönderen = ör. `davetiye@alanadiniz.com.tr`).
7. Dosyaları (`index.html` vitrin, `davetiye.html`, `panel.html`, `site.js`, `auth.js`, `config.js`) GitHub Pages deponuzdaki bir klasöre yükleyin.
8. Test: SQL Editor'de `insert into public.codes (code) values ('DENEME-1');` çalıştırın. Siteyi açın, e-postanızla giriş yapın, fotoğraf yükleyip kodu girerek yayınlayın, çıkan linki başka telefonda açın, yanıt gönderin, `panel.html`'de görün.

## Yeni müşteri kodu eklemek
Supabase → **Table Editor → codes** → satır ekle (`code` sütununa kod, `note` sütununa müşteri adı). Veya SQL ile:
`insert into public.codes (code, note) values ('PIRILTI-4822', 'Mehmet Bey - nişan');`

## Bilmeniz gerekenler
- **Müzik:** Hazır melodiler tarayıcıda üretilir, kayıt dosyası kullanmaz; telif sorunu yoktur. Müşterinin yüklediği şarkıdan müşteri sorumludur (sayfada uyarısı var). En çok 8 MB.
- **WhatsApp önizlemesi** (link atınca çıkan resim) tüm davetiyelerde aynı olur; her davetiye için ayrı önizleme ek bir sunucu parçası ister.
- **Yanıtları silme/düzenleme:** panelden silme henüz yok (veritabanı kuralı hazır, düğme eklenebilir).
- **Hesap kurtarma:** Müşteri e-postasına erişimini kaybederse davetiyeyi siz Supabase'ten başka bir hesaba bağlayabilirsiniz (`invitations.owner`).
- Tailwind şu an CDN'den yükleniyor (hızlı başlangıç için uygun). Trafik artınca derlenmiş CSS'e geçilebilir.
- Misafirlerin yanıtı için spam koruması yalnızca alan sınırlarıdır; çok kötüye kullanım görülürse captcha/oran sınırı eklenir.
