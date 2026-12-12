// Supabase üyelik: ad soyad + e-posta + şifre (ve isteğe bağlı giriş linki). Bağımlılık yok.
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
    return { access_token: at, refresh_token: rt, expires_at: j.exp || 0, email: j.email || (prev && prev.email) || '', user_id: j.sub || '', name: (j.user_metadata && (j.user_metadata.full_name || j.user_metadata.name)) || (prev && prev.name) || '' };
  }

  // E-postadaki giriş linkine tıklanınca adres çubuğunda #access_token=... gelir
  function consumeHash() {
    if (location.hash.indexOf('access_token=') < 0) return;
    const q = new URLSearchParams(location.hash.slice(1));
    const at = q.get('access_token'), rt = q.get('refresh_token');
    if (at && rt) save(fromTokens(at, rt));
    if (q.get('type') === 'recovery') { try { sessionStorage.setItem('davet_sifre_yenile', '1'); } catch (e) {} }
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

  function trErr(m, code) {
    m = String(m || '');
    if (/invalid login/i.test(m)) return 'E-posta veya şifre hatalı.';
    if (/already registered|already exists/i.test(m)) return 'Bu e-posta ile zaten üyelik var. Giriş yapabilir veya “Şifremi unuttum”u kullanabilirsin.';
    if (/not confirmed/i.test(m)) return 'E-postanı henüz doğrulamadın. Mailindeki doğrulama linkine tıkla.';
    if (/password.*(short|least|weak)|at least/i.test(m)) return 'Şifre en az 8 karakter olmalı.';
    if (/rate limit|too many|seconds/i.test(m)) return 'Çok sık denendi. Lütfen biraz bekleyip tekrar dene.';
    if (/valid email|invalid email/i.test(m)) return 'Geçerli bir e-posta adresi yaz.';
    return m || ('Bir hata oluştu (' + code + ')');
  }
  async function call(path, body, method) {
    const r = await fetch(URL_ + path, { method: method || 'POST', headers: Object.assign({ apikey: KEY, 'Content-Type': 'application/json' }, method === 'PUT' ? { Authorization: 'Bearer ' + ((load() || {}).access_token || KEY) } : {}), body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(trErr(j.msg || j.message || j.error_description || j.error, r.status));
    return j;
  }
  async function signUp(name, email, password, redirectTo) {
    const j = await call('/auth/v1/signup?redirect_to=' + encodeURIComponent(redirectTo || location.href.split('#')[0]), { email: email, password: password, data: { full_name: name } });
    if (j.access_token && j.refresh_token) { save(fromTokens(j.access_token, j.refresh_token)); return { session: true }; }
    // e-posta doğrulaması açıksa oturum gelmez; Supabase mevcut e-postada boş identities döner
    if (j.user && Array.isArray(j.user.identities) && j.user.identities.length === 0) throw new Error(trErr('already registered'));
    return { session: false };
  }
  async function signIn(email, password) {
    const j = await call('/auth/v1/token?grant_type=password', { email: email, password: password });
    save(fromTokens(j.access_token, j.refresh_token));
  }
  async function recover(email, redirectTo) {
    await call('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirectTo || location.href.split('#')[0]), { email: email });
  }
  async function setPassword(password) {
    await session();
    const j = await call('/auth/v1/user', { password: password }, 'PUT');
    try { sessionStorage.removeItem('davet_sifre_yenile'); } catch (e) {}
    return j;
  }

  /* Ortak giriş / üyelik formu. box: kapsayıcı, opts: { dark, redirectTo, onDone(), onMsg(text, isErr) } */
  function mountForm(box, opts) {
    opts = opts || {};
    const dark = !!opts.dark;
    const C1 = dark ? { bg: '#2a211c', bd: '#4a3f37', fg: '#fff', mut: '#bfae9c', acc: '#EAD39C', btn: 'linear-gradient(135deg,#EAD39C,#C5A059)', bt: '#1c1410', err: '#ff9b9b' }
                    : { bg: '#fff', bd: '#EAD3B8', fg: '#2B1B14', mut: '#6B5B52', acc: '#C93E16', btn: '#C93E16', bt: '#fff', err: '#9B2C2C' };
    let mode = 'in';
    box.textContent = '';
    const mk = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
    const inCss = 'width:100%;box-sizing:border-box;padding:11px 13px;border-radius:10px;border:1px solid ' + C1.bd + ';background:' + C1.bg + ';color:' + C1.fg + ';font:inherit;font-size:14px;margin-top:8px';
    const btnCss = 'width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;background:' + C1.btn + ';color:' + C1.bt;
    const linkCss = 'background:none;border:0;padding:0;color:' + C1.acc + ';font:inherit;font-size:12px;cursor:pointer;text-decoration:underline';
    const tabs = mk('div', 'display:flex;gap:6px;margin-top:12px');
    const form = mk('form', ''); form.noValidate = true;
    const name = mk('input', inCss); name.type = 'text'; name.placeholder = 'Ad soyad'; name.autocomplete = 'name';
    const email = mk('input', inCss); email.type = 'email'; email.placeholder = 'E-posta adresin'; email.autocomplete = 'email';
    const pass = mk('input', inCss); pass.type = 'password'; pass.placeholder = 'Şifre'; pass.autocomplete = 'current-password';
    const go = mk('button', btnCss); go.type = 'submit';
    const msg = mk('p', 'font-size:12px;line-height:1.5;margin:10px 0 0;color:' + C1.mut);
    const extra = mk('div', 'margin-top:10px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap');
    const forgot = mk('button', linkCss, 'Şifremi unuttum'); forgot.type = 'button';
    const magic = mk('button', linkCss, 'Giriş linki gönder'); magic.type = 'button';
    extra.appendChild(forgot); extra.appendChild(magic);
    form.appendChild(name); form.appendChild(email); form.appendChild(pass); form.appendChild(go); form.appendChild(extra); form.appendChild(msg);
    function say(t, isErr) { msg.textContent = t; msg.style.color = isErr ? C1.err : C1.mut; if (opts.onMsg) opts.onMsg(t, !!isErr); }
    function tabBtn(id, label) {
      const b = mk('button', 'flex:1;padding:9px;border-radius:10px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;border:1px solid ' + (mode === id ? C1.acc : C1.bd) + ';background:' + (mode === id ? C1.acc : 'transparent') + ';color:' + (mode === id ? (dark ? '#1c1410' : '#fff') : C1.fg), label);
      b.type = 'button'; b.onclick = () => { mode = id; draw(); }; return b;
    }
    function draw() {
      tabs.textContent = ''; tabs.appendChild(tabBtn('in', 'Giriş yap')); tabs.appendChild(tabBtn('up', 'Üye ol'));
      name.style.display = mode === 'up' ? '' : 'none';
      pass.autocomplete = mode === 'up' ? 'new-password' : 'current-password';
      pass.placeholder = mode === 'up' ? 'Şifre oluştur (en az 8 karakter)' : 'Şifre';
      go.textContent = mode === 'up' ? 'Üye ol' : 'Giriş yap';
      forgot.style.display = mode === 'in' ? '' : 'none';
      say('');
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const em = email.value.trim(), pw = pass.value, nm = name.value.trim();
      if (mode === 'up' && nm.length < 2) { say('Ad soyadını yaz.', true); return; }
      if (!/^\S+@\S+\.\S+$/.test(em)) { say('Geçerli bir e-posta adresi yaz.', true); return; }
      if (mode === 'up' && pw.length < 8) { say('Şifre en az 8 karakter olmalı.', true); return; }
      if (mode === 'in' && !pw) { say('Şifreni yaz.', true); return; }
      go.disabled = true;
      try {
        if (mode === 'up') {
          const r = await signUp(nm, em, pw, opts.redirectTo);
          if (r.session) { say('Üyelik oluşturuldu.'); if (opts.onDone) opts.onDone(); }
          else { say(em + ' adresine doğrulama linki gönderdik. Linke tıkla, sonra “Giriş yap”tan şifrenle gir.'); mode = 'in'; tabs.textContent = ''; tabs.appendChild(tabBtn('in', 'Giriş yap')); tabs.appendChild(tabBtn('up', 'Üye ol')); name.style.display = 'none'; go.textContent = 'Giriş yap'; forgot.style.display = ''; }
        } else { await signIn(em, pw); say('Giriş yapıldı.'); if (opts.onDone) opts.onDone(); }
      } catch (er) { say(er.message || String(er), true); }
      go.disabled = false;
    });
    forgot.onclick = async () => {
      const em = email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(em)) { say('Önce e-posta adresini yaz, sonra “Şifremi unuttum”a bas.', true); return; }
      try { await recover(em, opts.redirectTo); say(em + ' adresine şifre yenileme linki gönderildi.'); } catch (er) { say(er.message || String(er), true); }
    };
    magic.onclick = async () => {
      const em = email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(em)) { say('Önce e-posta adresini yaz.', true); return; }
      try { await sendLink(em, opts.redirectTo || location.href.split('#')[0]); say(em + ' adresine giriş linki gönderildi. Linke tıkla.'); if (opts.onLink) opts.onLink(); } catch (er) { say(er.message || String(er), true); }
    };
    box.appendChild(tabs); box.appendChild(form); draw();
  }

  async function headers(extra) {
    const s = await session();
    return Object.assign({ apikey: KEY, Authorization: 'Bearer ' + (s ? s.access_token : KEY) }, extra || {});
  }

  function signOut() { save(null); }
  function onChange(fn) { window.addEventListener('storage', (e) => { if (e.key === SK) fn(); }); }

  consumeHash();
  window.Auth = { ready: ready, url: URL_, key: KEY, session: session, sendLink: sendLink, signUp: signUp, signIn: signIn, recover: recover, setPassword: setPassword, mountForm: mountForm, headers: headers, signOut: signOut, onChange: onChange };
})();
