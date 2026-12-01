'use strict';
const $ = (s, r = document) => r.querySelector(s);
const fmt = (n) => Number(n).toLocaleString('ar-EG');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

function apkCardHTML() {
  const ua = navigator.userAgent || '';
  const standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!/Android/i.test(ua) || standalone || /wv\)/.test(ua)) return '';
  return '<div class="apk-card"><div><b>نسخة أندرويد</b><span>نزّل الملف ثم افتحه ووافق على التثبيت. قد يطلب أندرويد السماح بالتثبيت من خارج المتجر.</span></div><a class="apk-btn" href="adhkari.apk" download>تنزيل APK</a></div>';
}
function hijriToday() {
  try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch { return ''; }
}
function gregToday() {
  try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch { return ''; }
}
$('#hijri').textContent = hijriToday();

// ---------- state ----------
function loadJSON(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
const emptyDay = () => ({ date: todayStr(), dhikr: {}, wird: {}, checks: {} });
let day = loadJSON('adhkar.day.v1', emptyDay());
if (day.date !== todayStr()) day = emptyDay();
const saveDay = () => saveJSON('adhkar.day.v1', day);
let khatma = loadJSON('adhkar.khatma.v1', { done: [], khatmas: 0 });
const saveKhatma = () => saveJSON('adhkar.khatma.v1', khatma);

// ---------- helpers ----------
const srcBtn = (url, cite) => `<button type="button" class="ext srcbtn" data-srcurl="${esc(url)}" data-srccite="${esc(cite || '')}">المصدر</button>`;
const srcLink = (d) => d.link ? srcBtn(d.link, d.source) : '';
function openSourceSheet(url, cite) {
  const shown = String(url).replace(/^https?:\/\//, '');
  openSheet(`<div class="sheet-head"><h2 class="sheet-title">المصدر</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="radio-now"><div class="rn-name">${esc(cite || 'المرجع')}</div><div class="rn-note">النص في التطبيق مطابق لهذا المرجع، وقد حُذف ما لم يثبت.</div></div>
    <p class="caption" style="margin:6px 0">الرابط المرجعي (للنسخ عند الحاجة):</p>
    <p class="src-url" dir="ltr">${esc(shown)}</p>
    <button type="button" class="btn" id="src-copy">نسخ المرجع</button>`);
  const cb = $('#src-copy');
  if (cb) cb.addEventListener('click', async () => { try { await navigator.clipboard.writeText(url); cb.textContent = 'تم النسخ ✓'; } catch { cb.textContent = 'تعذّر النسخ'; } });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-srcurl]');
  if (b) { e.preventDefault(); openSourceSheet(b.dataset.srcurl, b.dataset.srccite); }
});
function dhikrBodyHTML(d) {
  if (d.text === 'KURSI') return `<p class="dhikr-text quran-text">${esc(KURSI)}</p>`;
  if (d.text === 'MUAWWIDHAT') return [SURAH_112, SURAH_113, SURAH_114].map((s) => `
    <div><p class="surah-name">${esc(s.name)}</p>
    <p class="dhikr-text quran-text">${s.ayahs.map((a, i) => `${esc(a)} <span class="ayah-num">${fmt(i + 1)}</span>`).join(' ')}</p></div>`).join('');
  if (d.text === 'MULK_LINK') return `<p class="dhikr-text">قراءة سورة الملك كاملة من قسم «القرآن».</p><div class="btnrow"><button class="btn small" data-goto-surah="67">فتح سورة الملك</button></div>`;
  return `<p class="dhikr-text">${esc(d.text)}</p>`;
}
function catProgress(cat) {
  const items = ADHKAR.filter((d) => d.cat === cat);
  const done = items.filter((d) => (day.dhikr[d.id] ?? d.count) <= 0).length;
  return { total: items.length, done };
}

// ---------- views ----------
const main = $('#main');
let view = 'home';
let adhkarCat = 'sabah';
let quranList = null;
let currentSurah = null;
let homeTimer = null;

function render() {
  clearInterval(homeTimer); homeTimer = null;
  ({ home: renderHome, adhkar: renderAdhkar, quran: renderQuran, khatma: renderKhatma, tasbeeh: renderTasbeeh, qibla: renderQibla, hijri: renderHijri, about: renderAbout })[view]();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  $('#view-title').textContent = { qibla: 'اتجاه القبلة', hijri: 'التقويم الهجري' }[view] || 'أذكاري';
  document.title = ({ home: 'أذكاري', adhkar: 'الأذكار', quran: 'القرآن الكريم', khatma: 'الختمة', tasbeeh: 'السبحة', qibla: 'اتجاه القبلة', hijri: 'التقويم الهجري', about: 'عن التطبيق' }[view] || 'أذكاري') + ' — أذكاري';
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { view = t.dataset.view; render(); }));

// ---------- prayer times (Aladhan API, Egyptian General Authority of Survey) ----------
const PRAYERS = [['Fajr', 'الفجر'], ['Sunrise', 'الشروق'], ['Dhuhr', 'الظهر'], ['Asr', 'العصر'], ['Maghrib', 'المغرب'], ['Isha', 'العشاء']];
const DEFAULT_GEO = { lat: 30.63, lon: 31.08, label: 'بركة السبع، المنوفية (افتراضي)' };
const getGeo = () => loadJSON('adhkar.geo.v1', DEFAULT_GEO);
const dateDMY = (d) => { const p = (x) => String(x).padStart(2, '0'); return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`; };
const timingsKey = (geo) => `adhkar.timings.v1:${dateDMY(new Date())}:${geo.lat},${geo.lon}`;
const fmt2 = (n) => String(n).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const fmtT = (hm) => { let [h, m] = hm.split(':').map(Number); const suf = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12; return `${fmt2(h)}:${fmt2(m)} ${suf}`; };

async function fetchTimings(geo) {
  const key = timingsKey(geo);
  const cached = loadJSON(key, null);
  if (cached) return cached;
  const r = await fetch(`https://api.aladhan.com/v1/timings/${dateDMY(new Date())}?latitude=${geo.lat}&longitude=${geo.lon}&method=5`);
  const j = await r.json();
  if (j.code !== 200 || !j.data) throw new Error('timings');
  const data = { timings: j.data.timings, hijri: j.data.date.hijri };
  saveJSON(key, data);
  return data;
}

function nextPrayerInfo(timings) {
  const now = new Date();
  const items = PRAYERS.filter(([k]) => k !== 'Sunrise').map(([k, label]) => {
    const [h, m] = timings[k].split(':').map(Number);
    const t = new Date(now); t.setHours(h, m, 0, 0);
    return { key: k, label, time: t };
  });
  for (const p of items) if (p.time > now) return p;
  const t = new Date(items[0].time); t.setDate(t.getDate() + 1);
  return { key: items[0].key, label: items[0].label, time: t };
}

function renderPrayerCard(data, geo, failed) {
  const box = $('#prayer-card');
  if (!box || view !== 'home') return;
  if (!data) {
    box.innerHTML = `<div class="prayer-hero"><div class="ph-main"><span class="ph-label">مواقيت الصلاة</span>
      <span class="ph-next small-next">${failed ? 'تعذّر التحميل — تحتاج اتصالًا لأول مرة' : 'يحمّل المواقيت…'}</span></div>
      <button class="btn ghost small" id="geo-btn">استخدام موقعي</button></div>`;
    wireGeo(); return;
  }
  const next = nextPrayerInfo(data.timings);
  const diff = Math.max(0, next.time - new Date());
  const hh = Math.floor(diff / 3600000), mm = Math.floor((diff % 3600000) / 60000), ss = Math.floor((diff % 60000) / 1000);
  const h = data.hijri;
  box.innerHTML = `
    <div class="prayer-hero">
      <div class="ph-top"><span class="ph-loc">${esc(geo.label)}</span><span class="ph-date">${esc(h.day)} ${esc(h.month.ar)} ${esc(h.year)}هـ</span></div>
      <div class="ph-main"><span class="ph-label">الصلاة القادمة</span><span class="ph-next">${esc(next.label)} ${fmtT(data.timings[next.key])}</span>
        <span class="ph-count">باقي ${fmt2(hh)}:${fmt2(mm)}:${fmt2(ss)}</span></div>
      <button class="btn ghost small" id="geo-btn">${geo.set ? 'تحديث موقعي' : 'استخدام موقعي الدقيق'}</button>
    </div>
    <div class="times-row">${PRAYERS.map(([k, label]) => `<div class="tcell ${k === next.key ? 'next' : ''}"><span class="tname">${label}</span><span class="ttime">${fmtT(data.timings[k])}</span></div>`).join('')}</div>`;
  wireGeo();
  clearInterval(homeTimer);
  homeTimer = setInterval(() => renderPrayerCard(data, geo), 1000);
}

function wireGeo() {
  const b = $('#geo-btn');
  if (!b || !navigator.geolocation) { if (b) b.hidden = true; return; }
  b.addEventListener('click', () => {
    b.textContent = 'يحدّد الموقع…';
    navigator.geolocation.getCurrentPosition((pos) => {
      saveJSON('adhkar.geo.v1', { lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), label: 'موقعك الحالي', set: true });
      renderHome();
    }, () => { b.textContent = 'تعذّر تحديد الموقع'; }, { timeout: 12000 });
  });
}

function renderHome() {
  const sabah = catProgress('sabah'), masa = catProgress('masa');
  const mark = loadJSON('adhkar.quranmark.v1', null);
  const geo = getGeo();
  main.innerHTML = `
    <div class="free-badge" role="note"><span>✓ مجاني</span><span>✓ بلا إعلانات</span><span>✓ بلا حساب</span></div>
    ${apkCardHTML()}
    <section id="prayer-card"></section>
    ${wisdomCardHTML()}
    ${toolsRowHTML()}
    <div class="shortcuts">
      <button class="sc" data-goto-surah="${mark ? mark.surah : 1}"><span class="sc-ic">❖</span>${mark ? 'أكمل القراءة' : 'ابدأ القراءة'}</button>
      <button class="sc" data-nav="qibla"><span class="sc-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg></span>القبلة</button>
      <button class="sc" data-nav="hijri"><span class="sc-ic">☾</span>التاريخ الهجري</button>
          </div>
    <h2 class="section">وردك اليومي</h2>
    ${WIRD_COUNTERS.map((w) => {
      const val = day.wird[w.id] ?? 0; const done = val >= w.target;
      return `<div class="card ${done ? 'done' : ''}">
        <div class="wird-head"><span class="wird-label">${esc(w.label)}</span><span class="wird-count">${fmt(Math.min(val, w.target))} / ${fmt(w.target)}</span></div>
        ${w.text ? `<p class="dhikr-text">${esc(w.text)}</p>` : ''}
        <div class="progress"><div style="width:${Math.min(100, (val / w.target) * 100)}%"></div></div>
        <div class="foot-row">
          <div class="src"><span>${esc(w.source)}</span>${w.link ? srcLink(w) : ''}</div>
          <div class="btnrow">
            <button class="btn ghost small" data-wird10="${w.id}" ${done ? 'disabled' : ''}>+١٠</button>
            <button class="btn" data-wird="${w.id}" ${done ? 'disabled' : ''}>${done ? 'تمّ ✓' : 'عدّ'}</button>
          </div>
        </div>
      </div>`;
    }).join('')}
    ${WIRD_CHECKS.map((c) => {
      const on = !!day.checks[c.id];
      return `<div class="card ${on ? 'done' : ''}"><div class="foot-row">
        <div class="src"><span class="wird-label">${esc(c.label)}</span><span>${esc(c.source)}</span>${c.link ? srcLink(c) : ''}</div>
        <button class="btn" data-check="${c.id}">${on ? 'تمّ ✓' : 'تم؟'}</button>
      </div></div>`;
    }).join('')}`;
  main.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.nav; render(); }));
  wireTools();
  wireWisdom();
  main.querySelectorAll('[data-goto-surah]').forEach((b) => b.addEventListener('click', () => openSurah(Number(b.dataset.gotoSurah))));
  main.querySelectorAll('[data-wird]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.wird; day.wird[id] = (day.wird[id] ?? 0) + 1; saveDay(); renderHome(); }));
  main.querySelectorAll('[data-wird10]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.wird10; day.wird[id] = (day.wird[id] ?? 0) + 10; saveDay(); renderHome(); }));
  main.querySelectorAll('[data-check]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.check; day.checks[id] = !day.checks[id]; saveDay(); renderHome(); }));
  renderPrayerCard(loadJSON(timingsKey(geo), null), geo, false);
  fetchTimings(geo).then((d) => renderPrayerCard(d, geo, false)).catch(() => renderPrayerCard(loadJSON(timingsKey(geo), null), geo, true));
}

// ---------- tasbeeh ----------
const TASBEEH_PRESETS = ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله', 'أستغفر الله', 'سبحان الله وبحمده'];
function renderTasbeeh() {
  const t = loadJSON('adhkar.tasbeeh.v1', { dhikr: TASBEEH_PRESETS[0], count: 0, target: 33, total: 0 });
  const save = () => saveJSON('adhkar.tasbeeh.v1', t);
  main.innerHTML = `
    <p class="caption">اختر الذكر والهدف ثم اضغط الدائرة. يُحفظ مجموعك على جهازك.</p>
    <div class="chips">${TASBEEH_PRESETS.map((d) => `<button class="chip ${d === t.dhikr ? 'sel' : ''}" data-dhikr="${esc(d)}">${esc(d)}</button>`).join('')}</div>
    <div class="tasbeeh-dhikr">${esc(t.dhikr)}</div>
    <button class="tasbeeh-btn" id="tcount" aria-label="عد"><span class="tb-num">${t.count}</span><span class="tb-tgt">${t.target ? `من ${fmt(t.target)}` : 'بلا هدف'}</span></button>
    <div class="chips">${[33, 100, 1000, 0].map((x) => `<button class="chip ${x === t.target ? 'sel' : ''}" data-target="${x}">${x === 0 ? 'بلا هدف' : fmt(x)}</button>`).join('')}</div>
    <div class="foot-row"><span class="caption">المجموع الكلي: ${fmt(t.total)}</span><button class="btn ghost small" id="treset">تصفير العدّاد</button></div>`;
  const btn = $('#tcount');
  btn.addEventListener('click', () => {
    t.count++; t.total++;
    if (t.target && t.count >= t.target) { t.count = 0; if (navigator.vibrate) navigator.vibrate(80); }
    else if (navigator.vibrate) navigator.vibrate(15);
    save();
    btn.querySelector('.tb-num').textContent = t.count;
    btn.querySelector('.tb-tgt').textContent = t.target ? `من ${fmt(t.target)}` : 'بلا هدف';
    main.querySelectorAll('.foot-row .caption').forEach((c) => { c.textContent = `المجموع الكلي: ${fmt(t.total)}`; });
  });
  main.querySelectorAll('[data-dhikr]').forEach((b) => b.addEventListener('click', () => { t.dhikr = b.dataset.dhikr; t.count = 0; save(); renderTasbeeh(); }));
  main.querySelectorAll('[data-target]').forEach((b) => b.addEventListener('click', () => { t.target = Number(b.dataset.target); t.count = 0; save(); renderTasbeeh(); }));
  $('#treset').addEventListener('click', () => { t.count = 0; save(); renderTasbeeh(); });
}

function renderAdhkar() {
  const items = ADHKAR.filter((d) => d.cat === adhkarCat);
  const p = catProgress(adhkarCat);
  main.innerHTML = `
    <p class="caption">اضغط «عدّ» مع كل مرة تقول فيها الذكر. كل ذكر بمصدره ودرجته، وما ثبت ضعفه حُذف.</p>
    <div class="chips">${CATS.map((c) => `<button class="chip ${c.id === adhkarCat ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('')}</div>
    <h2 class="section">${CATS.find((c) => c.id === adhkarCat).label}<small>${fmt(p.done)} من ${fmt(p.total)} أذكار</small></h2>
    <div class="progress"><div style="width:${p.total ? (p.done / p.total) * 100 : 0}%"></div></div>
    ${items.map((d) => {
      const rem = day.dhikr[d.id] ?? d.count; const done = rem <= 0;
      return `<div class="card ${done ? 'done' : ''}">
        ${dhikrBodyHTML(d)}
        ${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}
        <div class="foot-row">
          <div class="src"><span>${esc(d.source)}</span>${srcLink(d)}</div>
          <button class="btn" data-dhikr="${d.id}" ${done ? 'disabled' : ''}>${done ? 'تمّ ✓' : d.count > 1 ? `عدّ (${fmt(rem)})` : 'قُلْتُه'}</button>
        </div>
      </div>`;
    }).join('')}
    <div class="btnrow"><button class="btn ghost" id="reset-cat">إعادة عدّادات هذا القسم</button></div>`;
  main.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { adhkarCat = b.dataset.cat; renderAdhkar(); }));
  main.querySelectorAll('[data-dhikr]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.dhikr; const d = ADHKAR.find((x) => x.id === id);
    day.dhikr[id] = Math.max(0, (day.dhikr[id] ?? d.count) - 1); saveDay(); renderAdhkar();
  }));
  main.querySelectorAll('[data-goto-surah]').forEach((b) => b.addEventListener('click', () => openSurah(Number(b.dataset.gotoSurah))));
  const rb = $('#reset-cat');
  rb.addEventListener('click', () => {
    if (rb.dataset.confirm) { items.forEach((d) => { delete day.dhikr[d.id]; }); saveDay(); renderAdhkar(); }
    else { rb.dataset.confirm = '1'; rb.textContent = 'اضغط مرة أخرى للتأكيد'; }
  });
}

async function renderQuran() {
  if (!quranList) {
    main.innerHTML = '<p class="loading">يحمّل فهرس السور…</p>';
    try {
      const res = await fetch('https://api.alquran.cloud/v1/surah');
      const data = (await res.json()).data;
      quranList = data;
    } catch {
      main.innerHTML = '<div class="offline-note">تعذر تحميل فهرس السور. تحتاج أول تحميل اتصالًا بالإنترنت؛ بعدها تُحفظ ما قرأته للعمل دون اتصال.</div>';
      return;
    }
  }
  if (currentSurah) return renderReader(currentSurah);
  main.innerHTML = `
    <p class="caption">القرآن كاملًا بالرسم العثماني (مشروع Tanzil) مع التفسير الميسر (مجمع الملك فهد). ما تقرأه يُحفظ على جهازك ويعمل دون اتصال.</p>
    <div>${quranList.map((s) => `<button class="surah-item" data-surah="${s.number}">
      <span class="num">${fmt(s.number)}</span><span class="name">${esc(s.name)}</span>
      <span class="meta">${fmt(s.numberOfAyahs)} آية · ${s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}</span>
    </button>`).join('')}</div>`;
  main.querySelectorAll('[data-surah]').forEach((b) => b.addEventListener('click', () => openSurah(Number(b.dataset.surah))));
}
function openSurah(n) { currentSurah = n; view = 'quran'; render(); }

async function renderReader(n) {
  main.innerHTML = '<p class="loading">يحمّل السورة والتفسير…</p>';
  let quran, tafsir;
  try {
    const [q, t] = await Promise.all([
      fetch(`https://api.alquran.cloud/v1/surah/${n}/quran-uthmani`).then((r) => r.json()),
      fetch(`https://api.alquran.cloud/v1/surah/${n}/ar.muyassar`).then((r) => r.json()),
    ]);
    quran = q.data; tafsir = t.data;
  } catch {
    main.innerHTML = `<div class="offline-note">تعذر تحميل السورة. إن كنت قرأتها سابقًا فستجدها محفوظة دون اتصال؛ وإلا فالاتصال مطلوب لأول تحميل.</div>
      <div class="btnrow"><button class="btn ghost" id="back-list">فهرس السور</button></div>`;
    $('#back-list').addEventListener('click', () => { currentSurah = null; renderQuran(); });
    return;
  }
  const stripBasmala = (text) => {
    const norm = (s) => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[\u0671\u0623\u0625\u0622]/g, '\u0627');
    const toks = text.split(' ');
    if (toks.length > 4 && norm(toks.slice(0, 4).join(' ')) === norm('بسم الله الرحمن الرحيم')) return toks.slice(4).join(' ');
    return text;
  };
  const ayahs = quran.ayahs.map((a, i) => {
    let text = a.text;
    if (i === 0 && n !== 1 && n !== 9) text = stripBasmala(text);
    return { num: i + 1, text, tafsir: tafsir && tafsir.ayahs[i] ? tafsir.ayahs[i].text : '' };
  });
  main.innerHTML = `
    <div class="chips">
      ${n > 1 ? `<button class="chip" data-goto-surah="${n - 1}">السورة السابقة</button>` : ''}
      <button class="chip" id="back-list2">فهرس السور</button>
      ${n < 114 ? `<button class="chip" data-goto-surah="${n + 1}">السورة التالية</button>` : ''}
      <button class="chip" id="mark">علامة قراءة هنا</button>
      <button class="chip" id="toggle-tafsir">إظهار/إخفاء التفسير</button>
    </div>
    <h2 class="section">${esc(quran.name)}<small>${fmt(quran.numberOfAyahs)} آية · ${quran.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}</small></h2>
    <div class="mushaf-page">
      ${n !== 1 && n !== 9 ? `<p class="basmala">${esc(BASMALA)}</p>` : ''}
      <p class="quran-text mushaf-text">${ayahs.map((a) => `${esc(a.text)} <span class="ayah-roz">${fmt(a.num)}</span>`).join(' ')}</p>
    </div>
    <div class="tafsir-sect">${ayahs.map((a) => `<div class="tafsir-box" hidden><span class="ayah-roz small">${fmt(a.num)}</span> ${esc(a.tafsir)}<div class="who">التفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف</div></div>`).join('')}</div>`;
  const wire = () => {
    main.querySelectorAll('[data-goto-surah]').forEach((b) => b.addEventListener('click', () => openSurah(Number(b.dataset.gotoSurah))));
    $('#back-list2').addEventListener('click', () => { currentSurah = null; renderQuran(); });
    $('#mark').addEventListener('click', () => { saveJSON('adhkar.quranmark.v1', { surah: n, name: quran.name }); $('#mark').textContent = 'حُفظت العلامة ✓'; });
    $('#toggle-tafsir').addEventListener('click', () => {
      const boxes = main.querySelectorAll('.tafsir-box');
      const show = boxes[0] && boxes[0].hidden;
      boxes.forEach((b) => { b.hidden = !show; });
    });
  };
  wire();
}

function renderKhatma() {
  const doneSet = new Set(khatma.done); const count = khatma.done.length;
  main.innerHTML = `
    <p class="caption">علّم كل جزء أتممته. ${count === 30 ? 'ما شاء الله، أتممت الختمة!' : ''}</p>
    <h2 class="section">الأجزاء الثلاثون<small>${fmt(count)} من ${fmt(30)} جزءًا · ختمات مكتملة سابقة: ${fmt(khatma.khatmas)}</small></h2>
    <div class="progress"><div style="width:${(count / 30) * 100}%"></div></div>
    <div class="juz-grid">${JUZ.map((name, i) => `<button class="juz ${doneSet.has(i) ? 'donej' : ''}" data-juz="${i}">
      <span class="n">${fmt(i + 1)}</span><span class="nm">${esc(name)}</span></button>`).join('')}</div>
    <div class="btnrow">
      ${count === 30 ? '<button class="btn" id="finish-khatma">أتممت الختمة — ابدأ ختمة جديدة</button>' : ''}
      <button class="btn ghost" id="reset-khatma">تصفير المتابعة كلها</button>
    </div>`;
  main.querySelectorAll('[data-juz]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.juz);
    khatma.done = doneSet.has(i) ? khatma.done.filter((x) => x !== i) : [...khatma.done, i];
    saveKhatma(); renderKhatma();
  }));
  const fk = $('#finish-khatma');
  if (fk) fk.addEventListener('click', () => { khatma = { done: [], khatmas: khatma.khatmas + 1 }; saveKhatma(); renderKhatma(); });
  const rk = $('#reset-khatma');
  rk.addEventListener('click', () => {
    if (rk.dataset.confirm) { khatma = { done: [], khatmas: 0 }; saveKhatma(); renderKhatma(); }
    else { rk.dataset.confirm = '1'; rk.textContent = 'اضغط مرة أخرى للتأكيد'; }
  });
}

// ---------- qibla ----------
const KAABA = { lat: 21.4225, lon: 39.8262 };
let qiblaListener = null;
function qiblaBearing(lat, lon) {
  const toR = (d) => d * Math.PI / 180;
  const dLon = toR(KAABA.lon - lon);
  const y = Math.sin(dLon);
  const x = Math.cos(toR(lat)) * Math.tan(toR(KAABA.lat)) - Math.sin(toR(lat)) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function renderQibla() {
  const geo = getGeo();
  const bearing = qiblaBearing(geo.lat, geo.lon);
  main.innerHTML = `
    <p class="caption">اتجاه الكعبة من ${esc(geo.label)}: زاوية ${fmt(Math.round(bearing))}° من الشمال باتجاه عقارب الساعة.${geo.set ? '' : ' لدقة أعلى حدّد موقعك من الصفحة الرئيسية.'}</p>
    <div class="qibla-compass">
      <div class="qibla-ring"><span class="qdir qn">ش</span><span class="qdir qe">ق</span><span class="qdir qs">ج</span><span class="qdir qw">غ</span>
        <div class="qibla-arrow" id="qarrow" style="transform: rotate(${bearing}deg)"><span class="qkaaba">🕋</span></div>
      </div>
      <div class="qibla-deg" id="qdeg">${fmt(Math.round(bearing))}°</div>
    </div>
    <div class="offline-note" id="qnote">وجّه هاتفك حتى يستقر السهم نحو الأعلى. يعمل السهم مع حساس البوصلة في الهاتف؛ إن لم يتحرك فالزاوية ثابتة صحيحة ويمكنك الاستعانة بأي بوصلة.</div>
    <div class="btnrow" id="qpermrow"></div>`;
  const arrow = $('#qarrow');
  const onOrient = (e) => {
    let heading = null;
    if (typeof e.webkitCompassHeading === 'number') heading = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') heading = 360 - e.alpha;
    if (heading == null) return;
    arrow.style.transform = `rotate(${bearing - heading}deg)`;
  };
  const start = () => {
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    window.addEventListener('deviceorientation', onOrient, true);
    qiblaListener = onOrient;
  };
  if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = 'تفعيل البوصلة';
    b.addEventListener('click', async () => {
      try { if ((await DeviceOrientationEvent.requestPermission()) === 'granted') { start(); b.remove(); } } catch {}
    });
    $('#qpermrow').appendChild(b);
  } else start();
}

// ---------- hijri calendar ----------
const AR_WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
async function renderHijri() {
  const cur = loadJSON('adhkar.hijrical.v1', null) || (() => {
    const t = loadJSON(timingsKey(getGeo()), null);
    return t ? { m: Number(t.hijri.month.number), y: Number(t.hijri.year) } : null;
  })();
  if (!cur) { main.innerHTML = '<p class="loading">يحمّل التقويم الهجري…</p>'; }
  let days;
  try {
    const ref = cur || await (async () => {
      const d = await fetchTimings(getGeo());
      return { m: Number(d.hijri.month.number), y: Number(d.hijri.year) };
    })();
    const r = await fetch(`https://api.aladhan.com/v1/hToGCalendar/${ref.m}/${ref.y}`);
    const j = await r.json();
    if (j.code !== 200) throw new Error('hcal');
    days = j.data;
    saveJSON('adhkar.hijrical.v1', { m: ref.m, y: ref.y });
  } catch {
    main.innerHTML = '<div class="offline-note">تعذّر تحميل التقويم. الاتصال مطلوب.</div>';
    return;
  }
  const h0 = days[0].hijri;
  const todayG = new Date(); const tStr = dateDMY(todayG);
  main.innerHTML = `
    <div class="chips">
      <button class="chip" id="hprev">الشهر السابق</button>
      <button class="chip" id="htoday">هذا الشهر</button>
      <button class="chip" id="hnext">الشهر التالي</button>
    </div>
    <h2 class="section">${esc(h0.month.ar)} ${esc(h0.year)}هـ<small>الموافق ${esc(days[0].gregorian.month.en)} ${esc(days[0].gregorian.year)}م</small></h2>
    <div class="hcal">
      ${AR_WEEKDAYS.map((w) => `<div class="hcell hhead">${w}</div>`).join('')}
      ${Array.from({ length: (new Date(days[0].gregorian.date.split('-').reverse().join('-')).getDay() + 1) % 7 }, () => '<div class="hcell hempty"></div>').join('')}
      ${days.map((d) => {
        const isToday = d.gregorian.date === tStr;
        return `<div class="hcell ${isToday ? 'htoday' : ''}"><span class="hday">${fmt(Number(d.hijri.day))}</span><span class="gday">${fmt(Number(d.gregorian.day))}</span></div>`;
      }).join('')}
    </div>
    <p class="caption">التحويل بحسب حساب أم القرى عبر واجهة Aladhan، وقد يختلف يومًا عن الرؤية المحلية.</p>`;
  const shift = (d) => {
    let { m, y } = loadJSON('adhkar.hijrical.v1', { m: Number(h0.month.number), y: Number(h0.year) });
    m += d; if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; }
    saveJSON('adhkar.hijrical.v1', { m, y }); renderHijri();
  };
  $('#hprev').addEventListener('click', () => shift(-1));
  $('#hnext').addEventListener('click', () => shift(1));
  $('#htoday').addEventListener('click', () => { localStorage.removeItem('adhkar.hijrical.v1'); renderHijri(); });
}

function renderAbout() {
  main.innerHTML = `
    <h2 class="section">منهج التوثيق</h2>
    <ul class="note" style="padding-inline-start:18px">
      <li>نص القرآن بالرسم العثماني من مشروع Tanzil عبر واجهة AlQuran Cloud (إصدار quran-uthmani).</li>
      <li>التفسير: التفسير الميسر، الصادر عن مجمع الملك فهد لطباعة المصحف الشريف، عبر واجهة AlQuran Cloud (إصدار ar.muyassar) — لا تفاسير من عندنا.</li>
      <li>كل ذكر منقول كما ورد في كتابه مع رقم الحديث، والدرجة كما وردت في موقع Sunnah.com (حكم الشيخ الألباني على السنن، وتخريج دار السلام على الترمذي وابن ماجه)، وكل ذكر مربوط بصفحة حديثه للتحقق.</li>
      <li>مواقيت الصلاة من واجهة Aladhan المجانية، بطريقة حساب الهيئة المصرية العامة للمساحة (Egyptian General Authority of Survey). الموقع الافتراضي بركة السبع بالمنوفية، ويمكن تحديد موقعك بدقة من زر «استخدام موقعي» في الصفحة الرئيسية؛ لا يُرسل الموقع لأي جهة سوى طلب المواقيت.</li>
      <li>خط المصحف: خط أميري قرآن (Amiri Quran) برخصة SIL Open Font License 1.1، مضمّن مع التطبيق.</li>
      <li>حُذفت أذكار مشهورة ثبت ضعفها عند الألباني: «اللهم إني أصبحت أشهدك» (ضعيف أبي داود 5069)، و«اللهم ما أصبح بي من نعمة» (5073)، و«حسبي الله لا إله إلا هو» سبعًا (موضوع، 5081).</li>
      <li>أرقام الأحاديث بحسب ترقيم Sunnah.com وقد تختلف بين الطبعات. لا فتاوى؛ للمسائل الشرعية يُرجع لأهل العلم.</li>
    </ul>
    <h2 class="section">إفصاح</h2>
    <p class="note">هذا التطبيق أعدّه مساعد ذكاء اصطناعي (Instinct) بطلب من مستخدمه، مع التحقق من كل نص ومصدر. اجتهدنا في الدقة، فإن وجدت خطأ فراجع المصدر المربوط.</p>
    <h2 class="section">حفظ التقدم والعمل دون اتصال</h2>
    <ul class="note" style="padding-inline-start:18px">
      <li>تُحفظ عدّاداتك وختمتك وعلامة قراءتك على جهازك تلقائيًا، ولا يُرسل أي شيء لأي جهة.</li>
      <li>كل سورة تفتحها تُحفظ على جهازك وتعمل بعدها دون اتصال. الأقسام الثابتة (الأذكار والورد والختمة) تعمل دون اتصال دائمًا.</li>
      <li>يمكن تثبيت التطبيق من متصفح كروم: قائمة النقاط ثم «إضافة إلى الشاشة الرئيسية».</li>
      <li>المنبه والحاسبة أدوات محلية بالكامل: إعدادات المنبه تُحفظ على جهازك ولا تُرسل لأي جهة. المنبه يرن والتطبيق مفتوح أو في الخلفية القريبة فقط (قيد المتصفحات)، ولا يعوّض منبه الهاتف.</li>
    </ul>
    <h2 class="section">تنزيل تطبيق أندرويد (APK)</h2>
    <p class="note">نسخة أندرويد مبنية من هذا التطبيق نفسه (TWA عبر PWABuilder). نزّل الملف وثبّته مباشرة؛ قد يطلب أندرويد السماح بالتثبيت من مصادر خارج المتجر.</p>
    <div class="btnrow">
      <a class="ext" href="adhkari.apk" download>تحميل APK (أندرويد)</a>
    </div>
    <h2 class="section">المصادر المعتمدة</h2>
    <ul class="note-list">
      <li>الأحاديث وأحكامها: Sunnah.com</li>
      <li>نص القرآن الرسم العثماني: مشروع Tanzil عبر واجهة AlQuran Cloud، والتفسير الميسر</li>
      <li>مواقيت الصلاة والتقويم الهجري: واجهة Aladhan</li>
      <li>الإذاعة: بث مباشر من MP3Quran.net</li>
      <li>دروس الشعراوي: القناة الرسمية عبر مشغّل يوتيوب المضمَّن</li>
      <li>الخط: أميري (رخصة OFL)</li>
    </ul>
    <div class="offline-note">هذا التطبيق مجاني تمامًا وبلا إعلانات ولا حسابات ولا اشتراكات، ولا يجمع أي بيانات شخصية. يوجد عدّاد زيارات مجهول فقط (بلا ملفات تعريف ولا عنوان IP) لنعرف عدد مستخدميه وعدد الضغطات على زر تنزيل نسخة أندرويد. ملاحظة: مقاطع الشعراوي تُعرض بمشغّل يوتيوب المضمَّن، وقد يعرض يوتيوب نفسه إعلانات داخل المقطع، وهذا خارج تحكم التطبيق.</div>`;
}

// ---------- home tools: alarm + calculator ----------
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toAr = (s) => String(s).replace(/\d/g, (d) => AR_DIGITS[d]);
const pad2 = (n) => String(n).padStart(2, '0');
const WEEK_SHORT = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const WEEK_LONG = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const timeText = (h, m) => { const mer = h >= 12 ? 'م' : 'ص'; const h12 = h % 12 || 12; return `${toAr(h12)}:${toAr(pad2(m))} ${mer}`; };

const sheetEl = $('#sheet');
const ringEl = $('#ring');
function openSheet(html) {
  sheetEl.innerHTML = `<div class="sheet-backdrop" data-close></div><div class="sheet-panel" role="dialog" aria-modal="true">${html}</div>`;
  sheetEl.classList.add('open');
  sheetEl.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  sheetEl.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
}
function closeSheet() {
  sheetEl.classList.remove('open');
  sheetEl.innerHTML = '';
  sheetEl.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* ---- alarm ---- */
const ALARMS_KEY = 'adhkar.alarms.v1';
let alarms = loadJSON(ALARMS_KEY, []);
const saveAlarms = () => saveJSON(ALARMS_KEY, alarms);
let alarmDraft = { h: 6, m: 0, days: [0, 1, 2, 3, 4, 5, 6], label: '', once: false };

function nextAlarmDate(a, from = new Date()) {
  for (let i = 0; i < 8; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(a.h, a.m, 0, 0);
    if (d <= from) continue;
    if (a.once || a.days.length === 7 || a.days.includes(d.getDay())) return d;
  }
  return null;
}
function nextAlarm() {
  let best = null;
  alarms.filter((a) => a.on).forEach((a) => { const d = nextAlarmDate(a); if (d && (!best || d < best.date)) best = { a, date: d }; });
  return best;
}
function daysText(a) {
  if (a.once) return 'مرة واحدة';
  if (a.days.length === 7) return 'كل يوم';
  if (a.days.length === 0) return 'مرة واحدة';
  return a.days.slice().sort().map((d) => WEEK_LONG[d]).join('، ');
}

const ICON_ALARM = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7.2"/><path d="M12 9.6V13l2.4 1.6"/><path d="M5 3.6 2.6 6"/><path d="M19 3.6 21.4 6"/></svg>`;
const ICON_CALC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.4" y="2.8" width="15.2" height="18.4" rx="3"/><path d="M8 7.4h8"/><path d="M8.6 12h.01M12 12h.01M15.4 12h.01M8.6 16.2h.01M12 16.2h.01M15.4 16.2h.01"/></svg>`;


// ---------- إذاعة القرآن (بث مباشر من MP3Quran.net، لا نستضيف أي تسجيل) ----------
const RADIOS = [
  { id: 'egypt', official: true, hls: true, name: 'إذاعة القرآن الكريم من القاهرة', note: 'البث الرسمي — الهيئة الوطنية للإعلام (مصر)', url: 'https://service.webvideocore.net/CL1olYogIrDWvwqiIKK7eCxOS4PStqG9DuEjAr2ZjZQtvS3d4y9r0cvRhvS17SGN/a_7a4vuubc6mo8.m3u8' },
  { id: 'ksa', official: true, name: 'إذاعة القرآن الكريم — السعودية', note: 'بث الإذاعة', url: 'https://stream.radiojar.com/0tpy1h0kxtzuv' },
  { id: 'basit', name: 'عبدالباسط عبدالصمد', note: 'مرتّل، حفص عن عاصم', url: 'https://backup.qurango.net/radio/abdulbasit_abdulsamad' },
  { id: 'basit-m', name: 'عبدالباسط عبدالصمد', note: 'المصحف المجوّد', url: 'https://backup.qurango.net/radio/abdulbasit_abdulsamad_mojawwad' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي', note: 'مرتّل', url: 'https://backup.qurango.net/radio/mohammed_siddiq_alminshawi' },
  { id: 'husary', name: 'محمود خليل الحصري', note: 'مرتّل', url: 'https://backup.qurango.net/radio/mahmoud_khalil_alhussary' },
  { id: 'mustafa', name: 'مصطفى إسماعيل', note: 'تلاوات', url: 'https://backup.qurango.net/radio/mustafa_ismail' },
  { id: 'afasy', name: 'مشاري العفاسي', note: 'مرتّل', url: 'https://backup.qurango.net/radio/mishary_alafasi' },
  { id: 'sudais', name: 'عبدالرحمن السديس', note: 'مرتّل', url: 'https://backup.qurango.net/radio/abdulrahman_alsudaes' },
  { id: 'shuraim', name: 'سعود الشريم', note: 'مرتّل', url: 'https://backup.qurango.net/radio/saud_alshuraim' },
  { id: 'maher', name: 'ماهر المعيقلي', note: 'مرتّل', url: 'https://backup.qurango.net/radio/maher' },
  { id: 'roqiah', name: 'الرقية الشرعية', note: 'تلاوة مباشرة', url: 'https://backup.qurango.net/radio/roqiah' },
  { id: 'tafsir', name: 'تفسير القرآن الكريم', note: 'إذاعة تفسير صوتي', url: 'https://backup.qurango.net/radio/tafseer' },
  { id: 'tabari', name: 'الخلاصة من تفسير الطبري', note: 'تفسير صوتي', url: 'https://backup.qurango.net/radio/tabri' },
  { id: 'mukhtasar', name: 'المختصر في تفسير القرآن الكريم', note: 'تفسير صوتي', url: 'https://backup.qurango.net/radio/mukhtasartafsir' },
];
const radioAudio = new Audio();
radioAudio.preload = 'none';
let radioCur = null, radioState = 'idle';
const ICON_RADIO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="3"/><path d="M7 8 17 3.5"/><circle cx="16.5" cy="14" r="2.6"/><path d="M6.5 12h4M6.5 15h4"/></svg>`;
function radioSet(state) {
  radioState = state;
  const el = $('#radio-now'); if (el) el.innerHTML = radioNowHTML();
  document.querySelectorAll('[data-radio]').forEach((b) => {
    const on = radioCur && b.dataset.radio === radioCur.id && (radioState === 'playing' || radioState === 'loading');
    b.classList.toggle('playing', !!on);
    b.querySelector('.rd-btn').textContent = on ? '⏸' : '▶';
  });
  const m = $('#radio-meta'); if (m) m.textContent = radioMetaText();
}
function radioMetaText() {
  if (!radioCur) return 'اضغط للتشغيل';
  return ({ loading: 'جارٍ الاتصال…', playing: 'يُبثّ الآن', error: 'تعذّر الاتصال، تحقق من الإنترنت', idle: 'متوقف' })[radioState] || '';
}
function radioNowHTML() {
  if (!radioCur) return '<p class="caption" style="margin:0">اختر قارئًا لبدء البث المباشر.</p>';
  return `<div class="rn-name">${esc(radioCur.name)}</div><div class="rn-note">${esc(radioCur.note)} · ${esc(radioMetaText())}</div>`;
}
let radioHls = null, hlsLoading = null;
function loadHlsLib() {
  if (window.Hls) return Promise.resolve();
  if (!hlsLoading) hlsLoading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'hls.min.js'; sc.onload = res; sc.onerror = () => { hlsLoading = null; rej(new Error('hls')); }; document.head.appendChild(sc); });
  return hlsLoading;
}
function radioDestroyHls() { if (radioHls) { try { radioHls.destroy(); } catch {} radioHls = null; } }
async function radioPlayHls(r) {
  radioDestroyHls();
  if (radioAudio.canPlayType('application/vnd.apple.mpegurl')) { radioAudio.src = r.url; radioAudio.play().catch(() => radioSet('error')); return; }
  try { await loadHlsLib(); } catch { radioSet('error'); return; }
  if (!window.Hls || !window.Hls.isSupported()) { radioSet('error'); return; }
  if (radioCur !== r) return;
  const h = new window.Hls({ lowLatencyMode: false });
  radioHls = h;
  h.on(window.Hls.Events.ERROR, (_e, d) => { if (d && d.fatal && radioCur === r) { radioDestroyHls(); radioSet('error'); } });
  h.loadSource(r.url); h.attachMedia(radioAudio);
  h.on(window.Hls.Events.MANIFEST_PARSED, () => { radioAudio.play().catch(() => radioSet('error')); });
}
function radioToggle(id) {
  const r = RADIOS.find((x) => x.id === id); if (!r) return;
  if (radioCur && radioCur.id === id && radioState !== 'idle' && radioState !== 'error') { radioStop(); return; }
  radioCur = r; radioSet('loading');
  if (r.hls) { radioPlayHls(r); } else { radioDestroyHls(); radioAudio.src = r.url; radioAudio.play().catch(() => radioSet('error')); }
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'إذاعة القرآن الكريم', artist: r.name, album: r.official ? 'بث رسمي مباشر' : 'بث مباشر — MP3Quran.net', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] }); navigator.mediaSession.setActionHandler('pause', radioStop); navigator.mediaSession.setActionHandler('stop', radioStop); } catch {}
  }
}
function radioStop() { radioDestroyHls(); radioAudio.pause(); radioAudio.removeAttribute('src'); radioAudio.load(); radioSet('idle'); }
radioAudio.addEventListener('playing', () => radioSet('playing'));
radioAudio.addEventListener('waiting', () => { if (radioCur && radioState !== 'idle') radioSet('loading'); });
radioAudio.addEventListener('error', () => { if (radioCur && radioAudio.getAttribute('src')) radioSet('error'); });
function radioCardHTML() {
  return `<button class="tool-card radio" id="open-radio" aria-label="إذاعة القرآن">
    <span class="tc-ic">${ICON_RADIO}</span>
    <span class="tc-body"><span class="tc-name">إذاعة القرآن الكريم</span><span class="tc-sub">إذاعة القاهرة الرسمية وقرّاء</span></span>
    <span class="tc-meta" id="radio-meta">${esc(radioMetaText())}</span>
  </button>`;
}
function openRadioSheet() {
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">إذاعة القرآن الكريم</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="radio-now" id="radio-now">${radioNowHTML()}</div>
    ${RADIOS.map((r, i) => `${i === 0 ? '<h3 class="section">الإذاعات الرسمية</h3>' : ''}${i === RADIOS.filter((x) => x.official).length ? '<h3 class="section">قرّاء وتفسير (MP3Quran.net)</h3>' : ''}<button class="radio-row ${radioCur && radioCur.id === r.id && (radioState === 'playing' || radioState === 'loading') ? 'playing' : ''}" data-radio="${r.id}">
      <span class="rd-btn">${radioCur && radioCur.id === r.id && (radioState === 'playing' || radioState === 'loading') ? '⏸' : '▶'}</span>
      <span class="rd-txt"><span class="rd-name">${esc(r.name)}</span><span class="rd-note">${esc(r.note)}</span></span>
    </button>`).join('')}
    <p class="caption">الإذاعات الرسمية تُبثّ من مواقعها الرسمية (إذاعة القرآن الكريم من القاهرة: الهيئة الوطنية للإعلام). تشغيل البث الرسمي يستخدم مكتبة hls.js (رخصة Apache-2.0). باقي القائمة بث مباشر يصلك من خوادم MP3Quran.net؛ التطبيق لا يستضيف ولا ينسخ أي تسجيل. يحتاج اتصالًا بالإنترنت، وقد يستهلك باقة البيانات. يتوقف البث إذا أُغلق التطبيق.</p>`);
  sheetEl.querySelectorAll('[data-radio]').forEach((b) => b.addEventListener('click', () => radioToggle(b.dataset.radio)));
}

// ---------- الرقية الشرعية ----------
const ICON_SHIELD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>`;
function ruqyahCardHTML() {
  return `<button class="tool-card ruqyah" id="open-ruqyah" aria-label="الرقية الشرعية">
    <span class="tc-ic">${ICON_SHIELD}</span>
    <span class="tc-body"><span class="tc-name">الرقية الشرعية</span><span class="tc-sub">استماع وقراءة · بمصادرها</span></span>
  </button>`;
}
function ruqyahText(q) {
  if (q === 'KURSI') return KURSI;
  if (q === 'MUAWWIDHAT') return [SURAH_112, SURAH_113, SURAH_114].map((s) => s.ayahs.join(' ')).join(' ');
  return q;
}
function openRuqyahSheet() {
  const playing = radioCur && radioCur.id === 'roqiah' && (radioState === 'playing' || radioState === 'loading');
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">الرقية الشرعية</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <button class="radio-row ${playing ? 'playing' : ''}" data-radio="roqiah">
      <span class="rd-btn">${playing ? '⏸' : '▶'}</span>
      <span class="rd-txt"><span class="rd-name">استماع إلى الرقية الشرعية</span><span class="rd-note">بث مباشر من MP3Quran.net</span></span>
    </button>
    <div class="radio-now" id="radio-now">${radioNowHTML()}</div>
    <h3 class="section">آيات من القرآن</h3>
    ${RUQYAH_AYAT.map((a) => `<div class="card ruq-item"><h4 class="ruq-title">${esc(a.t)}</h4><p class="dhikr-text quran-text">${esc(ruqyahText(a.q))}</p><p class="note">${esc(a.n)}</p><div class="src"><span>${esc(a.s)}</span>${srcBtn('https://sunnah.com/' + a.l, a.s)}</div></div>`).join('')}
    <h3 class="section">أدعية ثابتة</h3>
    ${RUQYAH_DUAS.map((a) => `<div class="card ruq-item"><p class="dhikr-text">${esc(a.t)}</p><p class="note">${esc(a.n)}</p><div class="src"><span>${esc(a.s)}</span>${srcBtn('https://sunnah.com/' + a.l, a.s)}</div></div>`).join('')}
    <p class="caption">النصوص كلها آيات قرآنية أو أحاديث ثابتة مع مصدرها. الشفاء بيد الله، والرقية لا تغني عن مراجعة الطبيب. للتطبيق مساعدة الذكاء الاصطناعي في إعداده، فراجع أهل العلم فيما يخصك. الصوت بث مباشر من MP3Quran.net ولا يستضيفه التطبيق، ويحتاج اتصالًا بالإنترنت.</p>`);
  sheetEl.querySelectorAll('[data-radio]').forEach((b) => b.addEventListener('click', () => radioToggle(b.dataset.radio)));
}

// ---------- دروس الشيخ الشعراوي (القناة الرسمية على يوتيوب؛ تشغيل عبر مشغّل يوتيوب المضمَّن، بلا إعادة استضافة) ----------
const SHARAWI_LISTS = [
  { id: 'PLjdstnTfkW8jchY-Oa9pNdXhsFH8XTMVg', name: 'قصص الأنبياء' },
  { id: 'PLjdstnTfkW8hOaXbg9hMK5JRENO7fDyXc', name: 'برنامج خواطر إيمانية' },
  { id: 'PLjdstnTfkW8jI9qM-R_Nnb8oWGDzGu-PF', name: 'تفسير سورة البقرة — مقتطفات' },
  { id: 'PLjdstnTfkW8j_KHgyxHDlf_ACMpnzgHaJ', name: 'تفسير سورة البقرة' },
  { id: 'PLjdstnTfkW8jrPsU_6C0sksEKBP8sLN6u', name: 'تفسير سورة الفاتحة — مقتطفات' },
  { id: 'PLjdstnTfkW8i0u3i5hSsgturHMWHv9jbE', name: 'تفسير سورة يس' },
  { id: 'PLjdstnTfkW8jgMWeInw8Qg6d4SY9Qvd8U', name: 'القصص القرآني' },
  { id: 'PLjdstnTfkW8g-sv4JcjNQAlNVpgRHSggM', name: 'خواطر الشيخ الشعراوي' },
  { id: 'PLjdstnTfkW8g9WqHG7geFCHGrAbzdxpOV', name: 'حديث الشعراوي' },
  { id: 'PLjdstnTfkW8hM0r4Syl9aftE91FSNY21Q', name: 'فريضة الحج وخطب يوم عرفة' },
];
const ICON_LESSON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10.5 9.2 4 2.8-4 2.8z" fill="currentColor"/></svg>`;
function sharawiCardHTML() {
  return `<button class="tool-card sharawi" id="open-sharawi" aria-label="دروس الشعراوي">
    <span class="tc-ic">${ICON_LESSON}</span>
    <span class="tc-body"><span class="tc-name">دروس الشيخ الشعراوي</span><span class="tc-sub">تفسير وخواطر وقصص · القناة الرسمية</span></span>
  </button>`;
}
function openSharawiSheet() {
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">دروس الشيخ الشعراوي</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="yt-box" id="yt-box"><p class="caption" style="margin:0">اختر قائمة تشغيل لتبدأ.</p></div>
    ${SHARAWI_LISTS.map((l) => `<button class="radio-row" data-yt="${l.id}"><span class="rd-btn">▶</span><span class="rd-txt"><span class="rd-name">${esc(l.name)}</span><span class="rd-note">قائمة تشغيل رسمية</span></span></button>`).join('')}
    <p class="caption">المقاطع تُعرض من القناة الرسمية «القناة الرسمية لفضيلة الشيخ محمد متولي الشعراوي» عبر مشغّل يوتيوب نفسه؛ التطبيق لا يحمّل ولا يعيد نشر أي مقطع. التشغيل يحتاج إنترنت، ويتحكّم يوتيوب في بياناته (انظر سياسة الخصوصية). لا يوجد بث مباشر على مدار الساعة في القناة الرسمية.</p>`);
  sheetEl.querySelectorAll('[data-yt]').forEach((b) => b.addEventListener('click', () => {
    try { radioStop(); } catch {}
    const box = $('#yt-box');
    box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(b.dataset.yt)}&rel=0" title="دروس الشيخ الشعراوي" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    sheetEl.querySelectorAll('[data-yt]').forEach((x) => x.classList.toggle('playing', x === b));
    box.scrollIntoView({ block: 'nearest' });
  }));
}

function toolsRowHTML() {
  const n = nextAlarm();
  const alarmMeta = n ? `التالي ${timeText(n.a.h, n.a.m)}` : 'اضغط لضبط منبه';
  return `<div class="tools-row">
    <button class="tool-card alarm" id="open-alarm" aria-label="المنبه">
      <span class="tc-ic">${ICON_ALARM}</span>
      <span class="tc-body"><span class="tc-name">المنبه</span><span class="tc-sub">لصلاتك ووردك</span></span>
      <span class="tc-meta">${esc(alarmMeta)}</span>
    </button>
    <button class="tool-card calc" id="open-calc" aria-label="الآلة الحاسبة">
      <span class="tc-ic">${ICON_CALC}</span>
      <span class="tc-body"><span class="tc-name">الحاسبة</span><span class="tc-sub">دون مغادرة التطبيق</span></span>
      <span class="tc-meta">+ − × ÷</span>
    </button>
  </div>
  <h2 class="section">استماع وتعلّم</h2>
  <div class="media-list">
    ${radioCardHTML()}
    ${ruqyahCardHTML()}
    ${sharawiCardHTML()}
  </div>`;
}
function wireTools() {
  const a = $('#open-alarm'); if (a) a.addEventListener('click', openAlarmSheet);
  const c = $('#open-calc'); if (c) c.addEventListener('click', openCalcSheet);
  const rd = $('#open-radio'); if (rd) rd.addEventListener('click', openRadioSheet);
  const rq = $('#open-ruqyah'); if (rq) rq.addEventListener('click', openRuqyahSheet);
  const sh = $('#open-sharawi'); if (sh) sh.addEventListener('click', openSharawiSheet);
}

function prayerPresets() {
  const data = loadJSON(timingsKey(getGeo()), null);
  if (!data) return [];
  return [['Fajr', 'الفجر'], ['Dhuhr', 'الظهر'], ['Asr', 'العصر'], ['Maghrib', 'المغرب'], ['Isha', 'العشاء']].map(([k, label]) => {
    const [h, m] = String(data.timings[k]).split(':').map(Number);
    return { label, h, m };
  });
}

function openAlarmSheet() {
  if (!alarms.length) alarmDraft = { h: 6, m: 0, days: [0, 1, 2, 3, 4, 5, 6], label: '', once: false };
  const h12 = alarmDraft.h % 12 || 12;
  const presets = prayerPresets();
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">المنبه</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="alarm-clock" id="alarm-clock">${timeText(alarmDraft.h, alarmDraft.m)}</div>
    <div class="alarm-sub">بتوقيت جهازك</div>
    <div class="alarm-inputs">
      <select id="a-h" aria-label="الساعة">${Array.from({ length: 12 }, (_, i) => i + 1).map((x) => `<option value="${x}" ${x === h12 ? 'selected' : ''}>${toAr(pad2(x))}</option>`).join('')}</select>
      <span class="alarm-colon">:</span>
      <select id="a-m" aria-label="الدقيقة">${Array.from({ length: 60 }, (_, i) => i).map((x) => `<option value="${x}" ${x === alarmDraft.m ? 'selected' : ''}>${toAr(pad2(x))}</option>`).join('')}</select>
      <div class="merid"><button data-mer="am" class="${alarmDraft.h < 12 ? 'sel' : ''}">ص</button><button data-mer="pm" class="${alarmDraft.h >= 12 ? 'sel' : ''}">م</button></div>
    </div>
    <div class="days-row" id="a-days">${WEEK_SHORT.map((s, i) => `<button class="day-chip ${alarmDraft.days.includes(i) ? 'sel' : ''}" data-day="${i}" aria-label="${WEEK_LONG[i]}">${s}</button>`).join('')}</div>
    <div class="btnrow" style="margin:0 0 10px"><button class="btn ghost small" id="a-alldays">كل الأيام</button>${presets.map((p) => `<button class="chip" data-preset="${p.h}:${p.m}">${p.label} ${timeText(p.h, p.m)}</button>`).join('')}</div>
    <input class="alarm-label" id="a-label" type="text" maxlength="40" placeholder="اسم المنبه (اختياري): قبل الفجر، ورد القرآن…" value="${esc(alarmDraft.label)}">
    <div class="btnrow"><button class="btn" id="a-save">حفظ المنبه</button></div>
    <p class="caption" style="margin-top:10px">المنبه يشتغل والتطبيق مفتوح أو في الخلفية القريبة. لو أغلقت التطبيق تمامًا فلن يرن — هذا قيد المتصفحات، ولا يعوّض منبه الهاتف.</p>
    <h2 class="section">منبهاتك<small>${alarms.length ? fmt(alarms.length) + ' منبه محفوظ' : 'لا يوجد منبه بعد'}</small></h2>
    ${alarms.length ? alarms.map((a) => `<div class="alarm-item ${a.on ? '' : 'off'}">
      <span class="ai-time">${timeText(a.h, a.m)}</span>
      <span class="ai-info"><b>${esc(a.label || 'منبه')}</b>${esc(daysText(a))}</span>
      <button class="switch ${a.on ? 'on' : ''}" data-toggle="${a.id}" aria-label="تشغيل أو إيقاف"></button>
      <button class="del-btn" data-del="${a.id}" aria-label="حذف">🗑</button>
    </div>`).join('') : ''}`);
  const sync = () => { const el = $('#alarm-clock'); if (el) el.textContent = timeText(alarmDraft.h, alarmDraft.m); };
  $('#a-h').addEventListener('change', (e) => { const v = Number(e.target.value) % 12; alarmDraft.h = alarmDraft.h >= 12 ? v + 12 : v; sync(); });
  $('#a-m').addEventListener('change', (e) => { alarmDraft.m = Number(e.target.value); sync(); });
  sheetEl.querySelectorAll('[data-mer]').forEach((b) => b.addEventListener('click', () => {
    const pm = b.dataset.mer === 'pm';
    alarmDraft.h = (alarmDraft.h % 12) + (pm ? 12 : 0);
    sheetEl.querySelectorAll('[data-mer]').forEach((x) => x.classList.toggle('sel', x.dataset.mer === (pm ? 'pm' : 'am')));
    sync();
  }));
  sheetEl.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    const d = Number(b.dataset.day);
    alarmDraft.once = false;
    alarmDraft.days = alarmDraft.days.includes(d) ? alarmDraft.days.filter((x) => x !== d) : [...alarmDraft.days, d].sort();
    b.classList.toggle('sel', alarmDraft.days.includes(d));
  }));
  $('#a-alldays').addEventListener('click', () => { alarmDraft.days = [0, 1, 2, 3, 4, 5, 6]; alarmDraft.once = false; sheetEl.querySelectorAll('[data-day]').forEach((b) => b.classList.add('sel')); });
  sheetEl.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const [h, m] = b.dataset.preset.split(':').map(Number); alarmDraft.h = h; alarmDraft.m = m;
    $('#a-h').value = String(h % 12 || 12); $('#a-m').value = String(m);
    sheetEl.querySelectorAll('[data-mer]').forEach((x) => x.classList.toggle('sel', x.dataset.mer === (h >= 12 ? 'pm' : 'am')));
    sync();
  }));
  $('#a-save').addEventListener('click', () => {
    const label = ($('#a-label').value || '').trim();
    alarms.push({ id: 'al-' + Date.now(), h: alarmDraft.h, m: alarmDraft.m, days: alarmDraft.days.length ? alarmDraft.days : [new Date().getDay()], label, on: true, once: alarmDraft.days.length === 0 });
    saveAlarms(); ensureAudio();
    if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch {} }
    if (navigator.vibrate) navigator.vibrate(20);
    if (view === 'home') renderHome();
    openAlarmSheet();
  });
  sheetEl.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
    const a = alarms.find((x) => x.id === b.dataset.toggle); if (!a) return; a.on = !a.on; saveAlarms(); if (view === 'home') renderHome(); openAlarmSheet();
  }));
  sheetEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    alarms = alarms.filter((x) => x.id !== b.dataset.del); saveAlarms(); if (view === 'home') renderHome(); openAlarmSheet();
  }));
}

let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}
document.addEventListener('click', ensureAudio, true);

function beep() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  [0, 0.28].forEach((off) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = off ? 1046 : 880;
    g.gain.setValueAtTime(0.0001, t + off);
    g.gain.exponentialRampToValueAtTime(0.32, t + off + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.22);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t + off); o.stop(t + off + 0.26);
  });
}

let ringing = null, ringTimer = null, lastRingKey = null;
function startRing(a) {
  ringing = a; ensureAudio();
  ringEl.innerHTML = `<div class="r-time">${timeText(a.h, a.m)}</div>
    <div class="r-label">${esc(a.label || 'حان وقت المنبه')}</div>
    <div class="r-btns"><button class="btn" id="r-stop">إيقاف</button><button class="btn ghost" id="r-snooze">تأجيل ٥ دقائق</button></div>`;
  ringEl.classList.add('open');
  beep(); ringTimer = setInterval(beep, 1500);
  if (navigator.vibrate) navigator.vibrate([700, 400, 700, 400, 700]);
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('المنبه', { body: a.label || 'حان وقت المنبه', tag: 'adhkar-alarm' }); } catch {}
  }
  $('#r-stop').addEventListener('click', () => {
    stopRing();
    if (a.once) { a.on = false; saveAlarms(); }
    if (view === 'home') renderHome();
  });
  $('#r-snooze').addEventListener('click', () => {
    stopRing();
    const t = new Date(Date.now() + 5 * 60000);
    alarms.push({ id: 'sn-' + Date.now(), h: t.getHours(), m: t.getMinutes(), days: [t.getDay()], label: (a.label || 'منبه') + ' (تأجيل)', on: true, once: true });
    saveAlarms();
    if (view === 'home') renderHome();
  });
}
function stopRing() {
  clearInterval(ringTimer); ringTimer = null; ringing = null;
  ringEl.classList.remove('open'); ringEl.innerHTML = '';
  if (navigator.vibrate) navigator.vibrate(0);
}
setInterval(() => {
  const now = new Date();
  if (ringing) return;
  const key = `${now.toDateString()}-${now.getHours()}-${now.getMinutes()}`;
  if (key === lastRingKey) return;
  const due = alarms.find((a) => a.on && a.h === now.getHours() && a.m === now.getMinutes() && (a.once || a.days.includes(now.getDay())));
  if (due) { lastRingKey = key; startRing(due); }
}, 1000);

/* ---- calculator ---- */
let calcExpr = '';
let calcEcho = '';
function calcTokens(expr) { return expr.match(/\d+(?:\.\d+)?|[+\-*/]/g) || []; }
function calcEval(expr) {
  const toks = calcTokens(expr);
  if (!toks.length) return null;
  const prec = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const out = [], ops = [];
  for (const tk of toks) {
    if (/^\d/.test(tk)) out.push(parseFloat(tk));
    else {
      while (ops.length && prec[ops[ops.length - 1]] >= prec[tk]) out.push(ops.pop());
      ops.push(tk);
    }
  }
  while (ops.length) out.push(ops.pop());
  const st = [];
  for (const tk of out) {
    if (typeof tk === 'number') { st.push(tk); continue; }
    const b = st.pop(), a = st.pop();
    if (a === undefined || b === undefined) return null;
    st.push(tk === '+' ? a + b : tk === '-' ? a - b : tk === '*' ? a * b : a / b);
  }
  const r = st.pop();
  if (r === undefined || !isFinite(r)) return null;
  return Math.round(r * 1e10) / 1e10;
}
function calcResultText() {
  const r = calcEval(calcExpr);
  if (r === null) return '';
  const s = String(r);
  return toAr(s.length > 14 ? r.toExponential(6) : s);
}
function calcPretty(expr) {
  if (!expr) return '٠';
  return toAr(expr.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−'));
}
function refreshCalc() {
  const e = $('#calc-expr'), r = $('#calc-res');
  if (!e || !r) return;
  e.textContent = calcEcho || calcPretty(calcExpr);
  const val = calcResultText();
  if (calcEcho) { r.textContent = val; return; }
  const live = val && calcExpr && /[+\-*/]/.test(calcExpr) && !/[+\-*/]$/.test(calcExpr);
  r.textContent = live ? '= ' + val : '';
}
function calcPress(k) {
  if (k !== '=') calcEcho = '';
  if (k === 'C') { calcExpr = ''; }
  else if (k === 'DEL') { calcExpr = calcExpr.slice(0, -1); }
  else if (k === '=') {
    const r = calcEval(calcExpr);
    if (r !== null && /[+\-*/]/.test(calcExpr)) { calcEcho = calcPretty(calcExpr) + ' ='; calcExpr = String(r); }
  } else if (k === '%') {
    calcExpr = calcExpr.replace(/(\d+(?:\.\d+)?)$/, (m) => String(parseFloat(m) / 100));
  } else if (k === '.') {
    const last = calcExpr.split(/[+\-*/]/).pop();
    if (!last.includes('.')) calcExpr += (last === '' ? '0.' : '.');
  } else if ('+-*/'.includes(k)) {
    if (!calcExpr && k !== '-') return;
    if (/[+\-*/]$/.test(calcExpr)) calcExpr = calcExpr.slice(0, -1);
    calcExpr += k;
  } else { calcExpr += k; }
  refreshCalc();
}
function openCalcSheet() {
  const keys = [
    ['C', 'fn'], ['DEL', 'fn'], ['%', 'fn'], ['/', 'op'],
    ['7', ''], ['8', ''], ['9', ''], ['*', 'op'],
    ['4', ''], ['5', ''], ['6', ''], ['-', 'op'],
    ['1', ''], ['2', ''], ['3', ''], ['+', 'op'],
    ['0', 'zero'], ['.', 'dot'], ['=', 'eq wide'],
  ];
  const label = { C: 'مسح', DEL: '⌫', '%': '٪', '/': '÷', '*': '×', '-': '−', '+': '+', '=': '=', '.': '.', '0': '٠' };
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">الحاسبة</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="calc-display"><div class="calc-expr" id="calc-expr">٠</div><div class="calc-res" id="calc-res"></div></div>
    <div class="calc-keys">${keys.map(([k, cls]) => `<button class="ck ${cls}" data-k="${k}" aria-label="${label[k] || k}">${label[k] || toAr(k)}</button>`).join('')}</div>
    <p class="caption" style="margin-top:10px">حاسبة محلية بالكامل، لا تُرسل أي أرقام لأي جهة.</p>`);
  refreshCalc();
  sheetEl.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => calcPress(b.dataset.k)));
  const onKey = (e) => {
    if (!sheetEl.classList.contains('open')) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) calcPress(k);
    else if (k === '.' || k === ',' ) calcPress('.');
    else if (k === '+' || k === '-' || k === '*' || k === '/') calcPress(k);
    else if (k === 'Enter' || k === '=') { e.preventDefault(); calcPress('='); }
    else if (k === 'Backspace') { e.preventDefault(); calcPress('DEL'); }
    else if (k === 'Escape') closeSheet();
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);
  const obs = new MutationObserver(() => {
    if (!sheetEl.classList.contains('open')) { document.removeEventListener('keydown', onKey); obs.disconnect(); }
  });
  obs.observe(sheetEl, { attributes: true, attributeFilter: ['class'] });
}

// ---------- حكمة اليوم ----------
const HIKAM_LIKES_KEY = 'adhkar.hikam.likes.v1';
const HIKAM_NOTIF_KEY = 'adhkar.hikam.notif.v1';
let hikamLikes = loadJSON(HIKAM_LIKES_KEY, []);
const saveHikamLikes = () => saveJSON(HIKAM_LIKES_KEY, hikamLikes);
const isHikamLiked = (id) => hikamLikes.includes(id);
const DAY_MS = 86400000;
const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
const hikamForDate = (d) => HIKAM[((dayNumber(d) % HIKAM.length) + HIKAM.length) % HIKAM.length];
const hikamDayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

function hikamSource(it) {
  return it.kind === 'quran' ? `سورة ${it.surah} — الآية ${toAr(it.a)}` : `${it.book} (${toAr(it.num)}) — ${it.grade}`;
}
function hikamVerse(it) { const v = HIKAM_PAIR[it.id]; return v ? HIKAM_VERSES.find((x) => x.id === v) : null; }
function verseHTML(it, cls) {
  const v = hikamVerse(it);
  if (!v) return '';
  return `<div class="${cls}"><p class="quran-text pair-ayah">${esc(v.text)}</p><div class="pair-src">سورة ${esc(v.surah)} — الآية ${toAr(v.a)} — ${srcBtn('https://quran.com/' + v.s + '/' + v.a, 'سورة ' + v.surah + ' — الآية ' + toAr(v.a))}</div></div>`;
}
function hikamLink(it) { return it.kind === 'quran' ? `https://quran.com/${it.s}/${it.a}` : it.link; }
function hikamDateLabel(d) {
  try { return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(d); } catch { return ''; }
}
function toggleHikamLike(id) {
  hikamLikes = isHikamLiked(id) ? hikamLikes.filter((x) => x !== id) : [...hikamLikes, id];
  saveHikamLikes();
  if (navigator.vibrate) navigator.vibrate(12);
}
function hikamNotif() { return loadJSON(HIKAM_NOTIF_KEY, { on: false, h: 8, m: 0, last: '' }); }
function saveHikamNotif(s) { saveJSON(HIKAM_NOTIF_KEY, s); }

function wisdomCardHTML() {
  const it = hikamForDate(new Date());
  const liked = isHikamLiked(it.id);
  const n = hikamNotif();
  return `<section class="wisdom">
    <div class="wc-head">
      <span class="wc-badge">حكمة اليوم</span>
      <button class="wc-more" id="wisdom-history">السجل${n.on ? ` · تنبيه ${timeText(n.h, n.m)}` : ''}</button>
    </div>
    <p class="wc-text">${esc(it.text)}</p>
    ${verseHTML(it, 'pair')}
    <div class="wc-foot">
      <span class="wc-src">${esc(hikamSource(it))}</span>
      <span class="wc-actions">
        <span class="wc-link">${srcBtn(hikamLink(it), hikamSource(it))}</span>
        <button class="like ${liked ? 'on' : ''}" id="wisdom-like" aria-pressed="${liked ? 'true' : 'false'}" aria-label="إعجاب">${liked ? '♥' : '♡'}</button>
      </span>
    </div>
  </section>`;
}
function wireWisdom() {
  const lb = $('#wisdom-like');
  if (lb) lb.addEventListener('click', () => { toggleHikamLike(hikamForDate(new Date()).id); renderHome(); });
  const hb = $('#wisdom-history');
  if (hb) hb.addEventListener('click', () => openWisdomSheet(false));
}

function openWisdomSheet(likedOnly) {
  const n = hikamNotif();
  const today = new Date();
  const rows = [];
  for (let i = 0; i < HIKAM.length; i++) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const it = hikamForDate(d);
    if (likedOnly && !isHikamLiked(it.id)) continue;
    rows.push({ d, it, isToday: i === 0 });
  }
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  openSheet(`
    <div class="sheet-head"><h2 class="sheet-title">حكمة اليوم</h2><button class="sheet-close" data-close aria-label="إغلاق">×</button></div>
    <div class="notif-box">
      <div class="nb-row">
        <span class="nb-label">تنبيه يومي بالحكمة<small>${n.on ? `الساعة ${timeText(n.h, n.m)}` : 'غير مفعّل'}</small></span>
        <button class="switch ${n.on ? 'on' : ''}" id="hikam-notif" aria-label="تفعيل تنبيه الحكمة"></button>
      </div>
      ${n.on ? `<div class="alarm-inputs" style="justify-content:flex-start;margin:8px 0 0">
        <select id="hikam-h" aria-label="الساعة">${hours.map((x) => `<option value="${x}" ${x === (n.h % 12 || 12) ? 'selected' : ''}>${toAr(pad2(x))}</option>`).join('')}</select>
        <span class="alarm-colon">:</span>
        <select id="hikam-m" aria-label="الدقيقة">${Array.from({ length: 60 }, (_, i) => i).map((x) => `<option value="${x}" ${x === n.m ? 'selected' : ''}>${toAr(pad2(x))}</option>`).join('')}</select>
        <div class="merid"><button data-hmer="am" class="${n.h < 12 ? 'sel' : ''}">ص</button><button data-hmer="pm" class="${n.h >= 12 ? 'sel' : ''}">م</button></div>
      </div>` : ''}
      ${n.blocked && !n.on ? '<p class="caption" style="margin:8px 0 0;color:#a2402f">المتصفح رفض إذن الإشعارات. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات، ثم فعّل التنبيه.</p>' : ''}
      <p class="caption" style="margin:8px 0 0">التنبيه يظهر إذا كان التطبيق مفتوحًا في وقته، أو أول ما تفتحه بعد الوقت. لا يعمل والتطبيق مغلق تمامًا — هذا قيد المتصفحات، ولا يعوّض منبه الهاتف.</p>
    </div>
    <div class="chips">
      <button class="chip ${likedOnly ? '' : 'active'}" data-hfilter="all">كل الأيام</button>
      <button class="chip ${likedOnly ? 'active' : ''}" data-hfilter="liked">المفضلة (${fmt(hikamLikes.length)})</button>
    </div>
    <p class="caption">حكمة كل يوم ثابتة، فما فاتك يوم تجده هنا في أي وقت. المجموعة ${fmt(HIKAM.length)} حكمة موثقة، بعضها تصحبه آية في الموضوع نفسه، وتعمل دون اتصال.</p>
    ${rows.map(({ d, it, isToday }) => `<article class="hrow ${isToday ? 'today' : ''}">
      <div class="hr-head"><span class="hr-date">${esc(hikamDateLabel(d))}${isToday ? ' · اليوم' : ''}</span>
        <button class="like ${isHikamLiked(it.id) ? 'on' : ''}" data-hlike="${it.id}" aria-label="إعجاب">${isHikamLiked(it.id) ? '♥' : '♡'}</button></div>
      <p class="hr-text">${esc(it.text)}</p>
      ${verseHTML(it, 'pair small')}
      <div class="hr-foot"><span class="hr-src">${esc(hikamSource(it))}</span>${srcBtn(hikamLink(it), hikamSource(it))}</div>
    </article>`).join('') || '<p class="caption">لا مفضلة بعد — اضغط القلب على أي حكمة.</p>'}`);
  $('#hikam-notif').addEventListener('click', async () => {
    const cur = hikamNotif();
    if (cur.on) { cur.on = false; saveHikamNotif(cur); openWisdomSheet(likedOnly); return; }
    let granted = false;
    if ('Notification' in window) {
      try { granted = (await Notification.requestPermission()) === 'granted'; } catch { granted = false; }
    }
    cur.on = granted; cur.blocked = !granted;
    saveHikamNotif(cur);
    openWisdomSheet(likedOnly);
    if (granted) maybeShowHikamNotification();
  });
  const hSel = $('#hikam-h'), mSel = $('#hikam-m');
  if (hSel) hSel.addEventListener('change', (e) => { const c = hikamNotif(); const v = Number(e.target.value) % 12; c.h = c.h >= 12 ? v + 12 : v; saveHikamNotif(c); openWisdomSheet(likedOnly); });
  if (mSel) mSel.addEventListener('change', (e) => { const c = hikamNotif(); c.m = Number(e.target.value); saveHikamNotif(c); openWisdomSheet(likedOnly); });
  sheetEl.querySelectorAll('[data-hmer]').forEach((b) => b.addEventListener('click', () => {
    const c = hikamNotif(); const pm = b.dataset.hmer === 'pm';
    c.h = (c.h % 12) + (pm ? 12 : 0); saveHikamNotif(c); openWisdomSheet(likedOnly);
  }));
  sheetEl.querySelectorAll('[data-hfilter]').forEach((b) => b.addEventListener('click', () => openWisdomSheet(b.dataset.hfilter === 'liked')));
  sheetEl.querySelectorAll('[data-hlike]').forEach((b) => b.addEventListener('click', () => { toggleHikamLike(b.dataset.hlike); openWisdomSheet(likedOnly); }));
}

function maybeShowHikamNotification() {
  const s = hikamNotif();
  if (!s.on) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date();
  const target = new Date(now); target.setHours(s.h, s.m, 0, 0);
  if (now < target) return;
  if (s.last === hikamDayKey(now)) return;
  const it = hikamForDate(now);
  const body = it.text.length > 120 ? it.text.slice(0, 120) + '…' : it.text;
  try { new Notification('حكمة اليوم', { body: `${body}\n${hikamSource(it)}`, tag: 'adhkar-hikam', icon: 'icon-192.png', dir: 'rtl' }); } catch {}
  s.last = hikamDayKey(now); saveHikamNotif(s);
}
setInterval(maybeShowHikamNotification, 60000);
setTimeout(maybeShowHikamNotification, 5000);

// ---------- تواصل عبر واتساب (الرقم يُحدَّث بعد تأكيده) ----------
const CONTACT_WA = '201009879372';
const CONTACT_WA_TEXT = 'السلام عليكم، عندي ملاحظة على تطبيق أذكاري';
const ICON_WA = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2.4c-5.3 0-9.6 4.3-9.6 9.6 0 1.7.44 3.36 1.28 4.82L2.4 21.6l4.9-1.28a9.56 9.56 0 0 0 4.74 1.25h.01c5.3 0 9.6-4.3 9.6-9.6 0-2.56-1-4.97-2.81-6.78a9.53 9.53 0 0 0-6.8-2.8zm0 17.5h-.01a7.94 7.94 0 0 1-4.05-1.11l-.29-.17-3.01.79.8-2.94-.19-.3a7.9 7.9 0 0 1-1.21-4.21c0-4.4 3.58-7.98 7.98-7.98 2.13 0 4.13.83 5.64 2.34a7.93 7.93 0 0 1 2.34 5.65c0 4.4-3.58 7.93-8 7.93zm4.38-5.95c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.92-1.19-.71-.63-1.19-1.41-1.33-1.65-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32.98 2.48.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28z"/></svg>`;

function renderContact() {
  const el = $('#contact');
  if (!el) return;
  const href = `https://wa.me/${CONTACT_WA}?text=${encodeURIComponent(CONTACT_WA_TEXT)}`;
  el.innerHTML = `<a class="wa" href="${href}" target="_blank" rel="noopener">
    <span class="wa-ic">${ICON_WA}</span>
    <span class="wa-body"><b>تواصل مع الدعم</b><small>عبر واتساب — اقتراح، ملاحظة، أو خطأ في نص</small></span>
    <span class="wa-arrow" aria-hidden="true">‹</span>
  </a>`;
}
renderContact();

render();
