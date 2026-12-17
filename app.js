'use strict';

// =====================================================
//  CONFIGURAZIONE
// =====================================================
const SPORTS = {
  pesi:  { label: 'Pesi',  emoji: '🏋️', color: '#7e57c2' },
  nuoto: { label: 'Nuoto', emoji: '🏊', color: '#1e88e5' },
  corsa: { label: 'Corsa', emoji: '🏃', color: '#e53935' },
  bici:  { label: 'Bici',  emoji: '🚴', color: '#43a047' },
  altro: { label: 'Altro', emoji: '🎯', color: '#ef6c00' },
};
const SLOT_DEFAULT_TIME = { pre: '07:00', lunch: '13:00', post: '18:30' };
const DAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const KEY = 'planner-v2';

// =====================================================
//  UTILITÀ
// =====================================================
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const isWeekend = s => [0, 6].includes(parse(s).getDay());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const daysTo = s => Math.round((parse(s) - parse(iso(new Date()))) / 86400000);

function fmtDur(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? pad(m) : ''}` : `${m}'`;
}
function fmtLong(s) {
  return parse(s).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}
function rangeLabel(a, b) {
  const m = d => d.toLocaleDateString('it-IT', { month: 'short' });
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${m(b)} ${b.getFullYear()}`
    : `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)} ${b.getFullYear()}`;
}
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== '') e.textContent = text;
  return e;
}

// =====================================================
//  DATI
// =====================================================
localStorage.removeItem('workouts-v1'); // dati di prova della versione 1: scartati

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.workouts) && Array.isArray(d.races)) return d;
  } catch (e) { /* dati assenti o corrotti */ }
  return { workouts: [], races: [] };
}
let data = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(data));

// zona della casella giorno in cui va la striscia: 'pre' (alto), 'lunch' (centro), 'post' (basso)
function zoneOf(w) {
  if (isWeekend(w.date)) {
    const h = parseInt((w.time || '08:00').split(':')[0], 10);
    return h < 12 ? 'pre' : h < 15 ? 'lunch' : 'post';
  }
  return w.slot || 'pre';
}
// sposta/copia un allenamento su un'altra data adattando slot/orario
function retarget(w, date) {
  const c = { ...w, date };
  if (!isWeekend(w.date) && isWeekend(date)) c.time = SLOT_DEFAULT_TIME[w.slot || 'pre'];
  return c;
}

// =====================================================
//  STATO UI
// =====================================================
let weekStart = mondayOf(new Date());
let clip = null;               // allenamento copiato
let ignoreClickUntil = 0;      // evita click "fantasma" dopo una pressione lunga
let editingId = null;
let editingRace = null;

// =====================================================
//  OVERLAY (pop-up e menu)
// =====================================================
function showOverlay(id, on) {
  $(id).hidden = !on;
  document.body.classList.toggle('lock', !!document.querySelector('.overlay:not([hidden])'));
}
function openSheet(title, items) {
  $('sheetTitle').textContent = title;
  const box = $('sheetBtns');
  box.innerHTML = '';
  items.forEach(it => {
    const b = mk('button', it.danger ? 'danger' : '', it.label);
    b.type = 'button';
    b.onclick = () => { showOverlay('sheet', false); it.fn(); };
    box.appendChild(b);
  });
  showOverlay('sheet', true);
}
$('sheetCancel').onclick = () => showOverlay('sheet', false);
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') showOverlay('sheet', false); });

// =====================================================
//  RENDER SETTIMANA
// =====================================================
function renderWeek() {
  const dates = Array.from({ length: 7 }, (_, i) => iso(addDays(weekStart, i)));
  $('weekLabel').textContent = rangeLabel(weekStart, addDays(weekStart, 6));
  const today = iso(new Date());
  const box = $('week');
  box.innerHTML = '';
  dates.forEach(date => box.appendChild(buildDay(date, date === today)));
  renderSummary(dates);
}

function buildDay(date, isToday) {
  const d = parse(date);
  const row = mk('div', 'dayrow' + (isToday ? ' today' : '') + (isWeekend(date) ? ' weekend' : ''));
  row.dataset.date = date;

  const label = mk('div', 'daylabel');
  label.append(mk('span', '', DAYS[d.getDay()]), mk('b', '', String(d.getDate())));

  const zones = { pre: mk('div', 'zone'), lunch: mk('div', 'zone'), post: mk('div', 'zone') };
  data.races.filter(r => r.date === date).forEach(r => zones.pre.appendChild(raceStrip(r)));
  data.workouts
    .filter(w => w.date === date)
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    .forEach(w => zones[zoneOf(w)].appendChild(workoutStrip(w)));

  const slots = mk('div', 'dayslots');
  slots.append(zones.pre, zones.lunch, zones.post);
  row.append(label, slots);
  attachRow(row);
  return row;
}

function workoutStrip(w) {
  const s = SPORTS[w.sport] || SPORTS.altro;
  const strip = mk('div', 'strip');
  strip.style.background = s.color;
  if (isWeekend(w.date)) strip.append(mk('span', 'st-time', w.time));
  const title = (w.sport === 'altro' && w.otherName ? w.otherName + ' · ' : '') + w.title;
  strip.append(mk('span', 'st-emoji', s.emoji), mk('span', 'st-title', title));
  const dur = fmtDur(w.duration);
  if (dur) strip.append(mk('span', 'st-dur', dur));
  const n = w.intensity || 2;
  strip.append(mk('span', 'st-int', '●'.repeat(n) + '○'.repeat(3 - n)));
  attachStrip(strip, w);
  return strip;
}

function raceStrip(r) {
  const s = mk('div', 'strip race');
  s.append(mk('span', 'st-emoji', '🏁'), mk('span', 'st-title', r.name));
  s.addEventListener('click', e => {
    e.stopPropagation();
    if (Date.now() < ignoreClickUntil) return;
    showTab('races');
  });
  return s;
}

function renderSummary(dates) {
  const ws = data.workouts.filter(w => dates.includes(w.date));
  const total = ws.reduce((a, w) => a + (w.duration || 0), 0);
  const per = {};
  ws.forEach(w => {
    const k = SPORTS[w.sport] ? w.sport : 'altro';
    per[k] = per[k] || { min: 0 };
    per[k].min += w.duration || 0;
  });
  const hard = ws.filter(w => w.intensity === 3).length;
  const box = $('summary');
  box.innerHTML = '';
  const top = mk('div', 'sum-top');
  top.append(
    mk('span', 'sum-total', '⏱ ' + (fmtDur(total) || '0h')),
    mk('span', 'sum-meta',
      `${ws.length} ${ws.length === 1 ? 'sessione' : 'sessioni'} · ${hard} ${hard === 1 ? 'dura' : 'dure'}`)
  );
  box.appendChild(top);
  if (ws.length) {
    const chips = mk('div', 'chips');
    Object.keys(SPORTS).forEach(k => {
      if (!per[k]) return;
      const c = mk('span', 'chip', `${SPORTS[k].emoji} ${fmtDur(per[k].min) || '–'}`);
      c.style.background = SPORTS[k].color;
      chips.appendChild(c);
    });
    box.appendChild(chips);
  }
}

// =====================================================
//  COUNTDOWN GARE (pagina principale)
// =====================================================
function renderCountdown() {
  const box = $('countdown');
  box.innerHTML = '';
  const up = data.races.filter(r => daysTo(r.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  box.hidden = up.length === 0;
  up.forEach(r => {
    const n = daysTo(r.date);
    const c = mk('button', 'race-card');
    c.type = 'button';
    c.append(
      mk('span', 'rc-days', n === 0 ? 'Oggi!' : String(n)),
      mk('span', 'rc-unit', n === 0 ? '' : n === 1 ? 'giorno' : 'giorni'),
      mk('span', 'rc-name', r.name)
    );
    c.onclick = () => showTab('races');
    box.appendChild(c);
  });
}

// =====================================================
//  TAP SU UN GIORNO / PRESSIONE LUNGA SU UN GIORNO (incolla)
// =====================================================
function attachRow(row) {
  let timer = null, sx = 0, sy = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  row.addEventListener('pointerdown', e => {
    if (e.target.closest('.strip')) return;
    sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => {
      timer = null;
      ignoreClickUntil = Date.now() + 600;
      openDayMenu(row.dataset.date);
    }, 450);
  });
  row.addEventListener('pointermove', e => {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => row.addEventListener(t, cancel));
  row.addEventListener('click', e => {
    if (e.target.closest('.strip')) return;
    if (Date.now() < ignoreClickUntil) return;
    openForm({ date: row.dataset.date });
  });
}

function openDayMenu(date) {
  const items = [{ label: '＋ Aggiungi allenamento', fn: () => openForm({ date }) }];
  if (clip) items.push({ label: `📋 Incolla: ${clip.title}`, fn: () => paste(date) });
  openSheet(fmtLong(date), items);
}

// =====================================================
//  COPIA / INCOLLA / SPOSTA
// =====================================================
function renderClip() {
  $('clipBar').hidden = !clip;
  if (clip) $('clipText').textContent = `📋 ${clip.title} — tieni premuto su un giorno per incollare`;
}
$('clipClear').onclick = () => { clip = null; renderClip(); };

function paste(date) {
  if (!clip) return;
  const c = retarget(clip, date);
  c.id = uid();
  data.workouts.push(c);
  save(); refresh();
}

function moveWorkout(w, date) {
  const i = data.workouts.findIndex(x => x.id === w.id);
  if (i < 0) return;
  data.workouts[i] = retarget(w, date);
  save(); refresh();
}

function deleteWorkout(id) {
  data.workouts = data.workouts.filter(x => x.id !== id);
  save(); refresh();
}

function openWorkoutMenu(w) {
  openSheet(w.title, [
    { label: '📋 Copia', fn: () => { clip = { ...w }; renderClip(); } },
    { label: '✏️ Modifica', fn: () => openForm({ workout: w }) },
    { label: '🗑 Elimina', danger: true, fn: () => { if (confirm('Eliminare questo allenamento?')) deleteWorkout(w.id); } },
  ]);
}

// =====================================================
//  TRASCINAMENTO (pressione lunga su un allenamento)
//  - tieni premuto ~0,5 s: l'allenamento si "solleva"
//  - muovi il dito su un altro giorno e rilascia: viene spostato
//  - rilascia senza muoverti: menu Copia / Modifica / Elimina
// =====================================================
let drag = null;
let scrollTimer = null;

function attachStrip(strip, w) {
  strip.addEventListener('contextmenu', e => e.preventDefault());
  strip.addEventListener('click', e => {
    e.stopPropagation();
    if (Date.now() < ignoreClickUntil) return;
    openForm({ workout: w });
  });
  strip.addEventListener('pointerdown', e => {
    if (drag) return;
    drag = { w, el: strip, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
             lifted: false, moved: false, ghost: null, target: null, timer: null };
    drag.timer = setTimeout(lift, 450);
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
  scrollTimer = setInterval(() => {
    if (!drag || !drag.lifted) return;
    if (drag.y < 90) window.scrollBy(0, -14);
    else if (drag.y > window.innerHeight - 110) window.scrollBy(0, 14);
    updateTarget();
  }, 16);
}

function moveGhost() {
  if (!drag || !drag.ghost) return;
  drag.ghost.style.transform =
    `translate(${drag.x - drag.ghost.offsetWidth / 2}px, ${drag.y - 30}px)`;
}

function updateTarget() {
  document.querySelectorAll('.dayrow.droptarget').forEach(r => r.classList.remove('droptarget'));
  const hit = document.elementFromPoint(drag.x, drag.y);
  const row = hit && hit.closest('.dayrow');
  drag.target = row ? row.dataset.date : null;
  if (row) row.classList.add('droptarget');
}

function endDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  clearInterval(scrollTimer);
  if (drag.ghost) drag.ghost.remove();
  drag.el.classList.remove('lifted');
  document.querySelectorAll('.dayrow.droptarget').forEach(r => r.classList.remove('droptarget'));
  drag = null;
}

window.addEventListener('pointermove', e => {
  if (!drag) return;
  drag.x = e.clientX; drag.y = e.clientY;
  const dist = Math.hypot(drag.x - drag.sx, drag.y - drag.sy);
  if (!drag.lifted) {
    if (dist > 10) { clearTimeout(drag.timer); drag = null; } // è uno scorrimento normale
    return;
  }
  if (dist > 8) drag.moved = true;
  moveGhost();
  updateTarget();
});

window.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag;
  endDrag();
  if (!d.lifted) return; // tap breve: lo gestisce il click (modifica)
  ignoreClickUntil = Date.now() + 600;
  if (d.moved) {
    if (d.target && d.target !== d.w.date) moveWorkout(d.w, d.target);
  } else {
    openWorkoutMenu(d.w);
  }
});
window.addEventListener('pointercancel', endDrag);

// blocca lo scorrimento della pagina mentre si trascina
document.addEventListener('touchmove', e => {
  if (drag && drag.lifted) e.preventDefault();
}, { passive: false });
$('week').addEventListener('contextmenu', e => e.preventDefault());

// =====================================================
//  POP-UP CREAZIONE / MODIFICA ALLENAMENTO
// =====================================================
function syncForm() {
  const altro = $('fSport').value === 'altro';
  $('otherRow').hidden = !altro;
  $('fOther').required = altro;
  const we = !!$('fDate').value && isWeekend($('fDate').value);
  $('slotRow').hidden = we;
  $('timeRow').hidden = !we;
}
$('fSport').onchange = syncForm;
$('fDate').onchange = syncForm;

function openForm({ date, workout }) {
  const w = workout || null;
  editingId = w ? w.id : null;
  $('wTitle').textContent = w ? 'Modifica allenamento' : 'Nuovo allenamento';
  $('fDate').value = w ? w.date : date;
  $('fSport').value = w ? w.sport : 'bici';
  $('fOther').value = w ? (w.otherName || '') : '';
  $('fTitle').value = w ? w.title : '';
  const dur = w ? (w.duration || 0) : 0;
  $('fH').value = dur ? Math.floor(dur / 60) : '';
  $('fM').value = dur ? dur % 60 : '';
  $('fSlot').value = w ? (w.slot || 'pre') : 'pre';
  $('fTime').value = w ? (w.time || '08:00') : '08:00';
  document.querySelector(`input[name="fInt"][value="${w ? (w.intensity || 2) : 2}"]`).checked = true;
  $('fNotes').value = w ? (w.notes || '') : '';
  $('wDelete').hidden = !w;
  syncForm();
  showOverlay('modal', true);
}
function closeForm() { showOverlay('modal', false); }

$('wCancel').onclick = closeForm;
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeForm(); });
$('wDelete').onclick = () => {
  if (!confirm('Eliminare questo allenamento?')) return;
  closeForm();
  deleteWorkout(editingId);
};

$('wForm').addEventListener('submit', e => {
  e.preventDefault();
  const date = $('fDate').value;
  if (!date) return;
  const sport = $('fSport').value;
  const w = {
    id: editingId || uid(),
    date,
    sport,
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
  const i = data.workouts.findIndex(x => x.id === w.id);
  if (i >= 0) data.workouts[i] = w; else data.workouts.push(w);
  save();
  closeForm();
  weekStart = mondayOf(parse(date));
  refresh();
});

// =====================================================
//  NAVIGAZIONE SETTIMANE + COPIA SETTIMANA
// =====================================================
$('prevWeek').onclick = () => { weekStart = addDays(weekStart, -7);