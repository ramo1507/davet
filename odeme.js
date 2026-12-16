/* Linkdavet — IBAN ödeme paneli (davet-core.js dışındaki sayfalar için, ör. Kuşbakışı) */
(function () {
  var A = window.Auth, C = window.PLATFORM_CONFIG || {}, SB = C.SUPABASE_URL;
  var timer = null;
  async function rpc(fn, args) {
    var r = await fetch(SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: await A.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(args || {}) });
    if (!r.ok) { var m = ''; try { m = (await r.json()).message || ''; } catch (e) {} throw new Error(m || ('rpc:' + r.status)); }
    var t = await r.text(); return t ? JSON.parse(t) : null;
  }
  function durdur() { if (timer) { clearInterval(timer); timer = null; } }
  // Yayın kodu seçimi: 'ACIK' | 'HAK' | null (ödeme gerekli)
  async function kod() {
    var h = null;
    try { h = await rpc('hak_durumu', {}); } catch (e) { h = null; }
    if (!h || h.kodsuz === 'evet') return { kod: 'ACIK', h: h };
    if (h.kalan > 0) return { kod: 'HAK', h: h };
    return { kod: null, h: h };
  }
  function goster(box, o) {
    o = o || {};
    var O = C.ODEME || {};
    box.hidden = false; box.textContent = '';
    box.style.cssText = 'margin-top:12px;border:1px solid #4a3f37;border-radius:12px;padding:14px;background:#241c18;font-size:13px;line-height:1.55;color:#d8cbbd';
    var mk = function (tag, css, text) { var n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
    var ok = !/^\[/.test(O.IBAN || '[');
    box.appendChild(mk('div', 'font-weight:700;font-size:14px;color:#EAD39C', 'Ödeme: ' + (o.fiyat || O.FIYAT || '699 TL (KDV dahil)')));
    box.appendChild(mk('div', 'margin-top:6px', 'Davetiyeni yayınlamak için aşağıdaki hesaba havale / EFT yap.'));
    var ib = mk('div', 'margin-top:8px;padding:10px;border-radius:8px;background:#1c1613;border:1px dashed #4a3f37;word-break:break-all');
    ib.appendChild(mk('div', 'color:#bfae9c;font-size:11px', 'IBAN'));
    ib.appendChild(mk('div', 'font-weight:700;color:#fff;font-size:14px', ok ? O.IBAN : 'IBAN bilgisi yakında eklenecek'));
    ib.appendChild(mk('div', 'color:#bfae9c;font-size:11px;margin-top:6px', 'Hesap sahibi'));
    ib.appendChild(mk('div', 'color:#fff', ok ? O.SAHIP : '—'));
    box.appendChild(ib);
    if (ok) {
      var cp = mk('button', 'margin-top:8px;background:none;border:1px solid #4a3f37;border-radius:8px;color:#EAD39C;padding:7px 12px;cursor:pointer;font-size:12px', 'IBAN’ı kopyala'); cp.type = 'button';
      cp.onclick = async function () { try { await navigator.clipboard.writeText(String(O.IBAN).replace(/\s+/g, '')); cp.textContent = 'Kopyalandı'; } catch (e) { cp.textContent = 'Kopyalanamadı'; } };
      box.appendChild(cp);
    }

      var KR = (O.KART || {}), kp = String((o.fiyat || O.FIYAT) || '').replace(/[^0-9]/g, ''), klink = KR[kp];
      if (klink && /^https:\/\/www\.shopier\.com\//.test(klink)) {
        box.appendChild(mk('div', 'margin-top:12px;color:#bfae9c;font-size:12px;text-align:center', 'veya'));
        var ka = mk('a', 'display:block;margin-top:8px;text-align:center;padding:12px;border-radius:10px;font-weight:700;font-size:13px;text-decoration:none;border:1px solid #EAD39C;color:#EAD39C', 'Kredi kartı / banka kartı ile öde'); ka.href = klink; ka.target = '_blank'; ka.rel = 'noopener';
        box.appendChild(ka);
        box.appendChild(mk('div', 'margin-top:6px;font-size:11px;line-height:1.5;color:#bfae9c', 'Güvenli ödeme sayfası (Shopier) yeni sekmede açılır. Ödemede sipariş notuna üyelikteki e-posta adresini yaz. Ödemeyi yaptıktan sonra bu sayfaya dönüp “Ödemeyi yaptım” düğmesine bas; kontrol edilip onaylanınca davetiyen yayınlanır.'));
      }
    A.session().then(function (s) { box.appendChild(mk('div', 'margin-top:8px', 'Havaleyi üyelik adınla gönder (açıklama yazmana gerek yok). Üyelik adı: ' + ((s && (s.name || s.email)) || ''))); });
    var msg = mk('div', 'margin-top:10px');
    var btn = mk('button', 'width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;background:linear-gradient(135deg,#EAD39C,#C5A059);color:#1c1410', 'Ödemeyi yaptım'); btn.type = 'button';
    function bekle() {
      btn.style.display = 'none';
      msg.textContent = 'Ödeme bildirimin alındı. Kontrol edilip onaylanınca davetiyen otomatik yayınlanır. Sayfayı kapatma (fotoğrafların kaybolmasın). Onay genelde kısa sürede yapılır.';
      durdur();
      timer = setInterval(async function () {
        try { var d = await rpc('hak_durumu', {}); if (d && d.kalan > 0) { durdur(); box.hidden = true; if (o.onHazir) o.onHazir(); } } catch (e) {}
      }, 8000);
    }
    btn.onclick = async function () {
      btn.disabled = true;
      try { await rpc('odeme_bildir', {}); bekle(); } catch (e) { msg.textContent = 'Bildirim gönderilemedi: ' + (e.message || e); }
      btn.disabled = false;
    };
    var cons = mk('p', 'font-size:11px;line-height:1.5;margin:8px 0 0;opacity:.8', '');
    cons.innerHTML = 'Ödemeyi bildirerek <a href="mesafeli-satis.html" target="_blank" style="color:inherit">Mesafeli Satış Sözleşmesi</a> ve <a href="iade-kosullari.html" target="_blank" style="color:inherit">İade ve İptal Koşulları</a>’nı kabul etmiş olursun.';
    box.appendChild(btn); box.appendChild(cons); box.appendChild(msg);
    if (o.h && o.h.bekleyen) bekle();
  }
  window.DavetOdeme = { kod: kod, goster: goster, durdur: durdur };
})();
