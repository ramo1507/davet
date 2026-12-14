(function () {
  var $ = function (id) { return document.getElementById(id); };
  var S = window.SITE || {};
  document.querySelectorAll('[data-site]').forEach(function (el) {
    var v = S[el.getAttribute('data-site')];
    if (v != null && v !== '') el.textContent = v;
  });
  function L() { return (window.I18N && window.I18N.lang) || 'tr'; }
  function en() { return L() !== 'tr'; }
  function t(tr, e, d) { var l = L(); return l === 'de' ? (d != null ? d : e) : l === 'en' ? e : tr; }
  var loc = function () { var l = L(); return l === 'de' ? 'de-DE' : l === 'en' ? 'en-GB' : 'tr-TR'; };
  var DE = { dugun: ['Hochzeit', 'Zwei Namen, Programm, Familienbereich, Karte und Countdown.', 'unserer Hochzeit'], nisan: ['Verlobung', 'Die Namen des Paares, Uhrzeit der Feier und Ort.', 'unserer Verlobung'], kina: ['Henna-Abend', 'Name der Braut, Uhrzeit und Ort des Abends.', 'unserem Henna-Abend'], sunnet: ['Beschneidungsfeier', 'Name des Jungen, Feier und Essen.', 'unserer Beschneidungsfeier'], dogum: ['Geburtstag', 'Name des Geburtstagskindes, Uhrzeit und Ort.', 'unserer Geburtstagsfeier'], baby: ['Babyparty', 'Eine herzliche Einladung zur Ankunft des Babys.', 'unserer Babyparty'], masa: 'Tischplan', zaman: 'Versandzeit', metin: 'Einladungstext', maliyet: 'Druck vs. digital', klasik: 'Klassisch', samimi: 'Herzlich', kisa: 'Kurz' };
  function nm(x) { return L() === 'de' ? (DE[x.id] && DE[x.id][0] || DE[x.id]) : t(x.tr, x.en); }

  var TYPES = [
    { id: 'dugun', tr: 'Düğün', en: 'Wedding', ev: 'düğünümüzde', evEn: 'our wedding', solo: false, d: 'İki isim, program akışı, aile bölümü, harita ve geri sayım.', dEn: 'Two names, programme, family section, map and countdown.' },
    { id: 'nisan', tr: 'Nişan', en: 'Engagement', ev: 'nişanımızda', evEn: 'our engagement', solo: false, d: 'Çiftin iki ismi, tören saati ve mekân.', dEn: "The couple's two names, ceremony time and venue." },
    { id: 'kina', tr: 'Kına', en: 'Henna night', ev: 'kına gecemizde', evEn: 'our henna night', solo: true, d: 'Gelinin adı, gecenin saati ve mekânı.', dEn: "The bride's name, time and venue of the night." },
    { id: 'sunnet', tr: 'Sünnet', en: 'Circumcision feast', ev: 'sünnet şölenimizde', evEn: 'our circumcision feast', solo: true, d: 'Çocuğun adı, tören ve yemek bilgisi.', dEn: "The boy's name, ceremony and meal details." },
    { id: 'dogum', tr: 'Doğum günü', en: 'Birthday', ev: 'doğum günü kutlamamızda', evEn: 'our birthday celebration', solo: true, d: 'Kutlanan kişinin adı, saat ve mekân.', dEn: "The guest of honour's name, time and venue." },
    { id: 'baby', tr: 'Baby shower', en: 'Baby shower', ev: "baby shower'ımızda", evEn: 'our baby shower', solo: true, d: 'Bebeğin gelişini kutlamak için sıcak bir davet.', dEn: "A warm invitation to celebrate the baby's arrival." }
  ];
  var state = { type: 'dugun', tool: 'masa', tone: 'klasik' };
  var TOOLS = [{ id: 'masa', tr: 'Masa düzeni', en: 'Table planner' }, { id: 'zaman', tr: 'Gönderim zamanı', en: 'Send time' }, { id: 'metin', tr: 'Davetiye metni', en: 'Invitation text' }, { id: 'maliyet', tr: 'Baskı ve dijital maliyet', en: 'Print vs digital cost' }];
  var TONES = [{ id: 'klasik', tr: 'Klasik', en: 'Classic' }, { id: 'samimi', tr: 'Samimi', en: 'Friendly' }, { id: 'kisa', tr: 'Kısa', en: 'Short' }];

  function curType() { return TYPES.filter(function (x) { return x.id === state.type; })[0] || TYPES[0]; }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function fmt(n) { return Math.round(n).toLocaleString(loc()); }
  function pill(label, on, fn, h) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.style.cssText = 'height:' + h + 'px;padding:0 ' + (h > 40 ? 18 : 14) + 'px;border-radius:999px;font-size:' + (h > 40 ? 15 : 14) + 'px;font-weight:600;cursor:pointer;border:1px solid ' + (on ? '#C93E16' : '#EAD3B8') + ';background:' + (on ? '#C93E16' : '#FFFFFF') + ';color:' + (on ? '#FFFFFF' : '#2B1B14');
    b.addEventListener('click', fn);
    return b;
  }

  function renderTypes() {
    var box = $('types'); box.textContent = '';
    TYPES.forEach(function (x) {
      var on = x.id === state.type;
      var b = document.createElement('button');
      b.type = 'button';
      b.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:22px;background:#FFFFFF;border:1px solid #F3DFC8;border-radius:18px;cursor:pointer;text-align:left;color:#2B1B14;box-shadow:' + (on ? '0 0 0 2px #C93E16' : 'none');
      var n = document.createElement('span'); n.style.cssText = 'display:block;font-family:Fraunces,Georgia,serif;font-size:24px;font-weight:500'; n.textContent = nm(x);
      var d = document.createElement('span'); d.style.cssText = 'display:block;color:#6B5B52;font-size:15px'; d.textContent = t(x.d, x.dEn, DE[x.id][1]);
      var c = document.createElement('span'); c.style.cssText = 'display:block;color:#C93E16;font-size:14px;font-weight:600;margin-top:4px'; c.textContent = on ? t('Seçili tür', 'Selected', 'Ausgewählt') : t('Bu türü seç', 'Select this type', 'Diese Art wählen');
      b.appendChild(n); b.appendChild(d); b.appendChild(c);
      b.addEventListener('click', function () { state.type = x.id; renderAll(); });
      box.appendChild(b);
    });
  }
  function renderTabs() {
    var box = $('toolTabs'); box.textContent = '';
    TOOLS.forEach(function (x) { box.appendChild(pill(nm(x), x.id === state.tool, function () { state.tool = x.id; renderAll(); }, 44)); });
    TOOLS.forEach(function (x) { $('tool-' + x.id).hidden = x.id !== state.tool; });
  }
  function renderMasa() {
    var g = Math.floor(num($('tGuests').value)), pt = Math.floor(num($('tPer').value));
    var title = '—', detail = t('Davetli sayısını ve masa başına kişi sayısını yaz.', 'Enter the number of guests and guests per table.', 'Gib die Gästezahl und die Personen pro Tisch ein.');
    if (g > 0 && pt > 0) {
      var tables = Math.ceil(g / pt), empty = tables * pt - g;
      title = tables + t(' masa', tables === 1 ? ' table' : ' tables', tables === 1 ? ' Tisch' : ' Tische');
      detail = L() === 'de' ? g + ' Gäste, ' + pt + ' pro Tisch. Freie Plätze: ' + empty + '. Für spontane Zusagen kannst du einen Reservetisch einplanen.' : en() ? g + ' guests, ' + pt + ' per table. Empty seats: ' + empty + '. You may want a spare table for last-minute additions.' : g + ' kişi, masa başına ' + pt + ' kişi. Boş koltuk: ' + empty + '. Son dakika eklemeler için bir yedek masa düşünebilirsin.';
    }
    $('masaTitle').textContent = title; $('masaDetail').textContent = detail;
  }
  function renderZaman() {
    var list = $('zamanList'); list.textContent = '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('tDate').value || '');
    $('zamanEmpty').hidden = !!m;
    if (!m) return;
    var ev = new Date(+m[1], +m[2] - 1, +m[3], 12);
    function fd(days) { var d = new Date(ev); d.setDate(d.getDate() - days); return d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
    var and = t(' ile ', ' and ', ' und '), arasi = t(' arası', '');
    [[t('İlk gönderim (4-6 hafta önce)', 'First send (4-6 weeks before)', 'Erster Versand (4-6 Wochen vorher)'), L() === 'de' ? 'Zwischen ' + fd(42) + and + fd(28) : en() ? 'Between ' + fd(42) + and + fd(28) : fd(42) + and + fd(28) + arasi], [t('Hatırlatma (1 hafta önce)', 'Reminder (1 week before)', 'Erinnerung (1 Woche vorher)'), fd(7)], [t('Son hatırlatma (1 gün önce)', 'Final reminder (1 day before)', 'Letzte Erinnerung (1 Tag vorher)'), fd(1)]].forEach(function (z) {
      var c = document.createElement('div'); c.style.cssText = 'background:#FFF8EE;border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:6px;min-width:0';
      var a = document.createElement('div'); a.style.cssText = 'font-size:13px;font-weight:600;color:#C93E16'; a.textContent = z[0];
      var b = document.createElement('div'); b.style.cssText = 'font-family:Fraunces,Georgia,serif;font-size:22px;line-height:1.2'; b.textContent = z[1];
      c.appendChild(a); c.appendChild(b); list.appendChild(c);
    });
  }
  function metinText() {
    var x = curType();
    var a = ($('mA').value || '').trim() || t('Ad', 'Name', 'Name'), b = ($('mB').value || '').trim() || t('Eş', 'Partner', 'Partner');
    var date = ($('mDate').value || '').trim() || t('Tarih ve saat', 'Date and time', 'Datum und Uhrzeit'), venue = ($('mVenue').value || '').trim() || t('Mekân', 'Venue', 'Ort');
    var who = x.solo ? a : a + ' & ' + b;
    if (L() === 'de') {
      var ev = DE[x.id][2];
      if (state.tone === 'samimi') return 'Wir feiern ein kleines Fest! Wir würden uns freuen, wenn du bei ' + ev + ' dabei bist.\n\n' + who + '\n' + date + '\n' + venue + '\n\nWir freuen uns auf dich.';
      if (state.tone === 'kisa') return who + '\n' + date + ' · ' + venue + '\nWir freuen uns auf dich.';
      return 'Um unser Glück zu teilen, würden wir uns freuen, euch bei ' + ev + ' bei uns zu haben.\n\n' + who + '\n' + date + '\n' + venue + '\n\nEure Anwesenheit wird uns sehr glücklich machen.';
    }
    if (en()) {
      if (state.tone === 'samimi') return "We're having a little celebration! We'd love you to join us at " + x.evEn + '.\n\n' + who + '\n' + date + '\n' + venue + '\n\nWe look forward to seeing you.';
      if (state.tone === 'kisa') return who + '\n' + date + ' · ' + venue + '\nWe look forward to seeing you.';
      return 'To share our happiness, we would be delighted to have you with us at ' + x.evEn + '.\n\n' + who + '\n' + date + '\n' + venue + '\n\nYour presence will make us very happy.';
    }
    var cap = x.ev.charAt(0).toLocaleUpperCase('tr-TR') + x.ev.slice(1);
    if (state.tone === 'samimi') return 'Küçük bir davetimiz var! ' + cap + ' yanımızda olmanızı çok isteriz.\n\n' + who + '\n' + date + '\n' + venue + '\n\nSizi bekliyoruz.';
    if (state.tone === 'kisa') return who + '\n' + date + ' · ' + venue + '\nSizi bekleriz.';
    return 'Mutluluğumuzu paylaşmak için sizi ' + x.ev + ' aramızda görmek isteriz.\n\n' + who + '\n' + date + '\n' + venue + '\n\nKatılımınız bizi çok mutlu edecektir.';
  }
  function renderMetin() {
    var x = curType();
    $('wrapB').hidden = x.solo;
    var chips = $('metinTypes'); chips.textContent = '';
    TYPES.forEach(function (y) { chips.appendChild(pill(nm(y), y.id === state.type, function () { state.type = y.id; renderAll(); }, 40)); });
    var tn = $('toneTabs'); tn.textContent = '';
    TONES.forEach(function (y) { tn.appendChild(pill(nm(y), y.id === state.tone, function () { state.tone = y.id; renderMetin(); }, 40)); });
    $('metinOut').textContent = metinText();
  }
  function renderMaliyet() {
    var inv = Math.floor(num($('tInv').value)), pc = num($('tPrint').value);
    var printTotal = inv > 0 && pc >= 0 ? inv * pc : NaN;
    var dig = num(String(S.price == null ? '' : S.price).replace(/\./g, ''));
    var cur = t(' TL', ' TRY', ' TRY');
    $('printTotal').textContent = isFinite(printTotal) ? fmt(printTotal) + cur : '—';
    $('digitalTotal').textContent = isFinite(dig) ? fmt(dig) + cur : t('Fiyat eklenince görünür', 'Shown once a price is set', 'Wird angezeigt, sobald ein Preis festgelegt ist');
    var diff = '—';
    if (isFinite(printTotal) && isFinite(dig)) { var d = printTotal - dig; diff = d >= 0 ? fmt(d) + cur + t(' tasarruf', ' saved', ' gespart') : fmt(-d) + cur + t(' daha pahalı', ' more expensive', ' teurer'); }
    $('diffTotal').textContent = diff;
  }
  function copy(text, btn, okLabel, label, failEl) {
    function ok() { btn.textContent = okLabel; if (failEl) failEl.hidden = true; setTimeout(function () { btn.textContent = label(); }, 2000); }
    function fail() { if (failEl) failEl.hidden = false; }
    try { navigator.clipboard.writeText(text).then(ok, fail); } catch (e) { fail(); }
  }
  function renderQuotes() {
    var box = $('quotes'); box.textContent = '';
    var Q = (window.I18N && window.I18N.quotes) || [];
    Q.forEach(function (q) {
      var txt = L() === 'de' ? ((window.I18N_DE_QUOTES || [])[Q.indexOf(q)] || q.en) : en() ? q.en : q.tr;
      var row = document.createElement('div'); row.style.cssText = 'background:#FFF8EE;border-radius:14px;padding:16px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px';
      var tt = document.createElement('div'); tt.style.cssText = 'flex:1 1 260px;min-width:0;font-family:Fraunces,Georgia,serif;font-size:19px;line-height:1.4'; tt.textContent = txt;
      var b = document.createElement('button'); b.type = 'button'; b.textContent = t('Kopyala', 'Copy', 'Kopieren');
      b.style.cssText = 'height:40px;padding:0 16px;border-radius:999px;background:#FFFFFF;color:#C93E16;font-size:14px;font-weight:600;cursor:pointer;border:1px solid #C93E16';
      b.addEventListener('click', function () { copy(txt, b, t('Kopyalandı', 'Copied', 'Kopiert'), function () { return t('Kopyala', 'Copy', 'Kopieren'); }); });
      row.appendChild(tt); row.appendChild(b); box.appendChild(row);
    });
  }
  function renderOrder() {
    var x = curType();
    if ($('orderSummary')) $('orderSummary').textContent = nm(x);
    var wa = String(S.whatsapp == null ? '90XXXXXXXXXX' : S.whatsapp).replace(/[^0-9Xx]/g, '');
    var msg = L() === 'de' ? 'Hallo, ich möchte einen Veröffentlichungscode für eine digitale Einladung erhalten.\nAnlass: ' + nm(x) : en() ? 'Hello, I would like to get a publishing code for a digital invitation.\nEvent: ' + x.en : 'Merhaba, dijital davetiye için yayın kodu almak istiyorum.\nEtkinlik: ' + x.tr;
    if ($('waLink')) $('waLink').href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(msg);
    $('copyMetin').textContent = t('Metni kopyala', 'Copy text', 'Text kopieren');
  }
  function renderAll() { renderTypes(); renderTabs(); renderMasa(); renderZaman(); renderMetin(); renderMaliyet(); renderOrder(); renderQuotes(); }
  window.SITE_RERENDER = renderAll;

  ['tGuests', 'tPer'].forEach(function (id) { $(id).addEventListener('input', renderMasa); });
  $('tDate').addEventListener('input', renderZaman); $('tDate').addEventListener('change', renderZaman);
  ['mA', 'mB', 'mDate', 'mVenue'].forEach(function (id) { $(id).addEventListener('input', function () { $('metinOut').textContent = metinText(); }); });
  ['tInv', 'tPrint'].forEach(function (id) { $(id).addEventListener('input', renderMaliyet); });
  $('copyMetin').addEventListener('click', function () { copy(metinText(), $('copyMetin'), t('Kopyalandı', 'Copied', 'Kopiert'), function () { return t('Metni kopyala', 'Copy text', 'Text kopieren'); }, $('copyFail')); });
  renderAll();
})();
