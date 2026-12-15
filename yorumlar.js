/* Ana sayfa: onaylı müşteri yorumları (sağdan sola akan şerit). Yorum yoksa bölüm gizli kalır. */
(function () {
  var C = window.PLATFORM_CONFIG || {};
  var sec = document.getElementById('yorumlar');
  if (!sec || !C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) return;
  function card(y) {
    var d = document.createElement('div'); d.className = 'yk';
    var st = document.createElement('div'); st.className = 'yk-s';
    var n = Math.max(1, Math.min(5, y.puan | 0)); st.textContent = '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
    var t = document.createElement('p'); t.className = 'yk-t'; t.textContent = '“' + String(y.metin || '') + '”';
    var a = document.createElement('div'); a.className = 'yk-a'; a.textContent = String(y.ad || '');
    d.appendChild(st); d.appendChild(t); d.appendChild(a); return d;
  }
  fetch(C.SUPABASE_URL + '/rest/v1/rpc/yorumlar_listele', {
    method: 'POST',
    headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + C.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: '{}'
  }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
    if (!Array.isArray(list) || !list.length) return;
    var box = document.getElementById('ykTrack'); box.textContent = '';
    if (list.length < 4) { box.className = 'yk-grid'; list.forEach(function (y) { box.appendChild(card(y)); }); sec.hidden = false; return; }
    var reps = Math.max(2, Math.ceil(10 / list.length));
    var half = document.createElement('div'); half.className = 'yk-half';
    for (var i = 0; i < reps; i++) list.forEach(function (y) { half.appendChild(card(y)); });
    var clone = half.cloneNode(true); clone.setAttribute('aria-hidden', 'true');
    box.className = 'yk-marquee'; box.appendChild(half); box.appendChild(clone);
    box.style.setProperty('--ykd', Math.max(30, reps * list.length * 6) + 's');
    sec.hidden = false;
  }).catch(function () {});
})();
