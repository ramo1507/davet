/* Ortak yayın katmanı: her şablon sayfasına eklenir.
   Şablonun kendi "Özelleştir" panelini okur, davetiyeyi Supabase'e yayınlar,
   misafir görünümünde kayıtlı bilgileri uygular, yanıtları veritabanına yazar. */
(function () {
  var A = window.DAVET_ADAPTER;
  if (!A) return;
  try { var fs = document.createElement('script'); fs.src = '../fit-names.js'; document.head.appendChild(fs); var ms = document.createElement('script'); ms.src = '../muzik.js'; document.head.appendChild(ms); } catch (e) {}
  var AUTH = window.Auth || null;
  var sbReady = !!(AUTH && AUTH.ready);
  var SB = sbReady ? AUTH.url : '';
  var BUCKET = 'invites';
  var QS = new URLSearchParams(location.search);
  var VIEW_ID = QS.get('d');
  var EDIT_ID = QS.get('edit');
  var MODE = VIEW_ID ? 'view' : EDIT_ID ? 'edit' : 'demo';
  var embedded = window.self !== window.top && !QS.get('fr');
  var $ = function (id) { return document.getElementById(id); };

  var files = {};          // slot -> File | {server:true}
  var song = null;         // File | {server:true} | null
  var songRemoved = false;
  var themes = {};
  var ATTRS = A.themeAttrs || (A.themeAttr ? [A.themeAttr] : []);
  var applying = false;
  var existing = null;     // düzenlemede mevcut photos bilgisi
  var publishId = null;

  // ---------- küçük yardımcılar ----------
  function toast(msg) {
    var t = $('dvToast');
    if (!t) {
      t = document.createElement('div'); t.id = 'dvToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);max-width:88vw;padding:10px 16px;border-radius:999px;background:rgba(20,16,14,.92);color:#fff;font:500 13px/1.3 system-ui,sans-serif;z-index:2147483600;opacity:0;transition:opacity .25s;pointer-events:none;text-align:center';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.opacity = '0'; }, 3200);
  }
  function randomId(len) {
    var a = new Uint8Array(len); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]; }).join('');
  }
  async function compress(file, maxDim, q) {
    var bmp = await createImageBitmap(file);
    var k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); });
  }
  async function upload(path, blob) {
    var r = await fetch(SB + '/storage/v1/object/' + BUCKET + '/' + path, {
      method: 'POST',
      headers: await AUTH.headers({ 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }),
      body: blob
    });
    if (!r.ok) throw new Error('upload:' + r.status);
  }
  async function rpc(fn, args, anon) {
    var h = anon ? { apikey: AUTH.key, Authorization: 'Bearer ' + AUTH.key, 'Content-Type': 'application/json' } : await AUTH.headers({ 'Content-Type': 'application/json' });
    var r = await fetch(SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args) });
    if (!r.ok) { var m = ''; try { m = (await r.json()).message || ''; } catch (e) {} throw new Error(m || ('rpc:' + r.status)); }
    var t = await r.text(); return t ? JSON.parse(t) : null;
  }
  function drawerFields() {
    var d = $(A.drawer), out = [];
    if (!d) return out;
    d.querySelectorAll('input, textarea, select').forEach(function (el) {
      if (!el.id || el.type === 'file' || el.type === 'button' || el.type === 'submit') return;
      out.push(el);
    });
    return out;
  }
  function fire(el, name) { el.dispatchEvent(new Event(name, { bubbles: true })); }

  // ---------- seçilen dosyaları ve temayı kaydet ----------
  var slotByInput = {};
  Object.keys(A.files || {}).forEach(function (s) { slotByInput[A.files[s]] = s; });
  document.addEventListener('change', function (e) {
    if (applying || !e.target || !e.target.id) return;
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    if (slotByInput[e.target.id]) files[slotByInput[e.target.id]] = f;
    else if (e.target.id === A.music) { song = f; songRemoved = false; window.DAVET_HAS_SONG = true; try { window.dispatchEvent(new Event('davet-song')); } catch (er) {} }
  }, true);
  if (ATTRS.length) {
    document.addEventListener('click', function (e) {
      if (applying || !e.target.closest) return;
      ATTRS.forEach(function (a) {
        var b = e.target.closest('[' + a + ']');
        if (b) themes[a] = b.getAttribute(a);
      });
    }, true);
  }

  // ---------- misafir görünümünde gizlenenler ----------
  function hideForGuests() {
    (A.hide || []).forEach(function (id) { var el = $(id); if (el) el.style.display = 'none'; });
    (A.hideSel || []).forEach(function (s) { document.querySelectorAll(s).forEach(function (el) { el.style.display = 'none'; }); });
  }

  // ---------- kayıtlı davetiyeyi uygula ----------
  async function urlToFile(url, name) {
    var r = await fetch(url);
    if (!r.ok) throw new Error('fetch:' + r.status);
    var b = await r.blob();
    return new File([b], name, { type: b.type || 'application/octet-stream' });
  }
  function setFile(inputId, file) {
    var inp = $(inputId); if (!inp) return;
    var dt = new DataTransfer(); dt.items.add(file);
    inp.files = dt.files; fire(inp, 'change');
  }
  async function applyConfig(id, cfg) {
    applying = true;
    try {
      var base = SB + '/storage/v1/object/public/' + BUCKET + '/' + encodeURIComponent(id) + '/';
      var TH = cfg.themes || (cfg.theme && ATTRS[0] ? (function () { var o = {}; o[ATTRS[0]] = cfg.theme; return o; })() : {});
      Object.keys(TH).forEach(function (a) {
        var b = document.querySelector('[' + a + '="' + String(TH[a]).replace(/"/g, '') + '"]');
        if (b) b.click();
      });
      var F = cfg.fields || {};
      Object.keys(F).forEach(function (fid) {
        var el = $(fid); if (!el) return;
        el.value = F[fid]; fire(el, 'input'); fire(el, 'change');
      });
      if (A.applyBtn && $(A.applyBtn)) $(A.applyBtn).click();
      var p = cfg.photos || {}, q = p.v ? '?v=' + p.v : '';
      var jobs = [];
      Object.keys(p.slots || {}).forEach(function (slot) {
        if (p.slots[slot] && A.files && A.files[slot]) {
          jobs.push(urlToFile(base + slot + '.jpg' + q, slot + '.jpg').then(function (f) { setFile(A.files[slot], f); if (MODE === 'edit') files[slot] = { server: true }; }).catch(function () {}));
        }
      });
      if (p.song) { window.DAVET_HAS_SONG = true; try { window.dispatchEvent(new Event('davet-song')); } catch (e) {} }
      if (p.song && A.music) {
        jobs.push(urlToFile(base + p.song + q, p.song).then(function (f) { setFile(A.music, f); if (MODE === 'edit') song = { server: true }; }).catch(function () {}));
      }
      await Promise.all(jobs);
      if (MODE === 'edit') themes = JSON.parse(JSON.stringify(TH));
      return p;
    } finally { applying = false; }
  }

  // ---------- anı defteri (herkese açık notlar) ----------
  function wishCard(name, status, wish) {
    var c = document.createElement('div');
    c.style.cssText = 'padding:10px 14px;margin:0 0 10px;border-left:2px solid currentColor;border-radius:4px;background:rgba(128,128,128,.10)';
    var h = document.createElement('div'); h.style.cssText = 'display:flex;justify-content:space-between;gap:8px;font-size:12px;opacity:.8;margin-bottom:4px';
    var n = document.createElement('strong'); n.textContent = name; h.appendChild(n);
    if (status) { var s = document.createElement('span'); s.textContent = status; h.appendChild(s); }
    c.appendChild(h);
    if (wish) { var p = document.createElement('p'); p.style.cssText = 'margin:0;font-style:italic;font-size:15px;line-height:1.4;overflow-wrap:anywhere'; p.textContent = '“' + wish + '”'; c.appendChild(p); }
    return c;
  }
  function setCounter(n) {
    var el = A.rsvp && $(A.rsvp.counter); if (!el) return;
    el.textContent = /\d/.test(el.textContent) ? el.textContent.replace(/\d+/, n) : String(n);
  }
  var wishes = [], wallObs = null;
  function syncStateWishes() {
    var S = A.stateWishes; if (!S || MODE !== 'view') return;
    try {
      var st = (0, eval)('state');
      st[S.arr] = wishes.map(function (w) { return { name: w.name, status: 'Tebrik notu', guests: '', note: w.wish }; });
      if (typeof window[S.render] === 'function') window[S.render]();
    } catch (e) {}
  }
  function renderWall() {
    if (A.stateWishes) { syncStateWishes(); return; }
    var wall = A.rsvp && $(A.rsvp.wall); if (!wall) return;
    if (wallObs) wallObs.disconnect();
    wall.textContent = '';
    wishes.forEach(function (w) { wall.appendChild(wishCard(w.name, '', w.wish)); });
    setCounter(wishes.length);
    // Şablon kendi örnek notlarını yeniden çizerse, bizim listeyi geri koy
    wallObs = new MutationObserver(function () { renderWall(); });
    wallObs.observe(wall, { childList: true });
  }
  async function loadWishes(id) {
    try {
      var list = await rpc('public_wishes', { p_id: id }, true);
      wishes = (list || []).map(function (w) { return { name: w.name, wish: w.wish }; });
    } catch (e) { wishes = []; }
    renderWall();
  }
  function isDecline(el) {
    var v = (el.value || '') + ' ' + ((el.selectedOptions && el.selectedOptions[0] && el.selectedOptions[0].textContent) || '');
    return /katılam|gelemey|hayır|maalesef|yok\b/i.test(v);
  }
  var btnDecline = false;
  document.addEventListener('click', function (e) {
    var R = A.rsvp; if (!R || !e.target || !e.target.closest) return;
    if (R.noBtn && e.target.closest('#' + R.noBtn)) btnDecline = true;
    else if (R.yesBtn && e.target.closest('#' + R.yesBtn)) btnDecline = false;
  }, true);
  document.addEventListener('submit', async function (e) {
    if (MODE !== 'view' || !e.target) return;
    var R = null, msgOnly = false;
    if (A.rsvp && e.target.id === A.rsvp.form) R = A.rsvp;
    else if (A.rsvp2 && e.target.id === A.rsvp2.form) { R = A.rsvp2; msgOnly = true; }
    if (!R) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var form = e.target;
    var name = ($(R.name).value || '').trim();
    if (!name) return;
    var st = R.status && $(R.status), cnt = R.count && $(R.count), nt = R.note && $(R.note);
    var declined = msgOnly ? false : (st ? isDecline(st) : (R.noBtn ? btnDecline : false));
    var guests = msgOnly ? 0 : (declined ? 0 : (cnt ? (parseInt(cnt.value, 10) || 1) : 1));
    var wish = nt ? (nt.value || '').trim().slice(0, 500) : '';
    if (msgOnly && !wish) return;
    try {
      var r = await fetch(SB + '/rest/v1/rsvps', {
        method: 'POST',
        headers: { apikey: AUTH.key, Authorization: 'Bearer ' + AUTH.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ invite_id: VIEW_ID, name: name.slice(0, 80), status: declined ? 'Katılamıyorum' : 'Katılıyorum', guests: Math.min(guests, 20), wish: wish })
      });
      if (!r.ok) throw new Error('rsvp:' + r.status);
      if (wish) { wishes.unshift({ name: name, wish: wish }); renderWall(); }
      form.reset(); if (R.yesBtn) btnDecline = false;
      if (msgOnly) form.classList.add('hidden');
      toast(msgOnly ? 'Mesajınız deftere eklendi, teşekkür ederiz' : declined ? 'Yanıtınız iletildi, teşekkür ederiz' : 'Yanıtınız iletildi, sizi aramızda görmek için sabırsızlanıyoruz');
    } catch (err) { toast('Yanıtınız kaydedilemedi, lütfen tekrar deneyin'); }
  }, true);

  // ---------- yayınla paneli (yalnızca editör/düzenleme) ----------
  function buildPublishUI() {
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'dvOpen';
    btn.textContent = EDIT_ID ? 'Kaydet' : 'Yayınla';
    btn.style.cssText = 'position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:2147483000;padding:12px 20px;border:0;border-radius:999px;background:linear-gradient(135deg,#EAD39C,#C5A059);color:#1c1410;font:700 13px system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35)';
    document.body.appendChild(btn);

    var ov = document.createElement('div');
    ov.id = 'dvModal'; ov.hidden = true;
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif';
    var inp = 'width:100%;box-sizing:border-box;padding:11px 13px;border-radius:10px;border:1px solid #4a3f37;background:#2a211c;color:#fff;font-size:14px;margin-top:8px';
    var pb = 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;background:linear-gradient(135deg,#EAD39C,#C5A059);color:#1c1410';
    ov.innerHTML = '<div style="width:100%;max-width:400px;max-height:92vh;overflow:auto;background:#1c1613;color:#f3ece4;border:1px solid #4a3f37;border-radius:18px;padding:20px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">' + (EDIT_ID ? 'Değişiklikleri kaydet' : 'Davetiyeni yayınla') + '</b><button type="button" id="dvClose" style="background:none;border:0;color:#bfae9c;font-size:22px;cursor:pointer">×</button></div>' +
      '<p style="font-size:12px;color:#bfae9c;margin:8px 0 0;line-height:1.5">Önce “Özelleştir” bölümünden isimleri, tarihi, fotoğrafları ve müziği düzenle. Sonra burada yayınla.</p>' +
      '<div id="dvLogin"><input id="dvEmail" type="email" autocomplete="email" placeholder="E-posta adresin" style="' + inp + '"><button type="button" id="dvSend" style="' + pb + '">Giriş linki gönder</button><p style="font-size:11px;color:#bfae9c;margin:6px 0 0">Şifre yok. Mailine bir giriş linki gelir.</p></div>' +
      '<div id="dvAuthed" hidden style="margin-top:12px;font-size:12px;color:#bfae9c;display:flex;justify-content:space-between;gap:8px"><span>Giriş: <b id="dvWho" style="color:#EAD39C"></b></span><button type="button" id="dvOut" style="background:none;border:0;color:#EAD39C;cursor:pointer;font-size:12px">Çıkış</button></div>' +
      '<div id="dvCodeWrap"><input id="dvCode" type="text" autocomplete="off" placeholder="Yayın kodun (yoksa boş bırak)" style="' + inp + '"></div>' +
      '<button type="button" id="dvGo" style="' + pb + '">' + (EDIT_ID ? 'Kaydet' : 'Davetiyemi yayınla') + '</button>' +
      '<p id="dvStatus" style="font-size:12px;color:#d8cbbd;margin:10px 0 0;line-height:1.5"></p>' +
      '<div id="dvResult" hidden style="margin-top:8px"><input id="dvLink" readonly style="' + inp + ';margin-top:0"><button type="button" id="dvCopy" style="' + pb + '">Linki kopyala</button></div>' +
      '<a href="' + (location.pathname.indexOf('/ornek/') >= 0 ? '../' : '') + 'panel.html" style="display:block;margin-top:12px;font-size:12px;color:#EAD39C">Davetiyelerim ve katılım yanıtları →</a></div>';
    var sty = document.createElement('style'); sty.textContent = '#dvModal[hidden],#dvModal [hidden]{display:none !important}'; document.head.appendChild(sty);
    document.body.appendChild(ov);

    var st = function (t, err) { var el = $('dvStatus'); el.textContent = t; el.style.color = err ? '#ff9b9b' : '#d8cbbd'; };
    btn.onclick = function () { ov.hidden = false; refreshAuth(); };
    $('dvClose').onclick = function () { ov.hidden = true; };
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.hidden = true; });
    $('dvCodeWrap').hidden = !!EDIT_ID;
    if (!sbReady) st('Yayın sistemi bu sayfada kapalı (Supabase ayarı yok).');

    async function refreshAuth() {
      if (!sbReady) { $('dvLogin').hidden = true; return; }
      var s = await AUTH.session();
      $('dvLogin').hidden = !!s; $('dvAuthed').hidden = !s;
      if (s) $('dvWho').textContent = s.email || 'giriş yapıldı';
    }
    if (sbReady) AUTH.onChange(refreshAuth);
    $('dvSend').onclick = async function () {
      var email = $('dvEmail').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { st('Geçerli bir e-posta adresi yaz.', true); return; }
      try {
        await AUTH.sendLink(email, new URL((location.pathname.indexOf('/ornek/') >= 0 ? '../' : '') + 'panel.html', location.href).href);
        st(email + ' adresine giriş linki gönderildi. Maildeki linke tıkla, sonra bu sekmeye dön (bu sekmeyi kapatma, fotoğrafların kaybolmasın).');
        var iv = setInterval(async function () { if (await AUTH.session()) { clearInterval(iv); refreshAuth(); st('Giriş yapıldı. Şimdi yayınlayabilirsin.'); } }, 2000);
      } catch (e) { st('Giriş linki gönderilemedi: ' + (e.message || e), true); }
    };
    $('dvOut').onclick = function () { AUTH.signOut(); refreshAuth(); };
    $('dvCopy').onclick = async function () {
      try { await navigator.clipboard.writeText($('dvLink').value); toast('Link kopyalandı'); } catch (e) { $('dvLink').select(); toast('Linki seçili hâlde kopyalayabilirsin'); }
    };
    $('dvGo').onclick = async function () {
      var go = $('dvGo');
      if (!sbReady) { st('Yayın sistemi kurulu değil.', true); return; }
      if (!(await AUTH.session())) { st('Önce e-posta ile giriş yap.', true); return; }
      var code = $('dvCode').value.trim() || 'ACIK';
      go.disabled = true; go.style.opacity = '.6';
      try {
        publishId = EDIT_ID || publishId || randomId(10);
        if (!EDIT_ID) { st('Kod doğrulanıyor...'); await rpc('reserve_invite', { p_code: code, p_id: publishId }); }
        var photos = (EDIT_ID && existing) ? JSON.parse(JSON.stringify(existing)) : { slots: {}, song: null };
        if (!photos.slots) photos.slots = {};
        var slots = Object.keys(A.files || {}), n = 0;
        for (var i = 0; i < slots.length; i++) {
          var f = files[slots[i]];
          if (f && !f.server) {
            n++; st('Fotoğraf yükleniyor (' + n + ')...');
            await upload(publishId + '/' + slots[i] + '.jpg', await compress(f, slots[i] === A.coverSlot ? 1600 : 1400, 0.82));
            photos.slots[slots[i]] = true;
          } else if (f && f.server) photos.slots[slots[i]] = true;
        }
        if (song && !song.server) {
          if (song.size > 8 * 1024 * 1024) throw new Error('Şarkı dosyası 8 MB’ı geçemez.');
          st('Şarkı yükleniyor...');
          var ext = (song.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'mp3';
          await upload(publishId + '/song.' + ext, song);
          photos.song = 'song.' + ext; photos.songTitle = song.name.replace(/\.[^/.]+$/, '').slice(0, 60);
        }
        photos.v = Date.now();
        var fields = {};
        drawerFields().forEach(function (el) { fields[el.id] = el.value; });
        var gv = function (id) { var e = $(id); return e ? (e.value || '').trim() : ''; };
        var cfg = { v: 2, template: A.id, fields: fields, theme: themes[ATTRS[0]] || null, themes: themes, photos: photos, title: (A.titleIds || []).map(gv).filter(Boolean).join(' & '), meta: (A.metaIds || []).map(gv).filter(Boolean).join(' • '), page: (location.pathname.indexOf('/ornek/') >= 0 ? 'ornek/' : '') + location.pathname.split('/').pop() };
        st('Davetiye kaydediliyor...');
        if (EDIT_ID) await rpc('update_invite', { p_id: publishId, p_config: cfg });
        else await rpc('publish_invite', { p_code: code, p_id: publishId, p_config: cfg });
        var link = location.href.split('?')[0].split('#')[0] + '?d=' + publishId;
        $('dvLink').value = link; $('dvResult').hidden = false;
        st(EDIT_ID ? 'Değişiklikler kaydedildi.' : 'Davetiyen yayında! Linki kopyalayıp WhatsApp’tan paylaşabilirsin. Yanıtları “Davetiyelerim” sayfasından izlersin.');
      } catch (e) {
        var m = String(e.message || e), t = 'Yayınlanamadı: ' + m;
        if (m.indexOf('invalid_code') >= 0) t = 'Bu yayın kodu geçersiz ya da daha önce kullanılmış. Kodsuz yayın şu an kapalıysa kod gerekir.';
        else if (m.indexOf('limit') >= 0) t = 'Kodsuz yayın için hesap başına davetiye sınırına ulaşıldı.';
        else if (m.indexOf('login_required') >= 0) t = 'Oturumun kapanmış, lütfen yeniden giriş yap.';
        else if (m.indexOf('not_owner') >= 0) t = 'Bu davetiye bu hesaba ait değil.';
        st(t, true);
      } finally { go.disabled = false; go.style.opacity = '1'; }
    };
  }

  // ---------- etkinlik türü (Düğün / Nişan / Kına / Nikâh) ----------
  var EVT = {
    dugun: { n: 'Düğün', ceremony: 'Nikah Töreni', day: 'Düğün Günü', inv: 'Düğün Davetiyesi', bare: 'Nikah' },
    nisan: { n: 'Nişan', ceremony: 'Nişan Töreni', day: 'Nişan Günü', inv: 'Nişan Davetiyesi', bare: 'Nişan' },
    kina: { n: 'Kına', ceremony: 'Kına Gecesi', day: 'Kına Günü', inv: 'Kına Davetiyesi', bare: 'Kına' },
    nikah: { n: 'Nikâh', ceremony: 'Nikâh Töreni', day: 'Nikâh Günü', inv: 'Nikâh Davetiyesi', bare: 'Nikâh' }
  };
  function evtText(str, T) {
    return str
      .replace(/(Nikah|Nikâh|Nişan|Kına|Düğün) Töreni/g, T.ceremony)
      .replace(/(Düğün|Nişan|Kına|Nikah|Nikâh) Günü/g, T.day)
      .replace(/(Düğün|Nişan|Kına|Nikah|Nikâh) Davetiyesi/g, T.inv)
      .replace(/(Düğün|Nişan|Kına|Nikah|Nikâh) Gecesi/g, T.ceremony)
      .replace(/(Düğün|Nişan|Kına|Nikâh) (Yemeği|Salonu|Fotoğrafı|Kapak Fotoğrafı)/g, function (m, w, x) { return T.n + ' ' + x; });
  }
  function applyEvent(key) {
    var T = EVT[key]; if (!T) return;
    drawerFields().forEach(function (el) {
      if (el.id === 'dvEventType' || el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'range') return;
      var v = evtText(el.value || '', T);
      if (v !== el.value) { el.value = v; fire(el, 'input'); fire(el, 'change'); }
    });
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = w.nextNode())) {
      var p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(p.tagName) || p.closest('#dvModal,#' + A.drawer)) continue;
      list.push(n);
    }
    list.forEach(function (n) {
      var v = evtText(n.nodeValue, T);
      if (v === n.nodeValue && /^\s*(Nikah|Nikâh|Nişan|Kına|Düğün)\s*$/.test(n.nodeValue)) v = n.nodeValue.replace(/(Nikah|Nikâh|Nişan|Kına|Düğün)/, T.bare);
      if (v !== n.nodeValue) n.nodeValue = v;
    });
    if (A.applyBtn && $(A.applyBtn) && MODE !== 'view') $(A.applyBtn).click();
  }
  function buildEventSelect() {
    var d = $(A.drawer); if (!d || A.eventType === false || $('dvEventType')) return;
    if (ATTRS.some(function (a) { return /ev/.test(a); })) return;
    var first = d.querySelector('input:not([type=file]):not([type=button]), textarea, select'); if (!first) return;
    var row = document.createElement('div');
    row.style.cssText = 'margin:0 0 14px;padding:10px 12px;border-radius:12px;background:rgba(128,128,128,.14);font:600 12px system-ui,sans-serif';
    var lb = document.createElement('label'); lb.setAttribute('for', 'dvEventType'); lb.textContent = 'Etkinlik türü'; lb.style.cssText = 'display:block;margin-bottom:6px;opacity:.85';
    var sel = document.createElement('select'); sel.id = 'dvEventType';
    sel.style.cssText = 'width:100%;padding:9px 10px;border-radius:10px;border:1px solid rgba(128,128,128,.5);background:rgba(255,255,255,.92);color:#222;font:inherit';
    Object.keys(EVT).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = EVT[k].n; sel.appendChild(o); });
    sel.addEventListener('change', function () { if (!applying) applyEvent(sel.value); });
    row.appendChild(lb); row.appendChild(sel);
    var host = first.closest('div,section,label') || first; if (host.parentElement) host.parentElement.insertBefore(row, host); else d.prepend(row);
    var want = QS.get('tur'); if (want && EVT[want]) { sel.value = want; setTimeout(function () { applyEvent(want); }, 300); }
  }

  // ---------- başlat ----------
  async function init() {
    if (MODE === 'view') {
      hideForGuests();
      renderWall();
      if (!sbReady) { toast('Davetiye sistemi yapılandırılmamış'); return; }
      try {
        var cfg = await rpc('get_invite', { p_id: VIEW_ID }, true);
        if (!cfg) { toast('Davetiye bulunamadı'); return; }
        await applyConfig(VIEW_ID, cfg);
        if (cfg.fields && cfg.fields.dvEventType) applyEvent(cfg.fields.dvEventType);
        loadWishes(VIEW_ID);
      } catch (e) { toast('Davetiye yüklenemedi'); }
    } else if (!embedded) {
      buildEventSelect();
      buildPublishUI();
      if (MODE === 'edit' && sbReady) {
        try {
          var c2 = await rpc('get_invite', { p_id: EDIT_ID }, true);
          if (c2) { existing = await applyConfig(EDIT_ID, c2); if (A.openBtn && $(A.openBtn)) $(A.openBtn).click(); }
          else toast('Davetiye bulunamadı');
        } catch (e) { toast('Davetiye yüklenemedi'); }
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
