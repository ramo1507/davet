-- Kişiye Özel Tasarım (video yükleme) için depo ayarı. Supabase > SQL Editor'da bir kez çalıştır.
update storage.buckets
   set file_size_limit = 41943040,  -- 40 MB
       allowed_mime_types = array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','video/mp4','video/webm','video/quicktime']
 where id = 'invites';
