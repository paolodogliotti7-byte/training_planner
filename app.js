const SPORTS = {
  pesi:  { label: 'Pesi',  emoji: '🏋️', color: '#7e57c2' },
  nuoto: { label: 'Nuoto', emoji: '🏊', color: '#29b6f6' },
  bici:  { label: 'Bici',  emoji: '🚴', color: '#66bb6a' },
  corsa: { label: 'Corsa', emoji: '🏃', color: '#ef5350' },
};
const KEY = 'workouts-v1';
const $ = id => document.getElementById(id);

let workouts = JSON.parse(localStorage.getItem(KEY) || '[]');
let view = new Date(); view.setDate(1);
let selected = null;

const save = () => localStorage.setItem(KEY, JSON.stringify(workouts));
const iso = d =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// intestazione giorni della settimana (lunedì primo)
['L', 'M', 'M', 'G', 'V', 'S', 'D'].forEach(l => {
  const el = document.createElement('div');
  el.textContent = l;
  $('weekdays').appendChild(el);
});

function renderMonth() {
  const y = view.getFullYear(), m = view.getMonth();
  $('monthLabel').textContent = view.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  $('grid').innerHTML = '';

  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  for (let i = 0; i < offset; i++) $('grid').appendChild(document.createElement('div'));

  for (let d = 1; d <= daysInMonth; d++) {
    const date = iso(new Date(y, m, d));
    const cell = document.createElement('button');
    cell.className = 'day'
      + (date === iso(new Date()) ? ' today' : '')
      + (date === selected ? ' selected' : '');

    const num = document.createElement('span');
    num.textContent = d;
    const dots = document.createElement('div');
    dots.className = 'dots';
    workouts.filter(w => w.date === date).forEach(w => {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = SPORTS[w.sport].color;
      dots.appendChild(dot);
    });
    cell.append(num, dots);

    cell.onclick = () => { selected = date; renderMonth(); renderDay(); };
    $('grid').appendChild(cell);
  }
}

function renderDay() {
  if (!selected) { $('dayPanel').hidden = true; return; }
  $('dayPanel').hidden = false;
  const [y, m, d] = selected.split('-').map(Number);
  $('dayTitle').textContent = new Date(y, m - 1, d)
    .toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

  $('dayList').innerHTML = '';
  workouts.filter(w => w.date === selected).forEach(w => {
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.className = 'info';
    const title = document.createElement('div');
    title.textContent = `${SPORTS[w.sport].emoji} ${SPORTS[w.sport].label}`;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = [w.duration ? `${w.duration} min` : '', w.notes].filter(Boolean).join(' · ');
    info.append(title, meta);

    const del = document.createElement('button');
    del.textContent = '🗑';
    del.onclick = () => {
      workouts = workouts.filter(x => x.id !== w.id);
      save(); renderMonth(); renderDay();
    };
    li.append(info, del);
    $('dayList').appendChild(li);
  });
}

$('addForm').addEventListener('submit', e => {
  e.preventDefault();
  workouts.push({
    id: Date.now(),
    date: selected,
    sport: $('sport').value,
    duration: $('duration').value,
    notes: $('notes').value.trim(),
  });
  save();
  $('duration').value = '';
  $('notes').value = '';
  renderMonth(); renderDay();
});

$('prev').onclick = () => { view.setMonth(view.getMonth() - 1); renderMonth(); };
$('next').onclick = () => { view.setMonth(view.getMonth() + 1); renderMonth(); };

renderMonth();