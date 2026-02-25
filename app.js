/* ────────────────────────────────────────────
   CONFIG
──────────────────────────────────────────── */
const CATEGORIES = [
  { id: 'food',      label: 'Essen',      color: 'var(--cat-food)' },
  { id: 'transport', label: 'Transport',  color: 'var(--cat-transport)' },
  { id: 'shopping',  label: 'Shopping',   color: 'var(--cat-shopping)' },
  { id: 'health',    label: 'Gesundheit', color: 'var(--cat-health)' },
  { id: 'leisure',   label: 'Freizeit',   color: 'var(--cat-leisure)' },
  { id: 'other',     label: 'Sonstiges',  color: 'var(--cat-other)' },
];

/* ────────────────────────────────────────────
   STATE
──────────────────────────────────────────── */
let expenses = JSON.parse(localStorage.getItem('expenses') || '[]');
let viewDate = new Date();   // year/month we're viewing
let selectedCategory = 'food';

/* ────────────────────────────────────────────
   HELPERS
──────────────────────────────────────────── */
const save = () => localStorage.setItem('expenses', JSON.stringify(expenses));

const fmt = (n) =>
  '€\u202f' + Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const isoToday = () => new Date().toISOString().split('T')[0];

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

const monthName = (d) =>
  d.toLocaleString('de-DE', { month: 'long', year: 'numeric' });

const dayLabel = (iso) => {
  const d = new Date(iso + 'T12:00:00');
  const today = isoToday();
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const yIso = yesterday.toISOString().split('T')[0];
  if (iso === today) return 'Heute';
  if (iso === yIso) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
};

const getCat = (id) => CATEGORIES.find(c => c.id === id) || CATEGORIES[5];

/* ────────────────────────────────────────────
   RENDER
──────────────────────────────────────────── */
function render() {
  const mk = monthKey(viewDate);

  // filter to current month
  const month = expenses.filter(e => e.date.startsWith(mk));

  // header
  document.getElementById('currentMonth').textContent = monthName(viewDate);
  const total = month.reduce((s, e) => s + e.amount, 0);
  document.getElementById('totalAmount').textContent = fmt(total);

  // category summary bar
  const bar = document.getElementById('categoryBar');
  bar.innerHTML = '';
  const catTotals = {};
  month.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  CATEGORIES.forEach(cat => {
    if (!catTotals[cat.id]) return;
    const tag = document.createElement('div');
    tag.className = 'cat-tag';
    tag.innerHTML = `<span class="cat-tag-dot" style="background:${cat.color}"></span>${fmt(catTotals[cat.id])}`;
    bar.appendChild(tag);
  });

  // list grouped by day
  const list = document.getElementById('expenseList');
  const empty = document.getElementById('emptyState');
  list.innerHTML = '';

  if (month.length === 0) {
    empty.classList.add('visible');
    return;
  }
  empty.classList.remove('visible');

  // group by date
  const groups = {};
  month.forEach(e => {
    if (!groups[e.date]) groups[e.date] = [];
    groups[e.date].push(e);
  });

  // sort dates descending
  Object.keys(groups).sort((a, b) => b.localeCompare(a)).forEach(date => {
    const items = groups[date];
    const daySum = items.reduce((s, e) => s + e.amount, 0);

    const group = document.createElement('div');
    group.className = 'day-group';
    group.innerHTML = `
      <div class="day-header">
        <span class="day-label">${dayLabel(date)}</span>
        <span class="day-sum">${fmt(daySum)}</span>
      </div>`;

    // sort items newest-first by id
    items.slice().sort((a, b) => b.id - a.id).forEach(e => {
      const cat = getCat(e.category);
      const row = document.createElement('div');
      row.className = 'expense-row';
      row.dataset.id = e.id;
      row.innerHTML = `
        <div class="delete-bg">LÖSCHEN</div>
        <div class="expense-dot" style="background:${cat.color}"></div>
        <div class="expense-info">
          <div class="expense-note">${e.note || cat.label}</div>
          <div class="expense-cat">${cat.label.toUpperCase()}</div>
        </div>
        <div class="expense-amount">${fmt(e.amount)}</div>`;

      setupSwipe(row, e.id);
      row.addEventListener('click', () => openEditModal(e.id));
      group.appendChild(row);
    });

    list.appendChild(group);
  });
}

/* ────────────────────────────────────────────
   SWIPE TO DELETE
──────────────────────────────────────────── */
function setupSwipe(row, id) {
  let startX = 0, currentX = 0, dragging = false;

  const onStart = (x) => { startX = x; dragging = true; };
  const onMove = (x) => {
    if (!dragging) return;
    currentX = x - startX;
    if (currentX > 0) currentX = 0;
    row.style.transform = `translateX(${currentX}px)`;
    row.classList.toggle('swiping', currentX < -40);
  };
  const onEnd = () => {
    if (!dragging) return;
    dragging = false;
    if (currentX < -90) {
      deleteExpense(id, row);
    } else {
      row.style.transform = '';
      row.classList.remove('swiping');
    }
    currentX = 0;
  };

  // Touch
  row.addEventListener('touchstart', e => onStart(e.touches[0].clientX), { passive: true });
  row.addEventListener('touchmove',  e => onMove(e.touches[0].clientX),  { passive: true });
  row.addEventListener('touchend',   onEnd);

  // Mouse (desktop)
  row.addEventListener('mousedown', e => onStart(e.clientX));
  row.addEventListener('mousemove', e => { if (e.buttons) onMove(e.clientX); });
  row.addEventListener('mouseup',   onEnd);
  row.addEventListener('mouseleave', onEnd);
}

function deleteExpense(id, row) {
  row.classList.add('deleting');
  row.addEventListener('animationend', () => {
    expenses = expenses.filter(e => e.id !== id);
    save();
    render();
    showToast('Ausgabe gelöscht');
  }, { once: true });
}

/* ────────────────────────────────────────────
   MODAL
──────────────────────────────────────────── */
const backdrop = document.getElementById('modalBackdrop');

function openModal() {
  document.getElementById('inputAmount').value = '';
  document.getElementById('inputNote').value = '';
  document.getElementById('inputDate').value = isoToday();
  backdrop.classList.add('open');
  setTimeout(() => document.getElementById('inputAmount').focus(), 350);
}

function closeModal() {
  backdrop.classList.remove('open');
}

document.getElementById('openModal').addEventListener('click', openModal);
document.getElementById('closeModal').addEventListener('click', closeModal);
backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });

/* ────────────────────────────────────────────
   CATEGORY CHIPS (modal)
──────────────────────────────────────────── */
const chipsContainer = document.getElementById('categoryChips');

CATEGORIES.forEach(cat => {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip' + (cat.id === selectedCategory ? ' active' : '');
  chip.dataset.id = cat.id;
  chip.style.setProperty('--chip-color', cat.color);
  if (cat.id === selectedCategory) chip.style.background = cat.color;
  chip.innerHTML = `<span class="chip-dot" style="background:${cat.color}"></span>${cat.label}`;
  chip.addEventListener('click', () => selectCategory(cat.id));
  chipsContainer.appendChild(chip);
});

function selectCategory(id) {
  selectedCategory = id;
  chipsContainer.querySelectorAll('.chip').forEach(c => {
    const cat = getCat(c.dataset.id);
    c.classList.toggle('active', c.dataset.id === id);
    c.style.background = c.dataset.id === id ? cat.color : '';
    c.style.color = c.dataset.id === id ? 'var(--bg)' : '';
  });
}

/* ────────────────────────────────────────────
   SAVE
──────────────────────────────────────────── */
document.getElementById('saveBtn').addEventListener('click', () => {
  const amount = parseFloat(document.getElementById('inputAmount').value.replace(',', '.'));
  const note   = document.getElementById('inputNote').value.trim();
  const date   = document.getElementById('inputDate').value;

  if (!amount || amount <= 0) {
    document.getElementById('inputAmount').focus();
    showToast('Bitte einen Betrag eingeben');
    return;
  }
  if (!date) { showToast('Bitte ein Datum wählen'); return; }

  expenses.push({
    id: Date.now(),
    amount,
    category: selectedCategory,
    note,
    date,
  });
  save();

  // jump view to the month of the saved entry
  const d = new Date(date + 'T12:00:00');
  viewDate = new Date(d.getFullYear(), d.getMonth(), 1);

  render();
  closeModal();
  showToast('Gespeichert ✓');
});

/* ────────────────────────────────────────────
   MONTH NAV
──────────────────────────────────────────── */
document.getElementById('prevMonth').addEventListener('click', () => {
  viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
  render();
});
document.getElementById('nextMonth').addEventListener('click', () => {
  viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
  render();
});

/* ────────────────────────────────────────────
   TOAST
──────────────────────────────────────────── */
let toastTimer;
function showToast(msg) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

// EDIT MODAL
const editBackdrop = document.getElementById('editBackdrop');
let editingId = null;
let editSelectedCategory = 'food';

const editChipsContainer = document.getElementById('editCategoryChips');
CATEGORIES.forEach(cat => {
  const chip = document.getElementById('button');
  chip.type = 'button';
  chip.className = 'chip';
  chip.dataset.id = cat.id;
  chip.innerHTML = '<span class="chip-dot" style="background:${cat.color}"></span>${cat.label}';
  chip.addEventListener('click', () => {
    editSelectedCategory = cat.id;
    editChipsContainer.querySelectorAll('.chip').forEach(c => {
      const cc = getCat(c.dataset.id);
      c.classList.toggle('active', c.dataset.id === cat.id);
      c.style.background = c.dataset.id === cat.id ? cc.color : '';
      c.style.color = c.dataset.id === cat.id ? '#fff' : '';
    });
  });
  editChipsContainer.appendChild(chip);
});

function openEditModal(id) {
  const e = expenses.find(x => x.id === id);
  if (!e) return;
  editingId = id;
  document.getElementById('editNote').value = e.note || '';
  document.getElementById('editAmount').value = e.amount;
  document.getElementById('editDate').value = e.date;
  editChipsContainer.querySelectorAll('.chip').forEach(c => {
    const cc = getCat(c.dataset.id);
    c.classList.toggle('active', c.dataset.id === e.category);
    c.style.background = c.dataset.id === e.category ? '#fff' : '';
  });
  editBackdrop.classList.add('open');
  setTimeout(() => document.getElementById('editNote').focus(), 350);
}

function closeEditModal() {
  editBackdrop.classList.remove('open');
  editingId = null;
}

document.getElementById('closeEditModal').addEventListener('click', closeEditModal);
editBackdrop.addEventListener('click', e => { if (e.target === editBackdrop) closeEditModal(); });

document.getElementById('editSaveBtn').addEventListener('click', () => {
  if (!editingId) return;
  const amount = parseFloat(document.getElementById('editAmount').value.replace(',', '.'));
  const note   = document.getElementById('editNote').value.trim();
  const date   = document.getElementById('editDate').value;
  if (!amount || amount <= 0) { showToast('Bitte einen Betrag eingeben'); return; }
  if (!date) { showToast('Bitte ein Datum wählen'); return; }
  const idx = expenses.findIndex(x => x.id === editingId);
  if (idx !== -1) {
    expenses[idx] = { ...expenses[idx], amount, note, date, category: editSelectedCategory };
    save();
    render();
    closeEditModal();
    showToast('Gespeichert ✓');
  }
});

/* ────────────────────────────────────────────
   INIT
──────────────────────────────────────────── */
render();

/* ────────────────────────────────────────────
   SERVICE WORKER REGISTRATION
──────────────────────────────────────────── */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
