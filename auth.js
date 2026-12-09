// Supabase e-posta ile giriş (şifresiz giriş linki). Bağımlılık yok.
(function () {
  const C = window.PLATFORM_CONFIG || {};
  const URL_ = (C.SUPABASE_URL || '').replace(/\/$/, '');
  const KEY = C.SUPABASE_ANON_KEY || '';
  const ready = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(URL_) && KEY.length > 20;
  const SK = 'davetiye_oturum';

  function load() { try { return JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { return null; } }
  function save(s) { try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) {} }
  function parseJwt(t) {
    try {
      const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch (e) { return {}; }
  }
  function fromTokens(at, rt, prev) {
    const j = parseJwt(at);
    return { access_token: at, refresh_token: rt, expires_at: j.exp || 0, email: j.email || (prev && prev.email) || '', user_id: j.sub || '' };
  }

  // E-postadaki giriş linkine tıklanınca adres çubuğunda #access_token=... gelir
  function consumeHash() {
    if (location.hash.indexOf('access_token=') < 0) return;
    const q = new URLSearchParams(location.hash.slice(1));
    const at = q.get('access_token'), rt = q.get('refresh_token');
    if (at && rt) save(fromTokens(at, rt));
    history.replaceState(null, '', location.pathname + location.search);
  }

  async function refresh(s) {
    try {
      const r = await fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      if (!r.ok) { save(null); return null; }
      const d = await r.json();
      const ns = fromTokens(d.access_token, d.refresh_token, s);
      save(ns);
      return ns;
    } catch (e) { return s; }
  }

  async function session() {
    let s = load();
    if (!s) return null;
    if (s.expires_at && s.expires_at * 1000 < Date.now() + 60000) s = await refresh(s);
    return s;
  }

  async function sendLink(email, redirectTo) {
    const r = await fetch(URL_ + '/auth/v1/otp?redirect_to=' + encodeURIComponent(redirectTo), {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, create_user: true })
    });
    if (!r.ok) {
      let m = '';
      try { const j = await r.json(); m = j.msg || j.message || j.error_description || ''; } catch (e) {}
      throw new Error(m || ('auth:' + r.status));
    }
  }

  async function headers(extra) {
    const s = await session();
    return Object.assign({ apikey: KEY, Authorization: 'Bearer ' + (s ? s.access_token : KEY) }, extra || {});
  }

  function signOut() { save(null); }
  function onChange(fn) { window.addEventListener('storage', (e) => { if (e.key === SK) fn(); }); }

  consumeHash();
  window.Auth = { ready: ready, url: URL_, key: KEY, session: session, sendLink: sendLink, headers: headers, signOut: signOut, onChange: onChange };
})();
