/* Varsayılan davetiye müziği: ilk dokunuşta başlar, sağ alttaki düğmeyle kapatılır.
   Müşteri kendi şarkısını yüklediyse çalmaz. */
(function () {
  if (window.self !== window.top && !/[?&]fr=1/.test(location.search)) return; // vitrin önizlemeleri sessiz
  var me = document.currentScript && document.currentScript.src || '';
  var src = me ? me.replace(/[^\/]*$/, '') + 'assets/dugun-muzigi.mp3' : '../assets/dugun-muzigi.mp3';
  var audio = null, on = true, started = false, btn = null;
  try { on = localStorage.getItem('davet_muzik') !== 'kapali'; } catch (e) {}
  function hasOwn() { return !!window.DAVET_HAS_SONG; }
  function paint() { if (!btn) return; btn.textContent = (audio && !audio.paused) ? '♪' : '♪̸'; btn.style.opacity = (audio && !audio.paused) ? '1' : '.65'; btn.setAttribute('aria-label', (audio && !audio.paused) ? 'Müziği kapat' : 'Müziği aç'); }
  function ensure() { if (!audio) { audio = new Audio(src); audio.loop = true; audio.volume = 0.6; audio.preload = 'auto'; audio.addEventListener('play', paint); audio.addEventListener('pause', paint); } return audio; }
  function play() { if (hasOwn()) return; var a = ensure(); var p = a.play(); if (p && p.catch) p.catch(function () {}); }
  function build() {
    if (btn || document.getElementById('dvMusicBtn')) return;
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'dvMusicBtn';
    btn.style.cssText = 'position:fixed;right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:2147482000;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(20,16,14,.72);color:#F3D792;font:700 20px system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(6px);box-shadow:0 6px 18px rgba(0,0,0,.35);padding:0;line-height:1';
    btn.addEventListener('click', function (e) {
      e.stopPropagation(); started = true;
      var a = ensure();
      if (a.paused) { on = true; play(); } else { on = false; a.pause(); }
      try { localStorage.setItem('davet_muzik', on ? 'acik' : 'kapali'); } catch (er) {}
      paint();
    });
    document.body.appendChild(btn); paint();
    function first() { if (started) return; started = true; if (on) play(); detach(); }
    function detach() { ['pointerdown', 'touchend', 'keydown'].forEach(function (n) { document.removeEventListener(n, first, true); }); }
    ['pointerdown', 'touchend', 'keydown'].forEach(function (n) { document.addEventListener(n, first, true); });
  }
  window.addEventListener('davet-song', function () { if (audio) audio.pause(); if (btn) btn.style.display = 'none'; });
  document.addEventListener('visibilitychange', function () { if (document.hidden && audio) audio.pause(); else if (!document.hidden && audio && on && started && !hasOwn()) play(); });
  function init() { setTimeout(function () { if (hasOwn()) return; build(); }, 600); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
