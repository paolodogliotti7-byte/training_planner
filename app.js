'use strict';

// ---------- Configurazione ----------
const SPORTS = {
  pesi:  { emoji: '🏋️', color: '#7e57c2' },
  nuoto: { emoji: '🏊', color: '#1e88e5' },
  corsa: { emoji: '🏃', color: '#e53935' },
  bici:  { emoji: '🚴', color: '#43a047' },
  altro: { emoji: '🎯', color: '#ef6c00' },
};
const SLOT_DEFAULT_TIME = { pre: '07:00', lunch: '13:00', post: '18:30' };
const DAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const KEY = 'planner-v3';
const KEY_RACES = 'planner-v3-races';

// ---------- Utilità ----------
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const isWeekend = s => [0, 6].indexOf(parse(s).getDay()) >= 0;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const daysTo = s => Math.round((parse(s) - parse(iso(new Date()))) / 86400000);

function fmtDur(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + 'h' + (m ? pad(m) : '') : m + "'";
}
function monthShort(d) { return d.toLocaleDateString('it-IT', { month: 'short' }); }
// es. "14–20 dic" oppure "28 dic – 3 gen" (senza anno)
function shortRange(monday) {
  const a = monday, b = addDays(monday, 6);
  return a.getMonth() === b.getMonth()
    ? a.getDate() + '–' + b.getDate() + ' ' + monthShort(b)
    : a.getDate() + ' ' + monthShort(a) + ' – ' + b.getDate() + ' ' + monthShort(b);
}
// es. "mar 22 dic 2026"
function fmtDateShort(s) {
  const d = parse(s);
  return DAYS[d.getDay()].toLowerCase() + ' ' + d.getDate() + ' ' + monthShort(d) + ' ' + d.getFullYear();
}
function fmtLong(s) {
  return parse(s).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// ---------- Dati ----------
function loadArr(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(d)) return d;
  } catch (e) { /* nessun dato salvato */ }
  return [];
}
let workouts = loadArr(KEY);
let races = loadArr(KEY_RACES);
function save() { localStorage.setItem(KEY, JSON.stringify(workouts)); }
function saveRaces() { localStorage.setItem(KEY_RACES, JSON.stringify(races)); }

// zona della casella: 'pre' (alto), 'lunch' (centro), 'post' (basso)
function zoneOf(w) {
  if (isWeekend(w.date)) {
    const h = parseInt((w.time || '08:00').split(':')[0], 10);
    return h < 12 ? 'pre' : h < 15 ? 'lunch' : 'post';
  }
  return w.slot || 'pre';
}

// copia di un allenamento su un'altra data (adatta l'orario se si passa da feriale a weekend)
function cloneTo(w, date) {
  const c = Object.assign({}, w, { id: uid(), date: date });
  if (!isWeekend(w.date) && isWeekend(date)) c.time = SLOT_DEFAULT_TIME[w.slot || 'pre'];
  return c;
}

// ---------- Stato ----------
let weekStart = mondayOf(new Date());
let editingId = null;
let editingRace = null;
let copySource = null;
let ignoreClickUntil = 0;

// ---------- Overlay ----------
function showOverlay(id, on) {
  $(id).hidden = !on;
  document.body.classList.toggle('lock', !!document.querySelector('.overlay:not([hidden])'));
}
function openSheet(title, items) {
  $('sheetTitle').textContent = title;
  const box = $('sheetBtns');
  box.innerHTML = '';
  items.forEach(function (it) {
    const b = mk('button', it.danger ? 'danger' : '', it.label);
    b.type = 'button';
    b.onclick = function () { showOverlay('sheet', false); it.fn(); };
    box.appendChild(b);
  });
  showOverlay('sheet', true);
}

// ---------- Disegno della settimana ----------
function weekDates() {
  const out = [];
  for (let i = 0; i < 7; i++) out.push(iso(addDays(weekStart, i)));
  return out;
}

function renderWeek() {
  const end = addDays(weekStart, 6);
  const sameMonth = weekStart.getMonth() === end.getMonth();
  $('weekLabel').textContent = (sameMonth
    ? weekStart.getDate() + '–' + end.getDate() + ' ' + monthShort(end)
    : weekStart.getDate() + ' ' + monthShort(weekStart) + ' – ' + end.getDate() + ' ' + monthShort(end))
    + ' ' + end.getFullYear();
  const today = iso(new Date());
  const box = $('week');
  box.innerHTML = '';
  const dates = weekDates();
  dates.forEach(function (date) { box.appendChild(buildDay(date, date === today)); });
  renderSummary(dates);
}

function buildDay(date, isToday) {
  const d = parse(date);
  const row = mk('div', 'dayrow' + (isToday ? ' today' : '') + (isWeekend(date) ? ' weekend' : ''));
  row.dataset.date = date;

  const label = mk('div', 'daylabel');
  label.appendChild(mk('span', '', DAYS[d.getDay()]));
  label.appendChild(mk('b', '', String(d.getDate())));

  const zones = { pre: mk('div', 'zone'), lunch: mk('div', 'zone'), post: mk('div', 'zone') };
  races
    .filter(function (r) { return r.date === date; })
    .forEach(function (r) { zones.pre.appendChild(raceStrip(r)); });
  workouts
    .filter(function (w) { return w.date === date; })
    .sort(function (a, b) { return (a.time || '').localeCompare(b.time || ''); })
    .forEach(function (w) { zones[zoneOf(w)].appendChild(workoutStrip(w)); });

  const slots = mk('div', 'dayslots');
  slots.appendChild(zones.pre);
  slots.appendChild(zones.lunch);
  slots.appendChild(zones.post);

  row.appendChild(label);
  row.appendChild(slots);

  row.addEventListener('click', function () {
    if (Date.now() < ignoreClickUntil) return;
    openForm({ date: date });
  });
  return row;
}

function raceStrip(r) {
  const s = mk('div', 'strip race');
  s.appendChild(mk('span', '', '🏁'));
  s.appendChild(mk('span', 'st-title', r.name));
  s.addEventListener('click', function (e) { e.stopPropagation(); showTab('races'); });
  return s;
}

function workoutStrip(w) {
  const s = SPORTS[w.sport] || SPORTS.altro;
  const strip = mk('div', 'strip');
  strip.style.background = s.color;
  if (isWeekend(w.date) && w.time) strip.appendChild(mk('span', 'st-time', w.time));
  const title = (w.sport === 'altro' && w.otherName ? w.otherName + ' · ' : '') + w.title;
  strip.appendChild(mk('span', '', s.emoji));
  strip.appendChild(mk('span', 'st-title', title));
  const dur = fmtDur(w.duration);
  if (dur) strip.appendChild(mk('span', 'st-dur', dur));
  const n = w.intensity || 2;
  strip.appendChild(mk('span', 'st-int', '●'.repeat(n) + '○'.repeat(3 - n)));
  attachPress(strip, w);
  return strip;
}

function openWorkoutMenu(w) {
  openSheet(w.title, [
    { label: '✏️ Modifica', fn: function () { openForm({ workout: w }); } },
    { label: '📋 Copia in un altro giorno', fn: function () { openCopy(w); } },
    { label: '🗑 Elimina', danger: true, fn: function () { deleteWorkout(w); } },
  ]);
}

function deleteWorkout(w) {
  if (!confirm('Eliminare "' + w.title + '"?')) return;
  workouts = workouts.filter(function (x) { return x.id !== w.id; });
  save();
  renderWeek();
}

function moveWorkout(w, date) {
  const i = workouts.findIndex(function (x) { return x.id === w.id; });
  if (i < 0) return;
  const c = cloneTo(w, date);
  c.id = w.id;               // è uno spostamento, non una copia
  workouts[i] = c;
  save();
  renderWeek();
}

// ---------- Pressione lunga e trascinamento ----------
//  - tocco breve: modifica
//  - tieni premuto ~0,5 s: l'allenamento si solleva
//      · trascina su un altro giorno e rilascia: spostamento
//      · rilascia senza muoverti: menu Modifica / Copia / Elimina
let drag = null;
let scrollTimer = null;

function attachPress(strip, w) {
  strip.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  strip.addEventListener('pointerdown', function (e) {
    if (drag) return;
    drag = {
      w: w, el: strip,
      sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      lifted: false, moved: false, ghost: null, target: null, timer: null,
    };
    drag.timer = setTimeout(lift, 450);
  });
  strip.addEventListener('click', function (e) {
    e.stopPropagation();
    if (Date.now() < ignoreClickUntil) return;
    openForm({ workout: w });
  });
}

function lift() {
  if (!drag) return;
  drag.timer = null;
  drag.lifted = true;
  const g = drag.el.cloneNode(true);
  g.className = 'strip ghost';
  g.style.width = drag.el.offsetWidth + 'px';
  document.body.appendChild(g);
  drag.ghost = g;
  drag.el.classList.add('lifted');
  if (navigator.vibrate) navigator.vibrate(15);
  moveGhost();
  scrollTimer = setInterval(autoScroll, 16);
}

function moveGhost() {
  if (!drag || !drag.ghost) return;
  drag.ghost.style.transform =
    'translate(' + (drag.x - drag.ghost.offsetWidth / 2) + 'px,' + (drag.y - 30) + 'px)';
}

function updateTarget() {
  document.querySelectorAll('.dayrow.droptarget').forEach(function (r) { r.classList.remove('droptarget'); });
  const hit = document.elementFromPoint(drag.x, drag.y);
  const row = hit ? hit.closest('.dayrow') : null;
  drag.target = row ? row.dataset.date : null;
  if (row) row.classList.add('droptarget');
}

function autoScroll() {
  if (!drag || !drag.lifted) return;
  if (drag.y < 90) window.scrollBy(0, -14);
  else if (drag.y > window.innerHeight - 110) window.scrollBy(0, 14);
  updateTarget();
}

function endDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  clearInterval(scrollTimer);
  if (drag.ghost) drag.ghost.remove();
  drag.el.classList.remove('lifted');
  document.querySelectorAll('.dayrow.droptarget').forEach(function (r) { r.classList.remove('droptarget'); });
  drag = null;
}

window.addEventListener('pointermove', function (e) {
  if (!drag) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  const dist = Math.hypot(drag.x - drag.sx, drag.y - drag.sy);
  if (!drag.lifted) {
    // il dito si è mosso prima della pressione lunga: è un normale scorrimento
    if (dist > 10) { clearTimeout(drag.timer); drag = null; }
    return;
  }
  if (dist > 14) drag.moved = true;
  moveGhost();
  updateTarget();
});

window.addEventListener('pointerup', function () {
  if (!drag) return;
  const d = drag;
  endDrag();
  if (!d.lifted) return;                 // tocco breve: ci pensa il click (modifica)
  ignoreClickUntil = Date.now() + 700;
  if (d.moved) {
    if (d.target && d.target !== d.w.date) moveWorkout(d.w, d.target);
  } else {
    openWorkoutMenu(d.w);
  }
});
window.addEventListener('pointercancel', endDrag);

// blocca lo scorrimento della pagina mentre l'allenamento è sollevato
document.addEventListener('touchmove', function (e) {
  if (drag && drag.lifted) e.preventDefault();
}, { passive: false });

// ---------- Riepilogo settimanale ----------
function renderSummary(dates) {
  const ws = workouts.filter(function (w) { return dates.indexOf(w.date) >= 0; });
  let total = 0, hard = 0;
  const per = {};
  ws.forEach(function (w) {
    const k = SPORTS[w.sport] ? w.sport : 'altro';
    per[k] = (per[k] || 0) + (w.duration || 0);
    total += w.duration || 0;
    if (w.intensity === 3) hard++;
  });

  const box = $('summary');
  box.innerHTML = '';
  const top = mk('div', 'sum-top');
  top.appendChild(mk('span', 'sum-total', '⏱ ' + (fmtDur(total) || '0h')));
  top.appendChild(mk('span', 'sum-meta',
    ws.length + (ws.length === 1 ? ' sessione' : ' sessioni') + ' · ' + hard + (hard === 1 ? ' dura' : ' dure')));
  box.appendChild(top);

  if (ws.length) {
    const chips = mk('div', 'chips');
    Object.keys(SPORTS).forEach(function (k) {
      if (per[k] === undefined) return;
      const c = mk('span', 'chip', SPORTS[k].emoji + ' ' + (fmtDur(per[k]) || '–'));
      c.style.background = SPORTS[k].color;
      chips.appendChild(c);
    });
    box.appendChild(chips);
  }
}

// ---------- Countdown gare ----------
function renderCountdown() {
  const box = $('countdown');
  box.innerHTML = '';
  const up = races
    .filter(function (r) { return daysTo(r.date) >= 0; })
    .sort(function (a, b) { return a.date.localeCompare(b.date); });
  box.hidden = up.length === 0;
  up.forEach(function (r) {
    const n = daysTo(r.date);
    const c = mk('button', 'race-card');
    c.type = 'button';
    c.appendChild(mk('span', 'rc-days', n === 0 ? 'Oggi!' : String(n)));
    c.appendChild(mk('span', 'rc-unit', n === 0 ? '' : (n === 1 ? 'giorno' : 'giorni')));
    c.appendChild(mk('span', 'rc-name', r.name));
    c.addEventListener('click', function () { showTab('races'); });
    box.appendChild(c);
  });
}

// ---------- Pop-up allenamento ----------
function getSport() { return document.querySelector('input[name="fSport"]:checked').value; }
function setSport(v) { document.querySelector('input[name="fSport"][value="' + v + '"]').checked = true; }

function syncForm() {
  const altro = getSport() === 'altro';
  $('otherRow').hidden = !altro;
  $('fOther').required = altro;
  const we = !!$('fDate').value && isWeekend($('fDate').value);
  $('slotRow').hidden = we;
  $('timeRow').hidden = !we;
}

function openForm(opts) {
  const w = opts.workout || null;
  editingId = w ? w.id : null;
  $('wTitle').textContent = w ? 'Modifica allenamento' : 'Nuovo allenamento';
  $('fDate').value = w ? w.date : opts.date;
  setSport(w ? (SPORTS[w.sport] ? w.sport : 'altro') : 'bici');
  $('fOther').value = w ? (w.otherName || '') : '';
  $('fTitle').value = w ? w.title : '';
  const dur = w ? (w.duration || 0) : 0;
  $('fH').value = dur ? Math.floor(dur / 60) : '';
  $('fM').value = dur ? dur % 60 : '';
  $('fSlot').value = w ? (w.slot || 'pre') : 'pre';
  $('fTime').value = w ? (w.time || '08:00') : '08:00';
  document.querySelector('input[name="fInt"][value="' + (w ? (w.intensity || 2) : 2) + '"]').checked = true;
  $('fNotes').value = w ? (w.notes || '') : '';
  syncForm();
  showOverlay('modal', true);
}
function closeForm() { showOverlay('modal', false); }

document.querySelectorAll('input[name="fSport"]').forEach(function (r) {
  r.addEventListener('change', syncForm);
});
$('fDate').addEventListener('change', syncForm);
$('wCancel').addEventListener('click', closeForm);
$('modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeForm(); });
$('sheetCancel').addEventListener('click', function () { showOverlay('sheet', false); });
$('sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') showOverlay('sheet', false); });

$('wForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const date = $('fDate').value;
  if (!date) return;
  const sport = getSport();
  const w = {
    id: editingId || uid(),
    date: date,
    sport: sport,
    otherName: sport === 'altro' ? $('fOther').value.trim() : '',
    title: $('fTitle').value.trim(),
    duration: (parseInt($('fH').value, 10) || 0) * 60 + (parseInt($('fM').value, 10) || 0),
    intensity: parseInt(document.querySelector('input[name="fInt"]:checked').value, 10),
    notes: $('fNotes').value.trim(),
  };
  if (isWeekend(date)) {
    w.time = $('fTime').value || '08:00';
    w.slot = zoneOf(w);
  } else {
    w.slot = $('fSlot').value;
    w.time = SLOT_DEFAULT_TIME[w.slot];
  }
  const i = workouts.findIndex(function (x) { return x.id === w.id; });
  if (i >= 0) workouts[i] = w; else workouts.push(w);
  save();
  closeForm();
  weekStart = mondayOf(parse(date));
  renderWeek();
});

// ---------- Copia di un allenamento (chiede solo la data) ----------
function updateCopyLabel() {
  const v = $('copyDate').value;
  $('copyDateLabel').textContent = v ? fmtDateShort(v) : '';
}
function openCopy(w) {
  copySource = w;
  $('copyTitle').textContent = 'Copia: ' + w.title;
  $('copyDate').value = iso(addDays(parse(w.date), 1));
  updateCopyLabel();
  showOverlay('copyModal', true);
}
$('copyDate').addEventListener('input', updateCopyLabel);
$('copyDate').addEventListener('change', updateCopyLabel);
$('copyCancel').addEventListener('click', function () { showOverlay('copyModal', false); });
$('copyModal').addEventListener('click', function (e) { if (e.target.id === 'copyModal') showOverlay('copyModal', false); });
$('copyForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const date = $('copyDate').value;
  if (!date || !copySource) return;
  workouts.push(cloneTo(copySource, date));
  save();
  showOverlay('copyModal', false);
  weekStart = mondayOf(parse(date));
  renderWeek();
});

// ---------- Copia della settimana visualizzata in un'altra settimana ----------
function copyWeekTo(destStart) {
  const dates = weekDates();
  const src = workouts.filter(function (w) { return dates.indexOf(w.date) >= 0; });
  if (!src.length) { alert('La settimana che stai guardando è vuota.'); return; }
  const diff = Math.round((destStart - weekStart) / 86400000);
  if (diff === 0) { alert('La settimana di destinazione è quella che stai guardando.'); return; }

  const destDates = dates.map(function (d) { return iso(addDays(parse(d), diff)); });
  const existing = workouts.filter(function (w) { return destDates.indexOf(w.date) >= 0; }).length;
  const dest = shortRange(destStart);
  const msg = existing
    ? 'La settimana ' + dest + ' ha già ' + existing + ' allenamenti. Aggiungere comunque i ' + src.length + ' copiati?'
    : 'Copiare i ' + src.length + ' allenamenti nella settimana ' + dest + '?';
  if (!confirm(msg)) return;

  src.forEach(function (w) { workouts.push(cloneTo(w, iso(addDays(parse(w.date), diff)))); });
  save();
  weekStart = destStart;
  renderWeek();
}

// ---------- Navigazione settimane e menu ----------
$('prevWeek').addEventListener('click', function () { weekStart = addDays(weekStart, -7); renderWeek(); });
$('nextWeek').addEventListener('click', function () { weekStart = addDays(weekStart, 7); renderWeek(); });
$('todayBtn').addEventListener('click', function () { weekStart = mondayOf(new Date()); renderWeek(); });
$('moreBtn').addEventListener('click', function () {
  const cur = mondayOf(new Date());
  const nxt = addDays(cur, 7);
  openSheet('Copia la settimana che stai guardando', [
    { label: '⧉ Copia settimana nella corrente (' + shortRange(cur) + ')', fn: function () { copyWeekTo(cur); } },
    { label: '⧉ Copia settimana nella prossima (' + shortRange(nxt) + ')', fn: function () { copyWeekTo(nxt); } },
  ]);
});

// ---------- Pagina Gare ----------
function resetRaceForm() {
  editingRace = null;
  $('rForm').reset();
  $('rSave').textContent = 'Aggiungi gara';
  $('rCancel').hidden = true;
}
function editRace(r) {
  editingRace = r.id;
  $('rName').value = r.name;
  $('rDate').value = r.date;
  $('rNotes').value = r.notes || '';
  $('rSave').textContent = 'Salva modifiche';
  $('rCancel').hidden = false;
  window.scrollTo(0, 0);
}
$('rCancel').addEventListener('click', resetRaceForm);
$('rForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const r = { id: editingRace || uid(), name: $('rName').value.trim(), date: $('rDate').value, notes: $('rNotes').value.trim() };
  if (!r.name || !r.date) return;
  const i = races.findIndex(function (x) { return x.id === r.id; });
  if (i >= 0) races[i] = r; else races.push(r);
  saveRaces();
  resetRaceForm();
  refresh();
});

function renderRaces() {
  const up = $('raceUpcoming'), past = $('racePast');
  up.innerHTML = '';
  past.innerHTML = '';
  races.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (r) {
    const n = daysTo(r.date);
    const li = mk('li');
    const info = mk('div', 'info');
    info.appendChild(mk('div', 'rname', r.name));
    info.appendChild(mk('div', 'rmeta', [fmtLong(r.date), r.notes].filter(Boolean).join(' · ')));
    li.appendChild(info);
    if (n >= 0) li.appendChild(mk('div', 'rdays', n === 0 ? 'Oggi' : n + ' gg'));
    const del = mk('button', '', '🗑');
    del.type = 'button';
    del.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!confirm('Eliminare "' + r.name + '"?')) return;
      races = races.filter(function (x) { return x.id !== r.id; });
      if (editingRace === r.id) resetRaceForm();
      saveRaces();
      refresh();
    });
    li.appendChild(del);
    li.addEventListener('click', function () { editRace(r); });
    if (n >= 0) up.appendChild(li); else past.insertBefore(li, past.firstChild);
  });
  if (!up.children.length) up.appendChild(mk('li', 'empty', 'Nessuna gara in programma'));
  if (!past.children.length) past.appendChild(mk('li', 'empty', 'Nessuna gara passata'));
}

// ---------- Backup ----------
$('exportBtn').addEventListener('click', async function () {
  const name = 'training-backup-' + iso(new Date()) + '.json';
  const file = new File([JSON.stringify({ version: 7, workouts: workouts, races: races }, null, 2)],
    name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { /* annullato */ }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
});
$('importFile').addEventListener('change', function (e) {
  const f = e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = function () {
    try {
      const d = JSON.parse(reader.result);
      if (!d || !Array.isArray(d.workouts) || !Array.isArray(d.races)) throw new Error('formato non riconosciuto');
      if (!confirm('Sostituire i dati attuali con ' + d.workouts.length + ' allenamenti e ' + d.races.length + ' gare?')) return;
      workouts = d.workouts;
      races = d.races;
      save();
      saveRaces();
      refresh();
    } catch (err) {
      alert('File non valido: ' + err.message);
    }
  };
  reader.readAsText(f);
  e.target.value = '';
});

// ---------- Schede e avvio ----------
function showTab(name) {
  ['week', 'races', 'data'].forEach(function (n) { $('page-' + n).hidden = n !== name; });
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.tab === name);
  });
  window.scrollTo(0, 0);
}
document.querySelectorAll('#tabs button').forEach(function (b) {
  b.addEventListener('click', function () { showTab(b.dataset.tab); });
});

function refresh() {
  renderWeek();
  renderCountdown();
  renderRaces();
}
document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });

refresh();
$('status').textContent = 'v8 · ok';

// ---------- Offline (service worker) ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js')
    .then(function () { return navigator.serviceWorker.ready; })
    .then(function () { $('status').textContent = 'v8 · ok · offline pronto'; })
    .catch(function (err) { $('status').textContent = 'v8 · ok · offline NON attivo: ' + err.message; });
}