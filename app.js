'use strict';
const $ = (s, r = document) => r.querySelector(s);
const fmt = (n) => Number(n).toLocaleString('ar-EG');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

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
const srcLink = (d) => d.link ? `<a class="ext" href="${d.link}" target="_blank" rel="noopener">المصدر</a>` : '';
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
  $('#view-title').textContent = { home: 'أذكاري', adhkar: 'الأذكار الموثقة', quran: 'القرآن الكريم', khatma: 'متابعة ختمة القرآن', tasbeeh: 'السبحة', qibla: 'اتجاه القبلة', hijri: 'التقويم الهجري', about: 'عن التطبيق' }[view];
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
    <section id="prayer-card"></section>
    <div class="shortcuts">
      <button class="sc" data-nav="quran"><span class="sc-ic">۞</span>القرآن</button>
      <button class="sc" data-nav="adhkar"><span class="sc-ic">✦</span>الأذكار</button>
      <button class="sc" data-nav="tasbeeh"><span class="sc-ic">●</span>السبحة</button>
      <button class="sc" data-nav="khatma"><span class="sc-ic">✓</span>الختمة</button>
      <button class="sc" data-goto-surah="${mark ? mark.surah : 1}"><span class="sc-ic">❖</span>${mark ? 'أكمل القراءة' : 'ابدأ القراءة'}</button>
      <button class="sc" data-nav="qibla"><span class="sc-ic">🕋</span>القبلة</button>
      <button class="sc" data-nav="hijri"><span class="sc-ic">☾</span>التاريخ الهجري</button>
      <button class="sc" data-nav="about"><span class="sc-ic">؟</span>عن التطبيق</button>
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
    <button class="tasbeeh-btn" id="tcount" aria-label="عد"><span class="tb-num">${fmt(t.count)}</span><span class="tb-tgt">${t.target ? `من ${fmt(t.target)}` : 'بلا هدف'}</span></button>
    <div class="chips">${[33, 100, 1000, 0].map((x) => `<button class="chip ${x === t.target ? 'sel' : ''}" data-target="${x}">${x === 0 ? 'بلا هدف' : fmt(x)}</button>`).join('')}</div>
    <div class="foot-row"><span class="caption">المجموع الكلي: ${fmt(t.total)}</span><button class="btn ghost small" id="treset">تصفير العدّاد</button></div>`;
  const btn = $('#tcount');
  btn.addEventListener('click', () => {
    t.count++; t.total++;
    if (t.target && t.count >= t.target) { t.count = 0; if (navigator.vibrate) navigator.vibrate(80); }
    else if (navigator.vibrate) navigator.vibrate(15);
    save();
    btn.querySelector('.tb-num').textContent = fmt(t.count);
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
    </ul>
    <h2 class="section">تنزيل تطبيق أندرويد (APK)</h2>
    <p class="note">نسخة أندرويد مبنية من هذا التطبيق نفسه (TWA عبر PWABuilder). نزّل الملف وثبّته مباشرة؛ قد يطلب أندرويد السماح بالتثبيت من مصادر خارج المتجر.</p>
    <div class="btnrow">
      <a class="ext" href="adhkari.apk" download>تحميل APK (أندرويد)</a>
    </div>
    <h2 class="section">مصادر خارجية</h2>
    <div class="btnrow">
      <a class="ext" href="https://sunnah.com/" target="_blank" rel="noopener">موقع Sunnah.com</a>
      <a class="ext" href="https://tanzil.net/" target="_blank" rel="noopener">مشروع Tanzil</a>
      <a class="ext" href="https://alquran.cloud/" target="_blank" rel="noopener">واجهة AlQuran Cloud</a>
      <a class="ext" href="https://aladhan.com/prayer-times-api" target="_blank" rel="noopener">واجهة Aladhan للمواقيت</a>
      <a class="ext" href="https://www.amirifont.org/" target="_blank" rel="noopener">خط أميري (رخصة OFL)</a>
    </div>
    <div class="offline-note">هذا التطبيق مجاني وغير ربحي، ولا يجمع أي بيانات.</div>`;
}

render();
