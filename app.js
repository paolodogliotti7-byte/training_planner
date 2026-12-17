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

// ---------- Utilità ----------
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const isWeekend = s => [0, 6].indexOf(parse(s).getDay()) >= 0;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function fmtDur(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + 'h' + (m ? pad(m) : '') : m + "'";
}
function rangeLabel(a, b) {
  const mon = d => d.toLocaleDateString('it-IT', { month: 'short' });
  return a.getMonth() === b.getMonth()
    ? a.getDate() + '–' + b.getDate() + ' ' + mon(b) + ' ' + b.getFullYear()
    : a.getDate() + ' ' + mon(a) + ' – ' + b.getDate() + ' ' + mon(b) + ' ' + b.getFullYear();
}
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// ---------- Dati ----------
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(d)) return d;
  } catch (e) { /* nessun dato salvato */ }
  return [];
}
let workouts = load();
function save() { localStorage.setItem(KEY, JSON.stringify(workouts)); }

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
    const b = mk('button', '', it.label);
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
  $('weekLabel').textContent = rangeLabel(weekStart, addDays(weekStart, 6));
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

  const label = mk('div', 'daylabel');
  label.appendChild(mk('span', '', DAYS[d.getDay()]));
  label.appendChild(mk('b', '', String(d.getDate())));

  const zones = { pre: mk('div', 'zone'), lunch: mk('div', 'zone'), post: mk('div', 'zone') };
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

  // tocco breve = modifica; pressione lunga = menu Modifica / Copia
  let timer = null, sx = 0, sy = 0;
  const cancel = function () { clearTimeout(timer); timer = null; };
  strip.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  strip.addEventListener('pointerdown', function (e) {
    sx = e.clientX; sy = e.clientY;
    timer = setTimeout(function () {
      timer = null;
      ignoreClickUntil = Date.now() + 700;
      openSheet(w.title, [
        { label: '✏️ Modifica', fn: function () { openForm({ workout: w }); } },
        { label: '📋 Copia in un altro giorno', fn: function () { openCopy(w); } },
      ]);
    }, 500);
  });
  strip.addEventListener('pointermove', function (e) {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { strip.addEventListener(t, cancel); });
  strip.addEventListener('click', function (e) {
    e.stopPropagation();
    if (Date.now() < ignoreClickUntil) return;
    openForm({ workout: w });
  });
  return strip;
}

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

// ---------- Pop-up allenamento ----------
function syncForm() {
  const altro = $('fSport').value === 'altro';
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
  $('fSport').value = w ? w.sport : 'bici';
  $('fOther').value = w ? (w.otherName || '') : '';
  $('fTitle').value = w ? w.title : '';
  const dur = w ? (w.duration || 0) : 0;
  $('fH').value = dur ? Math.floor(dur / 60) : '';
  $('fM').value = dur ? dur % 60 : '';
  $('fSlot').value = w ? (w.slot || 'pre') : 'pre';
  $('fTime').value = w ? (w.time || '08:00') : '08:00';
  document.querySelector('input[name="fInt"][value="' + (w ? (w.intensity || 2) : 2) + '"]').checked = true;
  $('fNotes').value = w ? (w.notes || '') : '';
  $('wDelete').hidden = !editingId;
  syncForm();
  showOverlay('modal', true);
}
function closeForm() { showOverlay('modal', false); }

$('fSport').addEventListener('change', syncForm);
$('fDate').addEventListener('change', syncForm);
$('wCancel').addEventListener('click', closeForm);
$('modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeForm(); });
$('sheetCancel').addEventListener('click', function () { showOverlay('sheet', false); });
$('sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') showOverlay('sheet', false); });

$('wDelete').addEventListener('click', function () {
  if (!confirm('Eliminare questo allenamento?')) return;
  workouts = workouts.filter(function (x) { return x.id !== editingId; });
  save();
  closeForm();
  renderWeek();
});

$('wForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const date = $('fDate').value;
  if (!date) return;
  const sport = $('fSport').value;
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
function openCopy(w) {
  copySource = w;
  $('copyTitle').textContent = 'Copia: ' + w.title;
  $('copyDate').value = iso(addDays(parse(w.date), 1));
  showOverlay('copyModal', true);
}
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

// ---------- Copia settimana ----------
function copyWeek() {
  const dates = weekDates();
  const src = workouts.filter(function (w) { return dates.indexOf(w.date) >= 0; });
  if (!src.length) { alert('Questa settimana è vuota.'); return; }
  const nextDates = dates.map(function (d) { return iso(addDays(parse(d), 7)); });
  const existing = workouts.filter(function (w) { return nextDates.indexOf(w.date) >= 0; }).length;
  const msg = existing
    ? 'La settimana successiva ha già ' + existing + ' allenamenti. Aggiungere comunque i ' + src.length + ' di questa settimana?'
    : 'Copiare i ' + src.length + ' allenamenti nella settimana successiva?';
  if (!confirm(msg)) return;
  src.forEach(function (w) { workouts.push(cloneTo(w, iso(addDays(parse(w.date), 7)))); });
  save();
  weekStart = addDays(weekStart, 7);
  renderWeek();
}

// ---------- Navigazione ----------
$('prevWeek').addEventListener('click', function () { weekStart = addDays(weekStart, -7); renderWeek(); });
$('nextWeek').addEventListener('click', function () { weekStart = addDays(weekStart, 7); renderWeek(); });
$('todayBtn').addEventListener('click', function () { weekStart = mondayOf(new Date()); renderWeek(); });
$('moreBtn').addEventListener('click', function () {
  openSheet('Settimana', [
    { label: '⧉ Copia questa settimana nella successiva', fn: copyWeek },
  ]);
});

// ---------- Avvio ----------
renderWeek();
$('status').textContent = 'v4 · ok';