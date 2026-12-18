/* Ortak yayın katmanı: her şablon sayfasına eklenir.
   Şablonun kendi "Özelleştir" panelini okur, davetiyeyi Supabase'e yayınlar,
   misafir görünümünde kayıtlı bilgileri uygular, yanıtları veritabanına yazar. */
(function () {
  var A = window.DAVET_ADAPTER;
  try { if (/[?&](d|edit)=/.test(location.search)) { var rm = document.createElement('meta'); rm.name = 'robots'; rm.content = 'noindex,nofollow'; rm.id = 'dvNoIndex'; document.head.appendChild(rm); } } catch (e) {}
  if (!A) return;
  /* Şablonların kendi sentezlenmiş müzik/ses efektleri kapalı: yalnızca platform müziği (muzik.js)
     ve müşterinin yüklediği şarkı (<audio>) çalar. AudioContext çıkışına bağlanan her şey susturulur. */
  try {
    var _cn = window.AudioNode && AudioNode.prototype.connect;
    if (_cn) AudioNode.prototype.connect = function (t) {
      if (window.AudioDestinationNode && t instanceof AudioDestinationNode && !(window.MediaElementAudioSourceNode && this instanceof MediaElementAudioSourceNode)) return t;
      return _cn.apply(this, arguments);
    };
  } catch (e) {}
  function dvSoundUi() {
    var own = !!window.DAVET_HAS_SONG;
    document.querySelectorAll('button[id],a[id],div[id][role=button]').forEach(function (el) {
      var id = el.id;
      if (id === 'dvMusicBtn') return;
      if (!/(audio|sound|music|muzik|mute)/i.test(id) || !/(toggle|btn|pill|floating)/i.test(id)) return;
      if (/(upload|reset|song|track|badge|input|trigger|request)/i.test(id)) return;
      el.style.display = own ? '' : 'none';
    });
  }
  window.addEventListener('davet-song', dvSoundUi);
  document.addEventListener('DOMContentLoaded', function () { dvSoundUi(); setTimeout(dvSoundUi, 800); setTimeout(dvSoundUi, 2500); });
  if (document.readyState !== 'loading') { dvSoundUi(); setTimeout(dvSoundUi, 800); }
  try { var fs = document.createElement('script'); fs.src = '../fit-names.js'; document.head.appendChild(fs); var ms = document.createElement('script'); ms.src = '../muzik.js'; document.head.appendChild(ms); } catch (e) {}
  var HK = window.DAVET_HOOKS || {};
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
  // WhatsApp önizlemesi için küçük (1200x630, <250KB) görsel
  async function ogImage(file) {
    var bmp = await createImageBitmap(file), W = 1200, H = 630;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var k = Math.max(W / bmp.width, H / bmp.height), w = bmp.width * k, h = bmp.height * k;
    c.getContext('2d').drawImage(bmp, (W - w) / 2, (H - h) / 2.6, w, h);
    var q = 0.82, b;
    for (var i = 0; i < 5; i++) {
      b = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', q); });
      if (!b || b.size < 250000) break; q -= 0.12;
    }
    return b;
  }
  async function upload(path, blob) {
    async function put(up) {
      var h = { 'Content-Type': blob.type || 'application/octet-stream' };
      if (up) h['x-upsert'] = 'true';
      return fetch(SB + '/storage/v1/object/' + BUCKET + '/' + path, { method: 'POST', headers: await AUTH.headers(h), body: blob });
    }
    var r = await put(false);
    if (!r.ok && (r.status === 409 || r.status === 400)) r = await put(true);
    if (!r.ok) {
      var m = ''; try { m = (await r.clone().json()).message || ''; } catch (e) {}
      throw new Error('Fotoğraf/dosya yüklenemedi (' + r.status + (m ? ': ' + m : '') + '). ' + (r.status === 403 || r.status === 401 ? 'Depolama izni eksik: SQL düzeltme dosyası çalıştırılmalı.' : r.status === 413 ? 'Dosya çok büyük.' : r.status === 415 ? 'Dosya türü desteklenmiyor.' : ''));
    }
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

  // ---------- kapak arka planı (açılış ekranının altına resim) ----------
  var CBG = {'altin-kintsugi':'#kintsugiGate','atelier-noir':'#introCurtain','aydinger-zarf':'#envelopeWaxOverlay','celestial-yildiz-haritasi':'#openingCurtain','denizde-tekne':'#voyageOpeningOverlay','ege-kiyisi':'#aegeanSailOpeningOverlay','istanbul-bogazi':'#yaliGateStage','kintsugi-mermer':'#kintsugiMonolithOverlay','kraliyet-opera-locasi':'#theatreCurtainOverlay','muhur-istanbul-bogazi':'#gateOverlay','muhurlu-zarf':'#envelopeStage','nisan':'#handsOpeningStage','osmanli-sarayi':'#casketOpeningStage','polaroid-film':'#cinemaOpeningCurtain','sonsuz-iplik':'#vellumVeil','venedik-sarayi':'#palaceDoorsOverlay','vintage-sinema':'#curtainStage','vinyl-gala':'#openingTurntableScene','yaprak':'#openingVeil','yildiz-yagmuru':'#celestialOpeningVeil','zumrut-kis-bahcesi':'#glasshouseDoorStage'};
  var CBG_HIDE = {
    'ege-kiyisi': '.dv-cbg #openingOceanCanvas,.dv-cbg #sailCurtainsClickArea>*{opacity:0!important}',
    'kraliyet-opera-locasi': '.dv-cbg #curtainSpotlightCanvas,.dv-cbg .valance-pelmet,.dv-cbg #curtainClickSurface>*{opacity:0!important}',
    'venedik-sarayi': '.dv-cbg #openingMirrorCanvas,.dv-cbg #doorsGridContainer>*{opacity:0!important}',
    'zumrut-kis-bahcesi': '.dv-cbg #doorOpeningCanvas,.dv-cbg #glassDoorsClickSurface>*{opacity:0!important}',
    'kintsugi-mermer': '.dv-cbg #marbleLeftSlab,.dv-cbg #marbleRightSlab{opacity:0!important}',
    'vintage-sinema': '.dv-cbg .velvet-panel,.dv-cbg .curtain-valance,.dv-cbg .opening-spotlight{opacity:0!important}',
    'altin-kintsugi': '.dv-cbg .porcelain-wing{opacity:0!important}',
    'istanbul-bogazi': '.dv-cbg .gate-door-left,.dv-cbg .gate-door-right{opacity:0!important}',
    'muhur-istanbul-bogazi': '.dv-cbg .gate-door,.dv-cbg .gate-filigree{opacity:0!important}',
    'yildiz-yagmuru': '.dv-cbg [class*=veil-panel]{opacity:0!important}'
  };
  var CBG_SEL = A.id && CBG[A.id];
  var cbgUrl = null;
  if (CBG_SEL) {
    A.files = A.files || {};
    var cbgIn = document.createElement('input'); cbgIn.type = 'file'; cbgIn.accept = 'image/*'; cbgIn.id = 'dvCoverBgInput'; cbgIn.style.display = 'none';
    document.body.appendChild(cbgIn); A.files.cbg = 'dvCoverBgInput';
    var cbgCss = document.createElement('style');
    cbgCss.textContent = '#dvCoverBgLayer{position:absolute;inset:0;z-index:-1;background-position:center;background-size:cover;background-repeat:no-repeat;pointer-events:none;box-shadow:inset 0 0 0 200vmax rgba(0,0,0,.2)}' + (CBG_HIDE[A.id] || '');
    document.head.appendChild(cbgCss);
    cbgIn.addEventListener('change', function () {
      var f = cbgIn.files && cbgIn.files[0]; if (!f) return;
      var el = document.querySelector(CBG_SEL); if (!el) return;
      if (cbgUrl) { try { URL.revokeObjectURL(cbgUrl); } catch (e) {} }
      cbgUrl = URL.createObjectURL(f);
      var ly = document.getElementById('dvCoverBgLayer');
      if (!ly) { ly = document.createElement('div'); ly.id = 'dvCoverBgLayer'; el.insertBefore(ly, el.firstChild); }
      el.style.isolation = 'isolate';
      ly.style.backgroundImage = 'url("' + cbgUrl + '")';
      el.classList.add('dv-cbg');
    });
  }
  function cbgReset() {
    var ly = document.getElementById('dvCoverBgLayer'); if (ly) ly.remove();
    var el = CBG_SEL && document.querySelector(CBG_SEL); if (el) el.classList.remove('dv-cbg');
    delete files.cbg; var i = $('dvCoverBgInput'); if (i) i.value = '';
  }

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
    sweepUploadUI();
    setTimeout(sweepUploadUI, 1500); setTimeout(sweepUploadUI, 4000);
    try {
      var tm = null;
      new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(sweepUploadUI, 120); }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }
  // Misafir görünümünde "Fotoğraf yükle / değiştir" gibi düzenleme butonlarını gizle
  function sweepUploadUI() {
    if (MODE !== 'view') return;
    var re = /(foto|resim|görsel|kapak|müzik|şarkı|photo|image|cover|music|song)[^]{0,25}(yükle|ekle|değiştir|seç|upload|change|add|replace|select)|^\s*(yükle|upload|değiştir)\s*$|büyüt veya yükle|yükle\s*$|yeni fotoğraf|upload/i;
    var fileIds = {}; document.querySelectorAll('input[type=file]').forEach(function (i) { if (i.id) fileIds[i.id] = 1; });
    document.querySelectorAll('button, label, a, [role=button], span, div').forEach(function (el) {
      if (el.id === 'dvActions' || el.closest('#dvActions') || el.closest('#dvModal')) return;
      var hit = false, t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      var tag = el.tagName;
      if ((tag === 'BUTTON' || tag === 'LABEL' || tag === 'A' || el.getAttribute('role') === 'button') && t.length < 45 && re.test(t)) hit = true;
      if ((tag === 'SPAN' || tag === 'DIV') && el.children.length === 0 && t.length < 30 && /büyüt veya yükle/i.test(t)) hit = true;
      if (tag === 'LABEL' && el.htmlFor && fileIds[el.htmlFor]) hit = true;
      var oc = el.getAttribute && el.getAttribute('onclick');
      if (!hit && oc && /upload|file/i.test(oc) && (tag === 'BUTTON' || tag === 'LABEL' || tag === 'A')) hit = true;
      if (hit) el.style.setProperty('display', 'none', 'important');
    });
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
        if (el.type === 'checkbox') { el.checked = F[fid] === '__on'; fire(el, 'change'); return; }
        el.value = F[fid]; fire(el, 'input'); fire(el, 'change');
      });
      if (A.applyBtn && $(A.applyBtn)) $(A.applyBtn).click();
      if (cfg.snap && HK.restore) { try { HK.restore(cfg.snap); } catch (e) {} }
      var p = cfg.photos || {}, q = p.v ? '?v=' + p.v : '';
      var jobs = [];
      Object.keys(p.slots || {}).forEach(function (slot) {
        if (p.slots[slot] && A.files && A.files[slot]) {
          jobs.push(urlToFile(base + slot + '.jpg' + q, slot + '.jpg').then(function (f) { setFile(A.files[slot], f); if (MODE === 'edit') files[slot] = { server: true }; }).catch(function (er) { console.warn('foto yuklenemedi', slot, er); toast('Fotoğraf okunamadı. Depolama herkese açık (public) olmalı: SQL düzeltmesini çalıştırın.'); }));
        }
      });
      if (p.song) { window.DAVET_HAS_SONG = true; try { window.dispatchEvent(new Event('davet-song')); } catch (e) {} }
      if (p.song && A.music) {
        jobs.push(urlToFile(base + p.song + q, p.song).then(function (f) { setFile(A.music, f); if (MODE === 'edit') song = { server: true }; }).catch(function () {}));
      }
      await Promise.all(jobs);
      if (cfg.gallery && HK.gallery && HK.gallery.set) {
        try { HK.gallery.set(cfg.gallery.map(function (g) { return { src: g.p ? base + g.p + q : g.s, caption: g.c, meta: g.m }; })); } catch (e) {}
      }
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
    if (HK.wishes) { try { HK.wishes(wishes); } catch (e) {} return; }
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
    if (A.publishBtn && $(A.publishBtn)) {
      btn.style.display = 'none';
      document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#' + A.publishBtn)) { e.preventDefault(); e.stopImmediatePropagation(); btn.onclick(); } }, true);
    }

    var ov = document.createElement('div');
    ov.id = 'dvModal'; ov.hidden = true;
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif';
    var inp = 'width:100%;box-sizing:border-box;padding:11px 13px;border-radius:10px;border:1px solid #4a3f37;background:#2a211c;color:#fff;font-size:14px;margin-top:8px';
    var pb = 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;background:linear-gradient(135deg,#EAD39C,#C5A059);color:#1c1410';
    ov.innerHTML = '<div style="width:100%;max-width:400px;max-height:92vh;overflow:auto;background:#1c1613;color:#f3ece4;border:1px solid #4a3f37;border-radius:18px;padding:20px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">' + (EDIT_ID ? 'Değişiklikleri kaydet' : 'Davetiyeni yayınla') + '</b><button type="button" id="dvClose" style="background:none;border:0;color:#bfae9c;font-size:22px;cursor:pointer">×</button></div>' +
      '<p style="font-size:12px;color:#bfae9c;margin:8px 0 0;line-height:1.5">Önce “Özelleştir” bölümünden isimleri, tarihi, fotoğrafları ve müziği düzenle. Sonra burada yayınla.</p>' +
      '<div id="dvLogin"><div id="dvAuthBox"></div></div>' +
      '<div id="dvAuthed" hidden style="margin-top:12px;font-size:12px;color:#bfae9c;display:flex;justify-content:space-between;gap:8px"><span>Giriş: <b id="dvWho" style="color:#EAD39C"></b></span><button type="button" id="dvOut" style="background:none;border:0;color:#EAD39C;cursor:pointer;font-size:12px">Çıkış</button></div>' +
      '<div id="dvCodeWrap"><input id="dvCode" type="text" autocomplete="off" placeholder="Yayın kodun (yoksa boş bırak)" style="' + inp + '"></div>' +
      '<div id="dvPay" hidden style="margin-top:12px;border:1px solid #4a3f37;border-radius:12px;padding:14px;background:#241c18;font-size:13px;line-height:1.55"></div>' +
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
      if (s) $('dvWho').textContent = s.name || s.email || 'giriş yapıldı';
    }
    if (sbReady) AUTH.onChange(refreshAuth);
    if (sbReady && AUTH.mountForm) {
      AUTH.mountForm($('dvAuthBox'), {
        dark: true,
        redirectTo: new URL((location.pathname.indexOf('/ornek/') >= 0 ? '../' : '') + 'panel.html', location.href).href,
        onDone: function () { refreshAuth(); st('Giriş yapıldı. Şimdi yayınlayabilirsin.'); },
        onLink: function () {
          st('Giriş linki gönderildi. Maildeki linke tıkla, sonra bu sekmeye dön (bu sekmeyi kapatma, fotoğrafların kaybolmasın).');
          var iv = setInterval(async function () { if (await AUTH.session()) { clearInterval(iv); refreshAuth(); st('Giriş yapıldı. Şimdi yayınlayabilirsin.'); } }, 2000);
        }
      });
    }
    $('dvOut').onclick = function () { AUTH.signOut(); refreshAuth(); };
    $('dvCopy').onclick = async function () {
      try { await navigator.clipboard.writeText($('dvLink').value); toast('Link kopyalandı'); } catch (e) { $('dvLink').select(); toast('Linki seçili hâlde kopyalayabilirsin'); }
    };
    var payTimer = null;
    function stopPay() { if (payTimer) { clearInterval(payTimer); payTimer = null; } }
    $('dvClose').addEventListener('click', stopPay);
    function showPay(h) {
      var O = (window.PLATFORM_CONFIG && window.PLATFORM_CONFIG.ODEME) || {};
      var box = $('dvPay'); box.hidden = false; box.textContent = '';
      var mk = function (tag, css, text) { var n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
      var ok = !/^\[/.test(O.IBAN || '[');
      box.appendChild(mk('div', 'font-weight:700;font-size:14px;color:#EAD39C', 'Ödeme: ' + (A.price || O.FIYAT || '699 TL (KDV dahil)')));
      box.appendChild(mk('div', 'margin-top:6px;color:#d8cbbd', 'Davetiyeni yayınlamak için aşağıdaki hesaba havale / EFT yap.'));
      var ib = mk('div', 'margin-top:8px;padding:10px;border-radius:8px;background:#1c1613;border:1px dashed #4a3f37;word-break:break-all');
      ib.appendChild(mk('div', 'color:#bfae9c;font-size:11px', 'IBAN'));
      ib.appendChild(mk('div', 'font-weight:700;color:#fff;font-size:14px', ok ? O.IBAN : 'IBAN bilgisi yakında eklenecek'));
      ib.appendChild(mk('div', 'color:#bfae9c;font-size:11px;margin-top:6px', 'Hesap sahibi'));
      ib.appendChild(mk('div', 'color:#fff', ok ? O.SAHIP : '—'));
      box.appendChild(ib);
      if (ok) { var cp = mk('button', 'margin-top:8px;background:none;border:1px solid #4a3f37;border-radius:8px;color:#EAD39C;padding:7px 12px;cursor:pointer;font-size:12px', 'IBAN’ı kopyala'); cp.type = 'button';
        cp.onclick = async function () { try { await navigator.clipboard.writeText(String(O.IBAN).replace(/\s+/g, '')); cp.textContent = 'Kopyalandı'; } catch (e) { cp.textContent = 'Kopyalanamadı'; } }; box.appendChild(cp); }

      AUTH.session().then(function (s) { box.appendChild(mk('div', 'margin-top:8px;color:#d8cbbd', 'Havaleyi üyelik adınla gönder (açıklama yazmana gerek yok). Üyelik adı: ' + ((s && (s.name || s.email)) || ''))); });
      var msg = mk('div', 'margin-top:10px;color:#d8cbbd');
      var btn = mk('button', 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;background:linear-gradient(135deg,#EAD39C,#C5A059);color:#1c1410', 'Ödemeyi yaptım');
      btn.type = 'button';
      function waiting() {
        btn.style.display = 'none';
        msg.textContent = 'Ödeme bildirimin alındı. Kontrol edilip onaylanınca davetiyen bu pencerede otomatik yayınlanır. Pencereyi ve sekmeyi kapatma (fotoğrafların kaybolmasın). Onay genelde kısa sürede yapılır.';
        stopPay();
        payTimer = setInterval(async function () {
          try { var d = await rpc('hak_durumu', {}); if (d && (A.vip ? d.vip_kalan > 0 : d.kalan > 0)) { stopPay(); box.hidden = true; st('Ödemen onaylandı. Davetiyen yayınlanıyor...'); $('dvGo').click(); } } catch (e) {}
        }, 8000);
      }
      btn.onclick = async function () {
        btn.disabled = true;
        try { await rpc('odeme_bildir', A.vip ? { p_tur: 'vip' } : {}); waiting(); } catch (e) { msg.textContent = 'Bildirim gönderilemedi: ' + (e.message || e); }
        btn.disabled = false;
      };
      var cons = mk('p', 'font-size:11px;line-height:1.5;margin:8px 0 0;opacity:.8', '');
      cons.innerHTML = 'Ödemeyi bildirerek <a href="' + (location.pathname.indexOf('/ornek/') >= 0 ? '../' : '') + 'mesafeli-satis.html" target="_blank" style="color:inherit">Mesafeli Satış Sözleşmesi</a> ve <a href="' + (location.pathname.indexOf('/ornek/') >= 0 ? '../' : '') + 'iade-kosullari.html" target="_blank" style="color:inherit">İade ve İptal Koşulları</a>’nı kabul etmiş olursun.';
      box.appendChild(btn); box.appendChild(cons); box.appendChild(msg);
      if (h && (A.vip ? h.bekleyen_vip : h.bekleyen)) waiting();
      st('Yayınlamak için önce ödeme yapman gerekiyor.');
    }
    $('dvGo').onclick = async function () {
      var go = $('dvGo');
      if (!sbReady) { st('Yayın sistemi kurulu değil.', true); return; }
      if (!(await AUTH.session())) { st('Önce e-posta ile giriş yap.', true); return; }
      var code = $('dvCode').value.trim();
      go.disabled = true; go.style.opacity = '.6';
      try {
        if (!EDIT_ID && !code) {
          var h = null;
          try { h = await rpc('hak_durumu', {}); } catch (e0) { h = null; }
          if (A.vip) { if (h && h.vip_kalan > 0) code = 'VHAK'; else { showPay(h); return; } }
          else if (!h || h.kodsuz === 'evet') code = 'ACIK';
          else if (h.kalan > 0) code = 'HAK';
          else { showPay(h); return; }
        }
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
        var ogSrc = null;
        for (var oi = 0; oi < slots.length && !ogSrc; oi++) { var of0 = files[slots[oi]]; if (of0 && !of0.server) ogSrc = of0; }
        var gallery = null;
        if (HK.gallery && HK.gallery.get) {
          var gi = HK.gallery.get() || [], mx = HK.gallery.max || 8;
          gallery = []; var gn = 0;
          for (var k = 0; k < gi.length && gallery.length < mx; k++) {
            var it = gi[k], src = it.src || '';
            if (/^data:image\/svg/.test(src) || (/^https?:/.test(src) && src.indexOf(SB) !== 0)) { gallery.push({ c: String(it.caption || '').slice(0, 200), m: it.meta || null, s: src }); continue; }
            gn++; st('Galeri fotoğrafı yükleniyor (' + gn + ')...');
            var gb = await (await fetch(src)).blob();
            var gname = 'g' + gallery.length + '.jpg';
            await upload(publishId + '/' + gname, await compress(gb, 1200, 0.8));
            if (!ogSrc && gn === 1) ogSrc = gb;
            gallery.push({ c: String(it.caption || '').slice(0, 200), m: it.meta || null, p: gname });
          }
        }
        if (song && !song.server) {
          if (song.size > 8 * 1024 * 1024) throw new Error('Şarkı dosyası 8 MB’ı geçemez.');
          st('Şarkı yükleniyor...');
          var ext = (song.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'mp3';
          await upload(publishId + '/song.' + ext, song);
          photos.song = 'song.' + ext; photos.songTitle = song.name.replace(/\.[^/.]+$/, '').slice(0, 60);
        }
        if (ogSrc) { try { st('Önizleme görseli hazırlanıyor...'); var ob = await ogImage(ogSrc); if (ob) { await upload(publishId + '/og.jpg', ob); photos.og = true; } } catch (eo) { console.warn('og', eo); } }
        photos.v = Date.now();
        var fields = {};
        drawerFields().forEach(function (el) { fields[el.id] = el.type === 'checkbox' ? (el.checked ? '__on' : '__off') : el.value; });
        var gv = function (id) { var e = $(id); return e ? (e.value || '').trim() : ''; };
        var cfg = { v: 2, snap: (HK.snapshot ? HK.snapshot() : undefined), template: A.id, fields: fields, theme: themes[ATTRS[0]] || null, themes: themes, photos: photos, gallery: gallery || undefined, title: (A.titleIds || []).map(gv).filter(Boolean).join(' & '), meta: (A.metaIds || []).map(gv).filter(Boolean).join(' • '), page: (location.pathname.indexOf('/ornek/') >= 0 ? 'ornek/' : '') + location.pathname.split('/').pop() };
        st('Davetiye kaydediliyor...');
        if (EDIT_ID) await rpc('update_invite', { p_id: publishId, p_config: cfg });
        else await rpc('publish_invite', { p_code: code, p_id: publishId, p_config: cfg });
        var SBASE = (window.PLATFORM_CONFIG && window.PLATFORM_CONFIG.SHARE_BASE) || '';
        var link = SBASE ? SBASE.replace(/\/+$/, '') + '/?d=' + publishId : location.href.split('?')[0].split('#')[0] + '?d=' + publishId;
        $('dvLink').value = link; $('dvResult').hidden = false;
        try { window.dispatchEvent(new CustomEvent('davet-published', { detail: { link: link, id: publishId } })); } catch (e9) {}
        st(EDIT_ID ? 'Değişiklikler kaydedildi.' : 'Davetiyen yayında! Linki kopyalayıp WhatsApp’tan paylaşabilirsin. Yanıtları “Davetiyelerim” sayfasından izlersin.');
      } catch (e) {
        var m = String(e.message || e), t = 'Yayınlanamadı: ' + m;
        if (m.indexOf('invalid_code') >= 0) t = 'Bu yayın kodu geçersiz ya da daha önce kullanılmış. Kodsuz yayın şu an kapalıysa kod gerekir.';
        else if (m.indexOf('no_credit') >= 0) t = 'Yayın hakkın bulunmuyor. Ödeme onaylandıktan sonra tekrar dene.';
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

  // ---------- isteğe bağlı IBAN / hediye hesabı ----------
  var IB = null;
  function ibanInit() {
    if (IB) return IB;
    var d = $(A.drawer); if (!d) return null;
    var ins = [], chk = null;
    d.querySelectorAll('input,textarea').forEach(function (el) {
      if (!el.id || !/iban/i.test(el.id) || el.id === 'dvIbanOn') return;
      if (el.type === 'checkbox') { chk = el; return; }
      if (el.type === 'file' || el.type === 'button' || el.type === 'hidden') return;
      ins.push(el);
    });
    if (!ins.length) return null;
    var num = ins.filter(function (e) { return /number|code/i.test(e.id); })[0] || ins[ins.length - 1];
    function rowOf(el) {
      var p = el.closest('label');
      if (p && p !== d && p.querySelectorAll('input,textarea,select').length === 1) return p;
      p = el.parentElement;
      if (p && p !== d && p.querySelectorAll('input,textarea,select').length === 1) return p;
      return el;
    }
    var rows = ins.map(rowOf), chkRow = chk ? rowOf(chk) : null;
    // davetiyede görünen IBAN bloğu
    var blocks = [], KNOWN = ['ibanCardContainer', 'ibanCardSection', 'giftIbanCard', 'ibanOptionalSection', 'invIbanContainer', 'viewIbanCard'];
    KNOWN.forEach(function (id) { var e = $(id); if (e && !d.contains(e)) blocks.push(e); });
    if (!blocks.length) {
      var starts = [];
      function okUp(pe) { return !(pe.querySelector('form,iframe,textarea,select,canvas,img,input,video') || pe.querySelectorAll('button,a').length > 2 || (pe.textContent || '').length > 500); }
      function climb(c) {
        while (c.parentElement && c.parentElement !== document.body && c.parentElement !== document.documentElement && okUp(c.parentElement)) c = c.parentElement;
        return c;
      }
      document.querySelectorAll('[id]').forEach(function (e) {
        if (d.contains(e) || e.closest('#dvModal,#dvActions,#dvIbanRow')) return;
        if (/copy.*iban|iban.*copy/i.test(e.id) && /^(BUTTON|A)$/.test(e.tagName)) starts.push(e);
        else if (/iban/i.test(e.id) && !/^(BUTTON|A|INPUT|SECTION)$/.test(e.tagName) && (/TR\s?\d{2}/.test(e.textContent || '') || /code|number/i.test(e.id)) && e.children.length < 3) starts.push(e);
      });
      starts = starts.slice(0, 4);
      if (starts.length) {
        var cm = starts[0];
        while (cm && !starts.every(function (x) { return cm.contains(x); })) cm = cm.parentElement;
        if (cm && cm !== document.body && cm !== document.documentElement && okUp(cm)) blocks.push(climb(cm));
        else starts.forEach(function (x) { var c = climb(x); if (blocks.indexOf(c) < 0) blocks.push(c); });
      }
    }
    var hid = document.createElement('input'); hid.type = 'hidden'; hid.id = 'dvIbanOn'; hid.value = '';
    var box = document.createElement('div');
    box.id = 'dvIbanRow';
    box.style.cssText = 'margin:12px 0;padding:12px;border:1px dashed rgba(128,128,128,.7);border-radius:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font:500 12px/1.4 system-ui,sans-serif;color:inherit';
    var note = document.createElement('div'); note.style.cssText = 'flex:1 1 180px;min-width:0;opacity:.85';
    note.textContent = 'IBAN / hediye hesabı bilgisi isteğe bağlıdır. İstemezsen eklemene gerek yok, davetiyede gösterilmez.';
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'dvIbanBtn';
    btn.style.cssText = 'padding:9px 14px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:700 12px system-ui,sans-serif;cursor:pointer';
    box.appendChild(note); box.appendChild(btn); box.appendChild(hid);
    var all = rows.concat(chkRow ? [chkRow] : []);
    all.sort(function (a, b) { return (a.compareDocumentPosition(b) & 4) ? -1 : 1; });
    all[0].parentNode.insertBefore(box, all[0]);
    IB = { d: d, ins: ins, num: num, rows: rows, chk: chk, chkRow: chkRow, blocks: blocks, hid: hid, btn: btn, def: ins.map(function (e) { return e.value; }), touched: false, typed: false };
    ins.forEach(function (e) { e.addEventListener('input', function (ev) { if (ev.isTrusted) IB.typed = true; }); });
    btn.addEventListener('click', function () {
      var on = !hid.value;
      if (on && !IB.touched && !IB.typed) {
        ins.forEach(function (e) { e.value = ''; fire(e, 'input'); fire(e, 'change'); });
      }
      IB.touched = true; ibanApply(on);
      if (on) { try { ins[0].focus(); } catch (e) {} }
    });
    ['input', 'change'].forEach(function (ev) { hid.addEventListener(ev, function () { IB.touched = true; ibanApply(!!hid.value); }); });
    return IB;
  }
  function ibanHide(el, hide) {
    if (hide) { el.style.setProperty('display', 'none', 'important'); el.__dvIb = 1; }
    else if (el.__dvIb) { el.style.removeProperty('display'); el.__dvIb = 0; }
  }
  function ibanApply(on, quiet) {
    if (!IB) return;
    IB.hid.value = on ? '1' : '';
    IB.rows.forEach(function (r) { ibanHide(r, !on); });
    if (IB.chkRow) ibanHide(IB.chkRow, true);
    if (IB.chk && IB.chk.checked !== on) { try { IB.chk.click(); } catch (e) { IB.chk.checked = on; fire(IB.chk, 'change'); } }
    IB.blocks.forEach(function (b) { ibanHide(b, !on); });
    IB.btn.textContent = on ? '− IBAN bilgisini kaldır' : '+ IBAN / hediye hesabı ekle';
  }
  function ibanSetup() { if (ibanInit()) ibanApply(false); }
  function ibanView(cfg) {
    if (!cfg || !cfg.fields || cfg.fields.dvIbanOn === undefined) return;
    if (!ibanInit()) return;
    var n = String(cfg.fields[IB.num.id] || '').replace(/\s/g, '');
    ibanApply(cfg.fields.dvIbanOn === '1' && n.length >= 10);
  }
  function ibanLegacy(cfg) {
    if (!cfg || !cfg.fields || cfg.fields.dvIbanOn !== undefined || !IB) return;
    var n = String(cfg.fields[IB.num.id] || '').replace(/\s/g, '');
    if (n.length >= 10 && String(cfg.fields[IB.num.id]) !== IB.def[IB.ins.indexOf(IB.num)]) { IB.touched = true; ibanApply(true); }
  }

  function dvBadge() {
    function put() {
      if (document.getElementById('dvBrandBadge') || !document.body) return;
      var bs = document.createElement('a'); bs.id = 'dvBrandBadge'; bs.href = 'https://linkdavet.com/'; bs.target = '_blank'; bs.rel = 'noopener';
      bs.textContent = 'linkdavet.com ile hazırlandı';
      bs.style.cssText = 'position:fixed;left:50%;bottom:calc(6px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483000;display:block;visibility:visible;font:500 10px/1 system-ui,sans-serif;letter-spacing:.04em;color:#fff;background:rgba(20,14,12,.6);padding:5px 10px;border-radius:99px;text-decoration:none;opacity:.8;white-space:nowrap;backdrop-filter:blur(4px)';
      document.body.appendChild(bs);
    }
    put(); setInterval(put, 1500);
  }

  // ---------- hazır kapak fotoğrafları ----------
  var KAPAK = [['tas-kemer-bahce','Taş kemer bahçe'],['krem-perde-isiklar','Krem perde ışıklar'],['altin-damask-perde','Altın damask perde'],['kirmizi-kadife','Kırmızı kadife'],['deniz-manzarali-perde','Deniz manzaralı perde'],['beyaz-gul-perde','Beyaz gül perde'],['pudra-perde-isiklar','Pudra perde ışıklar'],['osmanli-kapi','Osmanlı kapı'],['bordo-kadife','Bordo kadife'],['tas-kapi-beyaz-gul','Taş kapı beyaz gül'],['cicekli-pergola','Çiçekli pergola'],['saray-kemeri','Saray kemeri'],['deniz-kemer-balkon','Deniz kemer balkon']];
  function kapakSetup() {
    if (document.getElementById('dvKapak')) return;
    var d = $(A.drawer); if (!d) return;
    var ps = A.presetSlot || ((A.files && A.files.cbg) ? 'cbg' : ((A.files && A.files.bg) ? 'bg' : A.coverSlot));
    var inpId = A.files && ps && A.files[ps]; if (!inpId) return;
    var inp = $(inpId); if (!inp) return;
    var base = new URL('../kapaklar/', location.href).href;
    var box = document.createElement('div'); box.id = 'dvKapak';
    box.style.cssText = 'margin:0 0 14px;padding:10px 12px;border-radius:12px;background:rgba(128,128,128,.14);font:600 12px system-ui,sans-serif;color:inherit';
    var t = document.createElement('div'); t.textContent = ps === 'cbg' ? 'Kapak resmi (açılmadan önceki ekran)' : 'Hazır kapaklar (dokun, kapak olsun)'; t.style.cssText = 'margin-bottom:8px;opacity:.85';
    var strip = document.createElement('div');
    strip.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch';
    var cur = null;
    KAPAK.forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.title = k[1]; b.setAttribute('aria-label', k[1]);
      b.style.cssText = 'flex:0 0 auto;width:56px;height:100px;padding:0;border-radius:10px;border:2px solid transparent;background:#888 center/cover no-repeat;cursor:pointer;background-image:url(' + base + k[0] + '-k.jpg)';
      b.addEventListener('click', async function (e) {
        e.preventDefault(); e.stopPropagation();
        b.style.opacity = '.5';
        try {
          var f = await urlToFile(base + k[0] + '.jpg', k[0] + '.jpg');
          setFile(inpId, f);
          if (cur) cur.style.borderColor = 'transparent';
          b.style.borderColor = '#d4a64a'; cur = b;
        } catch (er) { toast('Kapak yüklenemedi'); }
        b.style.opacity = '1';
      });
      strip.appendChild(b);
    });
    box.appendChild(t); box.appendChild(strip);
    if (ps === 'cbg') {
      var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:8px';
      var up = document.createElement('button'); up.type = 'button'; up.textContent = 'Kendi resmini yükle';
      var rs = document.createElement('button'); rs.type = 'button'; rs.textContent = 'Kaldır';
      [up, rs].forEach(function (x) { x.style.cssText = 'flex:1;padding:8px;border-radius:10px;border:1px solid rgba(128,128,128,.5);background:transparent;color:inherit;font:600 12px system-ui,sans-serif;cursor:pointer'; });
      up.addEventListener('click', function (e) { e.preventDefault(); inp.click(); });
      rs.addEventListener('click', function (e) { e.preventDefault(); cbgReset(); if (cur) cur.style.borderColor = 'transparent'; });
      row.appendChild(up); row.appendChild(rs); box.appendChild(row);
    }
    var fi = d.querySelector('input[type=file]');
    var host = ps === 'cbg' ? (fi && (fi.closest('label') || fi.parentElement)) : (inp.closest('label') || inp.parentElement);
    if (ps === 'cbg' && host && host.parentElement) host.parentElement.insertBefore(box, host);
    else if (host && host !== d && d.contains(host) && host.parentElement) host.parentElement.insertBefore(box, host.nextSibling);
    else d.insertBefore(box, d.firstChild);
  }

  // ---------- başlat ----------
  async function init() {
    if (MODE === 'view') {
      hideForGuests();
      (function sweep() {
        var re = /(foto|resim|görsel|müzik|şarkı|video|perde|çerçeve|kapak|arka plan)[^]{0,30}(yükle|ekle|değiştir|seç|kataloğu)|özelleştir|perde kataloğu/i;
        document.querySelectorAll('button,label,[role=button]').forEach(function (el) {
          if (el.closest('form') || el.id === 'dvMusicBtn') return;
          var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
          if (t && t.length < 60 && re.test(t)) el.style.display = 'none';
        });
      })();
      renderWall();
      if (!sbReady) { toast('Davetiye sistemi yapılandırılmamış'); return; }
      try {
        var cfg = await rpc('get_invite', { p_id: VIEW_ID }, true);
        if (!cfg) { toast('Davetiye bulunamadı'); return; }
        await applyConfig(VIEW_ID, cfg);
        try { ibanView(cfg); } catch (e) {}
        if (HK.view) { try { HK.view(); } catch (e) {} }
        if (!embedded) dvBadge();
        if (cfg.fields && cfg.fields.dvEventType) applyEvent(cfg.fields.dvEventType);
        loadWishes(VIEW_ID);
      } catch (e) { toast('Davetiye yüklenemedi'); }
    } else if (embedded) {
      if (A.publishBtn && $(A.publishBtn)) $(A.publishBtn).style.display = 'none';
      try { ibanSetup(); } catch (e) {}
    } else if (!embedded) {
      buildEventSelect();
      buildPublishUI();
      try { ibanSetup(); } catch (e) {}
      try { kapakSetup(); } catch (e) {}
      if (MODE === 'edit' && sbReady) {
        try {
          var c2 = await rpc('get_invite', { p_id: EDIT_ID }, true);
          if (c2) { existing = await applyConfig(EDIT_ID, c2); try { ibanLegacy(c2); } catch (e) {} if (A.openBtn && $(A.openBtn)) $(A.openBtn).click(); }
          else toast('Davetiye bulunamadı');
        } catch (e) { toast('Davetiye yüklenemedi'); }
      }
    }
  }

  // ---- Haritada aç + Takvime ekle (şablonda yoksa eklenir) ----
  function addActions() {
    try {
      if (window.__dvActs || (A.id === 'kart-davetiye' && false)) return; window.__dvActs = 1;
      var html = document.documentElement.innerHTML;
      var needMap = !/maps\/search|maps\/dir|api=1&(amp;)?query/.test(html);
      var needCal = !/VCALENDAR|calendar\.google\.com/.test(html);
      if (!needMap && !needCal) return;
      var ids = A.metaIds || [];
      var dateEl = ids[0] && $(ids[0]), venEl = ids[1] && $(ids[1]);
      var MON = { ocak:1, subat:2, şubat:2, mart:3, nisan:4, mayis:5, mayıs:5, haziran:6, temmuz:7, agustos:8, ağustos:8, eylul:9, eylül:9, ekim:10, kasim:11, kasım:11, aralik:12, aralık:12,
        january:1, february:2, march:3, april:4, may:5, june:6, july:7, august:8, september:9, october:10, november:11, december:12 };
      function parseDate(t) {
        t = (t || '').toLowerCase(); var y, m, d, hh = 18, mi = 0, x;
        if ((x = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +x[1]; m = +x[2]; d = +x[3]; }
        else if ((x = t.match(/(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/))) { d = +x[1]; m = +x[2]; y = +x[3]; }
        else if ((x = t.match(/(\d{1,2})\s+([a-zçğıöşü]+)\.?,?\s+(\d{4})/)) && MON[x[2]]) { d = +x[1]; m = MON[x[2]]; y = +x[3]; }
        else if ((x = t.match(/([a-z]+)\s+(\d{1,2}),?\s+(\d{4})/)) && MON[x[1]]) { m = MON[x[1]]; d = +x[2]; y = +x[3]; }
        else return null;
        if ((x = t.match(/(\d{1,2})[:.](\d{2})(?!\d)/)) && +x[1] < 24 && !/\d{1,2}[.\/]\d{1,2}[.\/]\d{4}/.test(x[0])) { hh = +x[1]; mi = +x[2]; }
        return { y: y, m: m, d: d, hh: hh, mi: mi };
      }
      var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      var stamp = function (o, addH) { var dt = new Date(Date.UTC(o.y, o.m - 1, o.d, o.hh + (addH || 0), o.mi)); return dt.getUTCFullYear() + p2(dt.getUTCMonth() + 1) + p2(dt.getUTCDate()) + 'T' + p2(dt.getUTCHours()) + p2(dt.getUTCMinutes()) + '00'; };
      function info() {
        var title = ((A.titleIds || []).map(function (i) { var e = $(i); return e ? (e.value || '').trim() : ''; }).filter(Boolean).join(' & ')) || document.title || 'Davetiye';
        var dt = dateEl ? dateEl.value : '', vn = venEl ? (venEl.value || '').trim() : '';
        if (!dateEl && $('dugunDate')) { dt = $('dugunDate').value + ' ' + ($('dugunTime') ? $('dugunTime').value : ''); vn = (($('dugunVenue') || {}).value || '') + ' ' + (($('dugunAddr') || {}).value || ''); }
        if (dateEl && dateEl.type === 'date' && $('inpTime')) dt += ' ' + $('inpTime').value;
        return { title: title, venue: vn.trim(), date: parseDate(dt) };
      }
      var wrap = document.createElement('div');
      wrap.id = 'dvActions';
      wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px auto;padding:0 12px;max-width:520px;position:relative;z-index:5';
      var bcss = 'display:inline-flex;align-items:center;gap:6px;padding:10px 16px;border-radius:999px;border:1px solid rgba(160,120,60,.55);background:rgba(255,255,255,.92);color:#3a2a14;font:600 12px/1 system-ui,sans-serif;text-decoration:none;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.18)';
      if (needMap) {
        var a = document.createElement('a'); a.target = '_blank'; a.rel = 'noopener'; a.style.cssText = bcss; a.textContent = '📍 Google Haritalar’da aç';
        a.addEventListener('click', function () { var v = info().venue; a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v || ''); });
        a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(info().venue || ''); wrap.appendChild(a);
      }
      if (needCal) {
        var b = document.createElement('button'); b.type = 'button'; b.style.cssText = bcss; b.textContent = '📅 Takvime ekle';
        b.addEventListener('click', function () {
          var o = info(); if (!o.date) { toast('Tarih okunamadı; tarih alanını “14 Haziran 2027 18:00” biçiminde yazın'); return; }
          var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//linkdavet.com//TR', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@linkdavet.com', 'DTSTAMP:' + stamp({ y: 2000, m: 1, d: 1, hh: 0, mi: 0 }), 'DTSTART:' + stamp(o.date), 'DTEND:' + stamp(o.date, 4),
            'SUMMARY:' + o.title.replace(/[,;\n]/g, ' '), 'LOCATION:' + o.venue.replace(/[,;\n]/g, ' '), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
          var url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
          var l = document.createElement('a'); l.href = url; l.download = 'davetiye.ics'; document.body.appendChild(l); l.click(); l.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          toast('Takvim dosyası indirildi');
        });
        wrap.appendChild(b);
      }
      var frs = Array.prototype.slice.call(document.querySelectorAll('iframe[src*="maps.google"], iframe[src*="google.com/maps"]'));
      var fr = null; frs.forEach(function (f) { if (!fr && f.getBoundingClientRect().width > 50 && f.offsetParent) fr = f; });
      if (fr && fr.parentElement) fr.parentElement.insertAdjacentElement('afterend', wrap);
      else { wrap.style.cssText += ';position:fixed;left:50%;transform:translateX(-50%);bottom:28px;z-index:29;margin:0'; document.body.appendChild(wrap); }
    } catch (e) {}
  }

  // ---- Örnek (demo) görünümde tüm davetiyelerde isimler: Selin & Emre ----
  function demoNames() {
    try {
      if (MODE !== 'demo') return;
      var ids = A.titleIds || [];
      if (!ids.length || A.id === 'mumlu-pasta') return;
      var els = ids.map(function (i) { return $(i); });
      if (els.some(function (e) { return !e; })) return;
      var oldA, oldB, nw = ['Selin', 'Emre'];
      if (els.length >= 2) { oldA = (els[0].value || '').trim(); oldB = (els[1].value || '').trim(); }
      else {
        var pr = (els[0].value || '').split(/\s*(?:&|\+|\bve\b)\s*/i); oldA = (pr[0] || '').trim(); oldB = (pr[1] || '').trim();
      }
      if (!oldA || !oldB) return;
      var iniOld = oldA.charAt(0) + '\\s*[&+]\\s*' + oldB.charAt(0), iniNew = 'S & E';
      var scope = $(A.drawer) || document;
      var list = Array.prototype.slice.call(scope.querySelectorAll('input[type=text], input:not([type]), textarea'));
      list.forEach(function (el) {
        if (!el.value) return;
        var v = el.value, n = v;
        n = n.split(oldA).join(nw[0]).split(oldB).join(nw[1]);
        n = n.split(oldA.toLocaleUpperCase('tr-TR')).join(nw[0].toLocaleUpperCase('tr-TR')).split(oldB.toLocaleUpperCase('tr-TR')).join(nw[1].toLocaleUpperCase('tr-TR'));
        if (v.length <= 8) n = n.replace(new RegExp('^' + iniOld + '$', 'i'), iniNew);
        if (n !== v) { el.value = n; fire(el, 'input'); fire(el, 'change'); }
      });
      if (A.applyBtn && $(A.applyBtn)) { try { $(A.applyBtn).click(); } catch (e) {} }
      // bağlanmamış statik "Ad & Ad" başlıkları
      var pairRe = new RegExp('^' + oldA + '\\s*[&+]\\s*' + oldB + '$');
      document.querySelectorAll('h1,h2,h3,h4,p,div,span').forEach(function (el) {
        if (el.children.length > 2 || !pairRe.test((el.textContent || '').replace(/\s+/g, ' ').trim())) return;
        el.childNodes.forEach(function (nd) {
          if (nd.nodeType !== 3) return;
          var t = nd.nodeValue;
          if (t.trim() === oldA) nd.nodeValue = t.replace(oldA, nw[0]);
          else if (t.trim() === oldB) nd.nodeValue = t.replace(oldB, nw[1]);
          else if (pairRe.test(t.replace(/\s+/g, ' ').trim())) nd.nodeValue = t.replace(oldA, nw[0]).replace(oldB, nw[1]);
        });
      });
    } catch (e) {}
  }
  setTimeout(demoNames, 350);
  setTimeout(function () { if (!embedded || true) addActions(); }, 2200);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
