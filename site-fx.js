(function () {
  var doc = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) Örnek kartlarında canlı telefon önizlemesi
  var W = 390, H = 693;
  function mountPreview(card) {
    var box = card.querySelector('span');
    if (!box || box.getAttribute('data-live')) return;
    box.setAttribute('data-live', '1');
    var href = card.getAttribute('href');
    if (!/^ornek\//.test(href)) return;
    box.style.position = 'relative'; box.style.overflow = 'hidden'; box.style.aspectRatio = W + ' / ' + H;
    var wrap = document.createElement('span');
    wrap.style.cssText = 'position:absolute;inset:0;display:block;background:#1B1210;opacity:0;transition:opacity .5s';
    wrap.setAttribute('data-pv', '1');
    var fr = document.createElement('iframe');
    fr.src = href; fr.setAttribute('tabindex', '-1'); fr.setAttribute('aria-hidden', 'true'); fr.title = 'Önizleme';
    fr.style.cssText = 'position:absolute;top:0;left:0;width:' + W + 'px;height:' + H + 'px;border:0;transform-origin:0 0;pointer-events:none;background:#fff';
    wrap.appendChild(fr); box.appendChild(wrap);
    function fit() { var s = box.clientWidth / W; fr.style.transform = 'scale(' + s + ')'; }
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
    fr.addEventListener('load', function () { setTimeout(function () { wrap.style.opacity = '1'; }, 400); });
  }
  var cards = Array.prototype.slice.call(document.querySelectorAll('#temalar a[href]'));
  var conn = navigator.connection || {};
  var heavy = conn.saveData || /2g/.test(conn.effectiveType || '');
  if (!heavy && 'IntersectionObserver' in window) {
    // Yalnızca ekrandaki kartlar canlı yüklenir; ekrandan çıkan kartın önizlemesi kaldırılır (hafıza + hız)
    var mobile = innerWidth < 820, MAXLIVE = mobile ? 2 : 6, live = [], q = [], busy = 0, started = false;
    var unmount = function (card) {
      var box = card.querySelector('span'); if (!box) return;
      var w = box.querySelector('span[data-pv]'); if (w) w.remove();
      box.removeAttribute('data-live'); live = live.filter(function (c) { return c !== card; });
    };
    var mount = function (card) {
      mountPreview(card);
      live.push(card);
      while (live.length > MAXLIVE) unmount(live[0]);
    };
    var next = function () { if (!started) return; while (busy < 1 && q.length) { busy++; var c = q.shift(); if (c.__vis) mount(c); setTimeout(function () { busy--; next(); }, mobile ? 1800 : 1200); } };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var c = e.target; c.__vis = e.isIntersecting;
        if (e.isIntersecting) { if (!c.querySelector('[data-pv]') && q.indexOf(c) < 0) { q.push(c); next(); } }
        else { q = q.filter(function (x) { return x !== c; }); if (c.querySelector('[data-pv]')) unmount(c); }
      });
    }, { rootMargin: mobile ? '0px' : '150px' });
    var go = function () { started = true; cards.forEach(function (c) { io.observe(c); }); };
    // sayfa tamamen yüklendikten sonra, boşta kalınca başla
    var start = function () { (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 1500)); };
    if (document.readyState === 'complete') setTimeout(start, 800); else window.addEventListener('load', function () { setTimeout(start, 800); });
  }

  // 2) Hero telefonunda dönen örnekler
  var screen = document.getElementById('heroScreen');
  if (screen) {
    var D = [
      { g: 'radial-gradient(circle at 30% 24%, rgba(223,196,152,.5), transparent 55%), linear-gradient(180deg,#586B4C,#2D3F2A)', c: '#F7F5EE', a: '#DFC498', l: 'GELİN ARABASI', x: 'Selin', y: 'Emre', t: '19 Haziran 2027 · Antalya', b: '#F7F5EE', bc: '#2D3F2A' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(207,164,76,.5), transparent 55%), linear-gradient(180deg,#3B3A38,#14130F)', c: '#FAF5EE', a: '#CFA44C', l: 'ALTIN KİNTSUGİ', x: 'Selin', y: 'Emre', t: '19 Haziran 2027 · İstanbul', b: '#CFA44C', bc: '#14130F' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(255,255,255,.6), transparent 55%), linear-gradient(180deg,#F4E2DC,#C9B6D6)', c: '#3A2A4A', a: '#7B5BA6', l: 'SÜTUN PERDESİ', x: 'Selin', y: 'Emre', t: '12 Eylül 2027 · Bodrum', b: '#7B5BA6', bc: '#FFFFFF' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(215,180,106,.45), transparent 55%), linear-gradient(180deg,#4A1018,#230508)', c: '#FAF5EE', a: '#D7B46A', l: 'SAKLI HATIRA', x: 'Selin', y: 'Emre', t: '3 Temmuz 2027 · İzmir', b: '#D7B46A', bc: '#230508' },
      { g: 'radial-gradient(circle at 50% 30%, rgba(255,214,224,.5), transparent 55%), linear-gradient(180deg,#8E3A58,#4A1730)', c: '#FFF4F6', a: '#F8CBD8', l: 'SÖZ & NİŞAN', x: 'Selin', y: 'Emre', t: '12 Haziran 2027 · Antalya', b: '#FFF4F6', bc: '#4A1730' }
    ];
    var idx = 0, inner = screen.firstElementChild;
    var paint = function (d) {
      screen.style.background = d.g; screen.style.color = d.c;
      inner.querySelector('[data-k=l]').style.color = d.a; inner.querySelector('[data-k=l]').textContent = d.l;
      inner.querySelector('[data-k=x]').textContent = d.x; inner.querySelector('[data-k=y]').textContent = d.y;
      inner.querySelector('[data-k=amp]').style.color = d.a; inner.querySelector('[data-k=line]').style.background = d.a;
      inner.querySelector('[data-k=t]').textContent = d.t;
      var bt = inner.querySelector('[data-k=btn]'); bt.style.background = d.b; bt.style.color = d.bc;
    };
    var liveOK = !conn.saveData && !/2g/.test(conn.effectiveType || '') && 'IntersectionObserver' in window;
    if (!liveOK) inner.style.display = 'flex';
    var mockTimer = !liveOK && !reduce && setInterval(function () {
      inner.style.opacity = '0'; inner.style.transform = 'translateY(6px)';
      setTimeout(function () { idx = (idx + 1) % D.length; paint(D[idx]); inner.style.opacity = '1'; inner.style.transform = 'none'; }, 450);
    }, 3800);
  
    // Gerçek davetiyeleri sırayla gösteren canlı hero (mock yalnızca yedek)
    if (!conn.saveData && !/2g/.test(conn.effectiveType || '') && 'IntersectionObserver' in window) {
      var H_LIST = ['denizde-tekne'];
      screen.style.position = 'relative';
      var hLayer = document.createElement('div');
      hLayer.style.cssText = 'position:absolute;inset:0;overflow:hidden;border-radius:32px;background:transparent;pointer-events:none';
      screen.appendChild(hLayer);
      var hLi = 0, hCur = null, hTimer = null, hVis = true, hStarted = false;
      var H_W = 390;
      function hMake(name, cb) {
        var sc = screen.clientWidth / H_W, H2 = Math.ceil(screen.clientHeight / sc);
        var f = document.createElement('iframe');
        f.src = 'ornek/' + name + '.html'; f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true'); f.title = 'Davetiye önizlemesi';
        f.style.cssText = 'position:absolute;top:0;left:0;width:' + H_W + 'px;height:' + H2 + 'px;border:0;transform-origin:0 0;transform:scale(' + sc + ');opacity:0;transition:opacity .8s;background:#fff';
        var fired = false, go2 = function () { if (fired) return; fired = true; setTimeout(function () { cb(f); }, 700); };
        f.addEventListener('load', go2); setTimeout(go2, 7000);
        hLayer.appendChild(f);
        return f;
      }
      function hStep() {
        if (!hVis || document.hidden) { hTimer = setTimeout(hStep, 1500); return; }
        var name = H_LIST[hLi % H_LIST.length]; hLi++;
        hMake(name, function (f) {
          f.style.opacity = '1';
          
          var old = hCur; hCur = f;
          if (old) setTimeout(function () { old.remove(); }, 900);
          if (H_LIST.length > 1) hTimer = setTimeout(hStep, 6500);
        });
      }
      new IntersectionObserver(function (es) { hVis = es[0].isIntersecting; }, { threshold: 0.2 }).observe(screen);
      var hBegin = function () { if (hStarted) return; hStarted = true; hStep(); };
      var hKick = function () { setTimeout(function () { (window.requestIdleCallback ? requestIdleCallback(hBegin, { timeout: 2500 }) : hBegin()); }, 600); };
      if (document.readyState === 'complete') hKick(); else window.addEventListener('load', hKick);
    }
  }

  // 3) Ruh haline göre filtre
  var FILTERS = [
    { id: 'all', tr: 'Tümü', en: 'All', de: 'Alle' },
    { id: 'acik', tr: 'Açık ve zarif', en: 'Light & elegant', de: 'Hell & elegant' },
    { id: 'koyu', tr: 'Koyu ve gösterişli', en: 'Dark & dramatic', de: 'Dunkel & dramatisch' },
    { id: 'doga', tr: 'Doğa ve deniz', en: 'Nature & sea', de: 'Natur & Meer' },
    { id: 'nostalji', tr: 'Nostaljik', en: 'Nostalgic', de: 'Nostalgisch' }
  ];
  var TAGS = {
    'yaprak': 'doga', 'muhurlu-zarf': 'acik nostalji', 'davetiye': 'doga', 'nisan': 'nisan', 'sonsuz-iplik': 'acik', 'sakli-hatira': 'koyu',
    'altin-kintsugi': 'koyu', 'sutun-perdesi': 'acik', 'denizde-tekne': 'koyu doga', 'istanbul-bogazi': 'koyu doga', 'mumlu-pasta': 'koyu', 'klasik-kapak': 'acik nostalji', 'gercek-goruntu': 'koyu', 'gazete': 'acik nostalji', 'beyaz-guvercin': 'acik doga', 'kristal-kar': 'koyu', 'cep-saati': 'koyu nostalji', 'kitap': 'nostalji', 'venedik-opera': 'koyu', 'atelier-noir': 'koyu', 'vintage-sinema': 'koyu nostalji', '3d-dugun-pasaportu': 'koyu', 'celestial-yildiz-haritasi': 'koyu', 'kisiye-ozel-tasarim': 'koyu', 'venedik-sarayi': 'koyu', 'vinyl-gala': 'koyu nostalji', 'zumrut-kis-bahcesi': 'koyu doga', 'ege-kiyisi': 'acik doga', 'kraliyet-opera-locasi': 'koyu', 'osmanli-sarayi': 'koyu', 'lumina': 'koyu doga', 'muhur-istanbul-bogazi': 'koyu doga', 'yildiz-yagmuru': 'koyu', 'kintsugi-mermer': 'acik',
    'polaroid-film': 'nostalji', 'haute-couture-dergi': 'acik', 'sanat-galerisi': 'koyu', 'mimari-bilet': 'koyu', 'aydinger-zarf': 'acik nostalji'
  };
  var sec = document.getElementById('temalar');
  if (sec && cards.length) {
    var grid = cards[0].parentNode, bar = document.createElement('div'), cur = 'all', ev = 'dugun';
    var tabs = document.createElement('div'); tabs.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px';
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 4px';
    grid.parentNode.insertBefore(tabs, grid); grid.parentNode.insertBefore(bar, grid);
    var EV = [{ id: 'dugun', tr: 'Düğün', en: 'Wedding', de: 'Hochzeit' }, { id: 'nisan', tr: 'Nişan', en: 'Engagement', de: 'Verlobung' }, { id: 'dogum', tr: 'Doğum günü', en: 'Birthday', de: 'Geburtstag' }];
    var hrefOf = function (a) { return a.getAttribute('href') || ''; };
    cards.forEach(function (a) { a.setAttribute('data-h0', hrefOf(a)); });
    var tagOf = function (a) { var m = /([a-z-]+)\.html/.exec(a.getAttribute('href') || ''); return (m && TAGS[m[1]]) || ''; };
    var lg = function () { return (window.I18N && window.I18N.lang) || 'tr'; };
    var paintTabs = function () {
      tabs.textContent = '';
      EV.forEach(function (f) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = f[lg()];
        var on = f.id === ev;
        b.style.cssText = 'height:42px;padding:0 18px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;border:2px solid ' + (on ? '#2B1B14' : '#EAD3B8') + ';background:' + (on ? '#2B1B14' : '#FFFFFF') + ';color:' + (on ? '#FFFFFF' : '#2B1B14');
        b.addEventListener('click', function () { ev = f.id; cur = 'all'; paintTabs(); paint(); apply(); });
        tabs.appendChild(b);
      });
    };
    var paint = function () {
      bar.style.display = ev === 'nisan' ? 'none' : 'flex';
      bar.textContent = '';
      FILTERS.forEach(function (f) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = f[lg()];
        var on = f.id === cur;
        b.style.cssText = 'height:38px;padding:0 16px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid ' + (on ? '#C93E16' : '#EAD3B8') + ';background:' + (on ? '#C93E16' : '#FFFFFF') + ';color:' + (on ? '#FFFFFF' : '#2B1B14');
        b.addEventListener('click', function () { cur = f.id; paint(); apply(); });
        bar.appendChild(b);
      });
    };
    var apply = function () {
      cards.forEach(function (a) {
        var show = cur === 'all' || (' ' + tagOf(a) + ' ').indexOf(' ' + cur + ' ') >= 0 || (cur === 'all');
        var h0 = a.getAttribute('data-h0'), plain = /(studyo|davetiye)\.html/.test(h0);
        if (h0.indexOf('studyo') >= 0) show = cur === 'all';
        if (ev === 'nisan') { show = !plain && h0.indexOf('mumlu-pasta') < 0; a.setAttribute('href', h0.indexOf('nisan.html') >= 0 ? h0 : h0 + '?tur=nisan'); a.style.order = h0.indexOf('nisan.html') >= 0 ? '-1' : ''; }
        else if (ev === 'dogum') { show = h0.indexOf('mumlu-pasta') >= 0; a.setAttribute('href', h0); a.style.order = ''; }
        else { if (h0.indexOf('nisan.html') >= 0 || h0.indexOf('mumlu-pasta') >= 0) show = false; a.setAttribute('href', h0); a.style.order = ''; }
        a.style.display = show ? '' : 'none';
      });
    };
    paintTabs(); paint(); apply();
    window.FX_RERENDER = function () { paintTabs(); paint(); };
  }

  // 4) Kaydırınca beliren öğeler
  if ('IntersectionObserver' in window && !reduce) {
    doc.classList.add('fx');
    var els = document.querySelectorAll('section h2, #temalar > div > p, #temalar a, #nasil > div > div, #fiyat > div > div > div, #araclar > div > div, details, #siparis > div > div');
    var ro = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }); }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el, i) { el.classList.add('rv'); el.style.transitionDelay = (i % 4) * 70 + 'ms'; ro.observe(el); });
  }
})();
