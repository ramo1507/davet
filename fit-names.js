/* Uzun isimler ekrana sığmazsa yazı boyutunu küçültür (büyük başlıklar için). */
(function () {
  var timer = null, running = false;
  function textOnly(el) {
    for (var i = 0; i < el.childNodes.length; i++) if (el.childNodes[i].nodeType === 1) return false;
    return (el.textContent || '').trim().length > 0;
  }
  function frameWidth(el) {
    var p = el.parentElement;
    while (p && p !== document.documentElement) {
      var c = getComputedStyle(p);
      if (/(hidden|clip|auto|scroll)/.test(c.overflowX) && p.clientWidth > 240) {
        return (p.clientWidth - (parseFloat(c.paddingLeft) || 0) - (parseFloat(c.paddingRight) || 0)) * 0.9;
      }
      p = p.parentElement;
    }
    return document.documentElement.clientWidth * 0.9;
  }
  function run() {
    if (running) return; running = true;
    try {
      var els = document.body.querySelectorAll('h1,h2,h3,h4,p,span,div');
      var list = [];
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (!textOnly(el) || /^(SCRIPT|STYLE)$/.test(el.tagName)) continue;
        if (el.closest('#dvModal')) continue;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.display === 'inline') continue;
        var base = el.getAttribute('data-fit0');
        if (base === null) { if (parseFloat(cs.fontSize) < 26) continue; base = el.style.fontSize || ''; el.setAttribute('data-fit0', base); }
        list.push([el, base]);
      }
      list.forEach(function (x) { if (x[1]) x[0].style.fontSize = x[1]; else x[0].style.removeProperty('font-size'); });
      list.forEach(function (x) {
        var el = x[0], avail = frameWidth(el);
        if (!avail) return;
        var cs = getComputedStyle(el);
        var r = document.createRange(); r.selectNodeContents(el);
        var w = r.getBoundingClientRect().width;
        if (w > avail + 0.5 && avail > 0) {
          var size = parseFloat(cs.fontSize), ns = Math.max(size * 0.45, Math.floor(size * (avail / w) * 0.97));
          el.style.setProperty('font-size', ns + 'px', 'important');
        }
      });
    } catch (e) {}
    running = false;
  }
  function soon() { clearTimeout(timer); timer = setTimeout(run, 120); }
  function start() {
    run();
    try { new MutationObserver(soon).observe(document.body, { childList: true, characterData: true, subtree: true }); } catch (e) {}
    window.addEventListener('resize', soon); window.addEventListener('load', soon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
    document.addEventListener('input', soon, true); document.addEventListener('click', function () { setTimeout(soon, 400); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
