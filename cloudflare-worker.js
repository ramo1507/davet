// Linkdavet — WhatsApp/sosyal medya önizleme Worker'ı (Cloudflare Workers, ücretsiz)
// Görev: ?d=KOD linkinde davetiyeye özel başlık + açıklama + görsel (Open Graph) üretir, kişiyi gerçek davetiyeye yönlendirir.
const SUPABASE_URL = "https://gcfygdulcxfzxvnyqlvf.supabase.co";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdjZnlnZHVsY3hmenh2bnlxbHZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTMyMDQsImV4cCI6MjExMjM2OTIwNH0.pYRb3sOIUZ7eVA4-2ujmSyCh-sa6tLADQcyydGbmhrA"; // herkese açık anahtar (service_role DEĞİL)
const SITE = "https://linkdavet.com/"; 
const DEFAULT_IMG = SITE + "og-image.png";

const TURLER = { dugun: "Düğün Davetiyesi", nisan: "Nişan Davetiyesi", kina: "Kına Davetiyesi", nikah: "Nikâh Davetiyesi" };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default {
  async fetch(req) {
    const url = new URL(req.url);
    const id = (url.searchParams.get("d") || "").replace(/[^a-z0-9]/gi, "").slice(0, 32);
    if (!id) return Response.redirect(SITE, 302);
    let cfg = null;
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_invite", {
        method: "POST",
        headers: { apikey: ANON_KEY, Authorization: "Bearer " + ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: id }),
      });
      if (r.ok) cfg = await r.json();
    } catch (e) {}
    const page = cfg && cfg.page ? String(cfg.page).replace(/[^a-zA-Z0-9_\-\/.]/g, "") : "davetiye.html";
    const davetli = (url.searchParams.get("davetli") || "").slice(0, 120);
    const target = SITE + page + "?d=" + id + (davetli ? "&davetli=" + encodeURIComponent(davetli) : "");
    const names = (cfg && cfg.title ? String(cfg.title) : "").trim();
    const tur = TURLER[cfg && cfg.fields && cfg.fields.dvEventType] || "Davetiyesi";
    const title0 = names ? names + " " + (TURLER[cfg.fields && cfg.fields.dvEventType] || "Davetiyesi") : "Dijital Davetiye";
    const title = davetli ? davetli + " — " + title0 : title0;
    const desc = "Sizleri de aramızda görmekten mutlu oluruz. Davetiyeyi görmek için dokunun.";
    let img = DEFAULT_IMG;
    const p = cfg && cfg.photos;
    if (p && p.og) {
      img = SUPABASE_URL + "/storage/v1/object/public/invites/" + id + "/og.jpg" + (p.v ? "?v=" + p.v : "");
    } else if (p && p.slots) {
      const k = p.slots.cover ? "cover" : Object.keys(p.slots).find((x) => p.slots[x]);
      if (k) img = SUPABASE_URL + "/storage/v1/object/public/invites/" + id + "/" + k + ".jpg" + (p.v ? "?v=" + p.v : "");
    }
    if (img === DEFAULT_IMG && cfg && cfg.gallery) {
      const g = cfg.gallery.find((x) => x && x.p);
      if (g) img = SUPABASE_URL + "/storage/v1/object/public/invites/" + id + "/" + g.p;
    }
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="linkdavet.com">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${esc(url.href)}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
</head><body><script>location.replace(${JSON.stringify(target)})</script><p><a href="${esc(target)}">Davetiyeyi aç</a></p></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  },
};
