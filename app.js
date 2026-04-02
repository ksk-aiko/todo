'use strict';

// ===== State =====
const STORAGE_KEY = 'todos_v1';
const THEME_KEY   = 'todo_theme';

let todos  = load(STORAGE_KEY, []);
let filter = 'all';

// ===== DOM refs =====
const input     = document.getElementById('todoInput');
const addBtn    = document.getElementById('addBtn');
const list      = document.getElementById('todoList');
const emptyState= document.getElementById('emptyState');
const emptyText = document.getElementById('emptyText');
const footer    = document.getElementById('footer');
const countEl   = document.getElementById('count');
const clearBtn  = document.getElementById('clearBtn');
const themeBtn  = document.getElementById('themeToggle');
const filterBtns= document.querySelectorAll('.filter-btn');

// ===== Init =====
applyTheme(load(THEME_KEY, prefersDark() ? 'dark' : 'light'));
render();

// ===== Events =====
addBtn.addEventListener('click', addTodo);

input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing) addTodo();
});

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filter = btn.dataset.filter;
    filterBtns.forEach(b => b.classList.toggle('active', b === btn));
    render();
  });
});

clearBtn.addEventListener('click', () => {
  removeItems(todos.filter(t => t.completed).map(t => t.id));
});

themeBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  save(THEME_KEY, next);
});

// ===== Core logic =====
function addTodo() {
  const text = input.value.trim();
  if (!text) {
    input.focus();
    shake(input.closest('.input-wrapper'));
    return;
  }
  const todo = { id: uid(), text, completed: false, createdAt: Date.now() };
  todos.unshift(todo);
  persist();
  input.value = '';
  input.focus();
  // If current filter hides new item, switch to all/active
  if (filter === 'completed') setFilter('active');
  else render();
}

function toggleTodo(id) {
  const t = todos.find(t => t.id === id);
  if (!t) return;
  t.completed = !t.completed;
  persist();
  render();
}

function deleteTodo(id) {
  const li = list.querySelector(`[data-id="${id}"]`);
  if (li) {
    li.classList.add('removing');
    li.addEventListener('animationend', () => {
      todos = todos.filter(t => t.id !== id);
      persist();
      render();
    }, { once: true });
  } else {
    todos = todos.filter(t => t.id !== id);
    persist();
    render();
  }
}

function removeItems(ids) {
  const set = new Set(ids);
  todos = todos.filter(t => !set.has(t.id));
  persist();
  render();
}

function updateText(id, text) {
  const t = todos.find(t => t.id === id);
  if (!t) return;
  const trimmed = text.trim();
  if (!trimmed) {
    deleteTodo(id);
    return;
  }
  t.text = trimmed;
  persist();
}

// ===== Render =====
function render() {
  const visible = filtered();

  // List
  const existing = new Map();
  list.querySelectorAll('.todo-item').forEach(el => existing.set(el.dataset.id, el));

  const fragment = document.createDocumentFragment();
  visible.forEach(todo => {
    const el = existing.get(todo.id) || createItem(todo);
    updateItem(el, todo);
    fragment.appendChild(el);
  });
  list.innerHTML = '';
  list.appendChild(fragment);

  // Empty state
  const hasTodos = todos.length > 0;
  emptyState.hidden = visible.length > 0;
  if (!hasTodos) {
    emptyText.textContent = 'タスクがありません';
  } else if (filter === 'active' && visible.length === 0) {
    emptyText.textContent = '未完了のタスクがありません';
  } else if (filter === 'completed' && visible.length === 0) {
    emptyText.textContent = '完了済みのタスクがありません';
  }

  // Footer
  const active    = todos.filter(t => !t.completed).length;
  const completed = todos.filter(t =>  t.completed).length;
  footer.hidden = todos.length === 0;
  countEl.textContent = active === 0
    ? 'すべて完了！'
    : `残り ${active} 件`;
  clearBtn.style.visibility = completed > 0 ? 'visible' : 'hidden';
}

function createItem(todo) {
  const li = document.createElement('li');
  li.className = 'todo-item';
  li.dataset.id = todo.id;

  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.className = 'checkbox';
  cb.addEventListener('change', () => toggleTodo(todo.id));

  const wrap = document.createElement('div');
  wrap.className = 'todo-text-wrap';

  const span = document.createElement('span');
  span.className = 'todo-text';
  span.contentEditable = 'true';
  span.spellcheck = false;
  span.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); span.blur(); }
    if (e.key === 'Escape') {
      span.textContent = todo.text; // restore
      span.blur();
    }
  });
  span.addEventListener('blur', () => {
    const newText = span.textContent;
    if (newText !== todo.text) updateText(todo.id, newText);
  });
  // Prevent checkbox toggle when clicking text
  span.addEventListener('click', e => e.stopPropagation());

  wrap.appendChild(span);

  const del = document.createElement('button');
  del.className = 'delete-btn';
  del.setAttribute('aria-label', '削除');
  del.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <polyline points="3 6 5 6 21 6"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
    <path d="M10 11v6M14 11v6"/>
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
  </svg>`;
  del.addEventListener('click', () => deleteTodo(todo.id));

  li.appendChild(cb);
  li.appendChild(wrap);
  li.appendChild(del);

  return li;
}

function updateItem(el, todo) {
  const cb   = el.querySelector('.checkbox');
  const span = el.querySelector('.todo-text');

  cb.checked = todo.completed;
  el.classList.toggle('completed', todo.completed);

  // Only update text if not focused (user might be editing)
  if (document.activeElement !== span) {
    span.textContent = todo.text;
  }
}

// ===== Helpers =====
function filtered() {
  if (filter === 'active')    return todos.filter(t => !t.completed);
  if (filter === 'completed') return todos.filter(t =>  t.completed);
  return todos;
}

function setFilter(f) {
  filter = f;
  filterBtns.forEach(b => b.classList.toggle('active', b.dataset.filter === f));
  render();
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function persist() { save(STORAGE_KEY, todos); }

function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

function prefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

function shake(el) {
  el.animate([
    { transform: 'translateX(0)' },
    { transform: 'translateX(-6px)' },
    { transform: 'translateX(6px)' },
    { transform: 'translateX(-4px)' },
    { transform: 'translateX(4px)' },
    { transform: 'translateX(0)' },
  ], { duration: 300, easing: 'ease' });
}
