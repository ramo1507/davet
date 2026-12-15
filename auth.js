// Supabase üyelik: şifresiz — e-postaya gelen kod ya da giriş linki. Oturum çıkış yapılana kadar açık kalır. Bağımlılık yok.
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
    history.replaceState(null, '', location.pathname + location.search);
  }

  let refreshing = null;
  async function refresh(s) {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const r = await fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        // Yalnızca yenileme anahtarı gerçekten geçersizse çıkış yaptır; ağ/sunucu hatasında oturumu koru
        if (r.status === 400 || r.status === 401 || r.status === 403) {
          const cur = load();
          if (cur && cur.refresh_token !== s.refresh_token) return cur; // başka sekme zaten yeniledi
          save(null); return null;
        }
        if (!r.ok) return s;
        const d = await r.json();
        const ns = fromTokens(d.access_token, d.refresh_token, s);
        save(ns);
        return ns;
      } catch (e) { return s; } finally { setTimeout(() => { refreshing = null; }, 0); }
    })();
    return refreshing;
  }

  async function session() {
    let s = load();
    if (!s) return null;
    if (s.expires_at && s.expires_at * 1000 < Date.now() + 60000) s = await refresh(s);
    return s;
  }
  // Açık sayfada oturumu arka planda taze tut (tarayıcı kapanıp açılsa da refresh anahtarıyla devam eder)
  setInterval(() => { if (!document.hidden && load()) session(); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && load()) session(); });

  function trErr(m, code) {
    m = String(m || '');
    if (/rate limit|too many|seconds|after \d+/i.test(m)) return 'Çok sık denendi. Bir dakika bekleyip tekrar dene.';
    if (/valid email|invalid email|unable to validate email/i.test(m)) return 'Geçerli bir e-posta adresi yaz.';
    if (/expired|invalid.*(token|otp|code)|token.*(invalid|expired)|otp/i.test(m)) return 'Kod hatalı ya da süresi dolmuş. Yeni kod isteyebilirsin.';
    if (/signups? not allowed|disabled/i.test(m)) return 'Yeni üyelik şu an kapalı.';
    if (/error sending|smtp|sending.*email/i.test(m)) return 'E-posta gönderilemedi. Birkaç dakika sonra tekrar dene.';
    return m || ('Bir hata oluştu (' + code + ')');
  }
  async function call(path, body) {
    const r = await fetch(URL_ + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(trErr(j.msg || j.message || j.error_description || j.error, r.status));
    return j;
  }
  // E-postaya giriş kodu (ve aynı mailde giriş linki) gönder. İlk girişte üyelik otomatik açılır.
  async function sendCode(email, name, redirectTo) {
    const body = { email: email, create_user: true };
    if (name) body.data = { full_name: name };
    await call('/auth/v1/otp?redirect_to=' + encodeURIComponent(redirectTo || location.href.split('#')[0]), body);
  }
  async function verifyCode(email, token) {
    let last;
    for (const type of ['email', 'magiclink', 'signup']) {
      try {
        const j = await call('/auth/v1/verify', { type: type, email: email, token: token });
        if (j.access_token && j.refresh_token) { save(fromTokens(j.access_token, j.refresh_token)); return; }
      } catch (e) { last = e; }
    }
    throw last || new Error('Kod doğrulanamadı.');
  }
  const sendLink = (email, redirectTo) => sendCode(email, '', redirectTo);

  /* Ortak giriş formu. box: kapsayıcı, opts: { dark, redirectTo, onDone(), onMsg(text, isErr) } */
  // Giriş sonrası ad soyadı üyelik bilgisine yaz (eski üyelerde eksikse de tamamlanır)
  async function saveName() {
    let nm = ''; try { nm = sessionStorage.getItem('ld_ad') || ''; } catch (e) {}
    if (!nm) return;
    try {
      const s = await session(); if (!s) return;
      if (s.name === nm) { sessionStorage.removeItem('ld_ad'); return; }
      const r = await fetch(URL_ + '/auth/v1/user', { method: 'PUT', headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { full_name: nm } }) });
      if (r.ok) sessionStorage.removeItem('ld_ad');
    } catch (e) {}
  }
  function mountForm(box, opts) {
    opts = opts || {};
    const dark = !!opts.dark;
    const C1 = dark ? { bg: '#2a211c', bd: '#4a3f37', fg: '#fff', mut: '#bfae9c', acc: '#EAD39C', btn: 'linear-gradient(135deg,#EAD39C,#C5A059)', bt: '#1c1410', err: '#ff9b9b' }
                    : { bg: '#fff', bd: '#EAD3B8', fg: '#2B1B14', mut: '#6B5B52', acc: '#C93E16', btn: '#C93E16', bt: '#fff', err: '#9B2C2C' };
    box.textContent = '';
    const mk = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
    const inCss = 'width:100%;box-sizing:border-box;padding:11px 13px;border-radius:10px;border:1px solid ' + C1.bd + ';background:' + C1.bg + ';color:' + C1.fg + ';font:inherit;font-size:14px;margin-top:8px';
    const btnCss = 'width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;background:' + C1.btn + ';color:' + C1.bt;
    const linkCss = 'background:none;border:0;padding:0;color:' + C1.acc + ';font:inherit;font-size:12px;cursor:pointer;text-decoration:underline';
    const form = mk('form', ''); form.noValidate = true;
    const intro = mk('p', 'font-size:12px;line-height:1.5;margin:0;color:' + C1.mut, 'Şifre yok. E-postana bir giriş kodu göndeririz; ilk girişte üyeliğin otomatik oluşur.');
    const name = mk('input', inCss); name.type = 'text'; name.placeholder = 'Ad ve soyadın'; name.autocomplete = 'name';
    const email = mk('input', inCss); email.type = 'email'; email.placeholder = 'E-posta adresin'; email.autocomplete = 'email';
    const code = mk('input', inCss + ';letter-spacing:.3em;text-align:center;font-size:18px'); code.type = 'text'; code.inputMode = 'numeric'; code.autocomplete = 'one-time-code'; code.maxLength = 10; code.placeholder = 'Giriş kodu'; code.style.display = 'none';
    const go = mk('button', btnCss, 'Giriş kodu gönder'); go.type = 'submit';
    const msg = mk('p', 'font-size:12px;line-height:1.5;margin:10px 0 0;color:' + C1.mut);
    const extra = mk('div', 'margin-top:10px;display:none;justify-content:space-between;gap:8px;flex-wrap:wrap');
    const again = mk('button', linkCss, 'Kodu tekrar gönder'); again.type = 'button';
    const change = mk('button', linkCss, 'E-postayı değiştir'); change.type = 'button';
    extra.appendChild(again); extra.appendChild(change);
    form.appendChild(intro); form.appendChild(name); form.appendChild(email); form.appendChild(code); form.appendChild(go);
    const kv = mk('p', 'font-size:11px;line-height:1.5;margin:8px 0 0;color:' + C1.mut, ''); const base = location.pathname.indexOf('/ornek/') >= 0 ? '../' : '';
    kv.innerHTML = 'Devam ederek <a href="' + base + 'gizlilik-kvkk.html" target="_blank" style="color:inherit">Gizlilik ve KVKK</a> ile <a href="' + base + 'kullanim-kosullari.html" target="_blank" style="color:inherit">Kullanım Koşulları</a>’nı kabul etmiş olursun.';
    form.appendChild(kv); form.appendChild(extra); form.appendChild(msg);
    let step = 'mail', poll = null;
    function say(t, isErr) { msg.textContent = t; msg.style.color = isErr ? C1.err : C1.mut; if (opts.onMsg) opts.onMsg(t, !!isErr); }
    function finish() { saveName(); if (poll) { clearInterval(poll); poll = null; } say('Giriş yapıldı.'); if (opts.onDone) opts.onDone(); }
    function toCode() {
      step = 'code'; name.style.display = 'none'; email.disabled = true; code.style.display = ''; go.textContent = 'Giriş yap'; extra.style.display = 'flex'; code.focus();
      // Maildeki linke başka sekmede tıklanırsa oturum burada da açılır
      if (poll) clearInterval(poll);
      poll = setInterval(async () => { if (await session()) finish(); }, 2000);
    }
    function toMail() { step = 'mail'; name.style.display = ''; email.disabled = false; code.style.display = 'none'; code.value = ''; go.textContent = 'Giriş kodu gönder'; extra.style.display = 'none'; if (poll) { clearInterval(poll); poll = null; } say(''); }
    async function send() {
      const em = email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(em)) { say('Geçerli bir e-posta adresi yaz.', true); return false; }
      const nm = name.value.trim().replace(/\s+/g, ' ');
      if (nm.split(' ').length < 2 || nm.length < 4) { say('Ad ve soyadını yaz. E-postada sana adınla hitap edeceğiz.', true); return false; }
      try { sessionStorage.setItem('ld_ad', nm); } catch (e0) {}
      try { await sendCode(em, nm, opts.redirectTo); say(em + ' adresine giriş kodu gönderdik. Kodu yaz ya da maildeki linke tıkla.'); return true; }
      catch (er) { say(er.message || String(er), true); return false; }
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); go.disabled = true;
      if (step === 'mail') { if (await send()) toCode(); }
      else {
        const t = code.value.replace(/\s+/g, '');
        if (t.length < 6) say('Mailindeki giriş kodunu yaz.', true);
        else { try { await verifyCode(email.value.trim(), t); finish(); } catch (er) { say(er.message || String(er), true); } }
      }
      go.disabled = false;
    });
    again.onclick = async () => { again.disabled = true; await send(); setTimeout(() => { again.disabled = false; }, 30000); };
    change.onclick = toMail;
    box.appendChild(form);
  }

  async function headers(extra) {
    const s = await session();
    return Object.assign({ apikey: KEY, Authorization: 'Bearer ' + (s ? s.access_token : KEY) }, extra || {});
  }

  function signOut() { save(null); }
  function onChange(fn) { window.addEventListener('storage', (e) => { if (e.key === SK) fn(); }); }

  consumeHash();
  window.Auth = { ready: ready, url: URL_, key: KEY, session: session, sendCode: sendCode, verifyCode: verifyCode, sendLink: sendLink, mountForm: mountForm, headers: headers, signOut: signOut, onChange: onChange };
})();
