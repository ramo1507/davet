(function () {
  var doc = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) Örnek kartlarında canlı telefon önizlemesi
  var W = 390, H = 560;
  function mountPreview(card) {
    var box = card.querySelector('span');
    if (!box || box.getAttribute('data-live')) return;
    box.setAttribute('data-live', '1');
    var href = card.getAttribute('href');
    box.style.position = 'relative'; box.style.overflow = 'hidden'; box.style.aspectRatio = W + ' / ' + H;
    var wrap = document.createElement('span');
    wrap.style.cssText = 'position:absolute;inset:0;display:block;background:#1B1210;opacity:0;transition:opacity .5s';
    var fr = document.createElement('iframe');
    fr.src = href; fr.setAttribute('tabindex', '-1'); fr.setAttribute('aria-hidden', 'true'); fr.title = 'Önizleme';
    fr.style.cssText = 'position:absolute;top:0;left:0;width:' + W + 'px;height:' + H + 'px;border:0;transform-origin:0 0;pointer-events:none;background:#fff';
    wrap.appendChild(fr); box.appendChild(wrap);
    function fit() { var s = box.clientWidth / W; fr.style.transform = 'scale(' + s + ')'; }
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
    fr.addEventListener('load', function () { setTimeout(function () { wrap.style.opacity = '1'; }, 400); });
  }
  var cards = Array.prototype.slice.call(document.querySelectorAll('#temalar a[href]'));
  if ('IntersectionObserver' in window) {
    var q = [], busy = 0;
    var next = function () { while (busy < 2 && q.length) { busy++; var c = q.shift(); mountPreview(c); setTimeout(function () { busy--; next(); }, 1200); } };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); q.push(e.target); next(); } }); }, { rootMargin: '200px' });
    cards.forEach(function (c) { io.observe(c); });
  }

  // 2) Hero telefonunda dönen örnekler
  var screen = document.getElementById('heroScreen');
  if (screen) {
    var D = [
      { g: 'radial-gradient(circle at 30% 24%, rgba(223,196,152,.5), transparent 55%), linear-gradient(180deg,#586B4C,#2D3F2A)', c: '#F7F5EE', a: '#DFC498', l: 'GELİN ARABASI', x: 'Selin', y: 'Mert', t: '19 Haziran 2027 · Antalya', b: '#F7F5EE', bc: '#2D3F2A' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(207,164,76,.5), transparent 55%), linear-gradient(180deg,#3B3A38,#14130F)', c: '#FAF5EE', a: '#CFA44C', l: 'ALTIN KİNTSUGİ', x: 'Zeynep', y: 'Kerem', t: '19 Haziran 2027 · İstanbul', b: '#CFA44C', bc: '#14130F' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(255,255,255,.6), transparent 55%), linear-gradient(180deg,#F4E2DC,#C9B6D6)', c: '#3A2A4A', a: '#7B5BA6', l: 'SÜTUN PERDESİ', x: 'Alara', y: 'Mert', t: '12 Eylül 2027 · Bodrum', b: '#7B5BA6', bc: '#FFFFFF' },
      { g: 'radial-gradient(circle at 50% 28%, rgba(215,180,106,.45), transparent 55%), linear-gradient(180deg,#4A1018,#230508)', c: '#FAF5EE', a: '#D7B46A', l: 'SAKLI HATIRA', x: 'Elif', y: 'Deniz', t: '3 Temmuz 2027 · İzmir', b: '#D7B46A', bc: '#230508' },
      { g: 'radial-gradient(circle at 50% 30%, rgba(255,214,224,.5), transparent 55%), linear-gradient(180deg,#8E3A58,#4A1730)', c: '#FFF4F6', a: '#F8CBD8', l: 'SÖZ & NİŞAN', x: 'Ece', y: 'Kaan', t: '12 Haziran 2027 · Antalya', b: '#FFF4F6', bc: '#4A1730' }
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
    if (!reduce) setInterval(function () {
      inner.style.opacity = '0'; inner.style.transform = 'translateY(6px)';
      setTimeout(function () { idx = (idx + 1) % D.length; paint(D[idx]); inner.style.opacity = '1'; inner.style.transform = 'none'; }, 450);
    }, 3800);
  }

  // 4) Kaydırınca beliren öğeler
  if ('IntersectionObserver' in window && !reduce) {
    doc.classList.add('fx');
    var els = document.querySelectorAll('section h2, #temalar > div > p, #temalar a, #nasil > div > div, #fiyat > div > div > div, #araclar > div > div, details, #siparis > div > div');
    var ro = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }); }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el, i) { el.classList.add('rv'); el.style.transitionDelay = (i % 4) * 70 + 'ms'; ro.observe(el); });
  }
})();
