/* PostPlan – SMM Planner Demo
   Fully static SPA with localStorage persistence.
   Data model Post: { id, title, date, platform, status (idea|in_progress|published), contentType (video|photo|text), notes }
*/
(function () {
  'use strict';

  // ---------- Utilities ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long' });
  const fmtDay = new Intl.DateTimeFormat(undefined, { day: '2-digit' });
  const fmtWeekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const fmtListDate = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' });

  const uid = () => Math.random().toString(36).slice(2, 10);
  const toISODate = (d) => d.toISOString().slice(0, 10);
  const parseISO = (s) => new Date(s + 'T00:00:00');

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1800);
  }

  // ---------- Storage ----------
  const STORAGE_KEY = 'postplan.posts.v1';
  const THEME_KEY = 'postplan.theme.v1';

  const storage = {
    load() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
    },
    save(posts) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
    },
    themeGet() { return localStorage.getItem(THEME_KEY) || 'light'; },
    themeSet(v) { localStorage.setItem(THEME_KEY, v); }
  };

  // ---------- State ----------
  let state = {
    view: 'month',
    cursor: new Date(), // current month/week anchor
    posts: []
  };

  // ---------- Seed data (first run) ----------
  function ensureSeed() {
    const existing = storage.load();
    if (existing.length) return existing;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const sample = [
      { title: 'Launch teaser', platform: 'Instagram', status: 'idea', contentType: 'photo' },
      { title: 'Behind the scenes', platform: 'YouTube', status: 'in_progress', contentType: 'video' },
      { title: 'Feature thread', platform: 'X', status: 'published', contentType: 'text' },
      { title: 'Tips & tricks', platform: 'Telegram', status: 'idea', contentType: 'text' },
      { title: 'Client case', platform: 'LinkedIn', status: 'in_progress', contentType: 'photo' },
      { title: 'Weekend meme', platform: 'Facebook', status: 'idea', contentType: 'photo' },
    ];
    const posts = sample.map((p, i) => ({
      id: uid(),
      title: p.title,
      date: toISODate(new Date(start.getFullYear(), start.getMonth(), 2 + i * 3)),
      platform: p.platform,
      status: p.status,
      contentType: p.contentType,
      notes: ''
    }));
    storage.save(posts);
    return posts;
  }

  // ---------- Theme ----------
  function applyTheme() {
    const t = storage.themeGet();
    document.documentElement.classList.toggle('dark', t === 'dark');
  }

  // ---------- Calendar helpers ----------
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function endOfMonth(d) { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
  function startOfWeek(d) {
    const dd = new Date(d);
    const day = (dd.getDay() + 6) % 7; // make Monday=0
    dd.setDate(dd.getDate() - day);
    dd.setHours(0,0,0,0);
    return dd;
  }
  function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

  // ---------- Rendering ----------
  function render() {
    $('#current-period-label').textContent = fmt.format(state.cursor);
    $$('#calendar-section, #list-section').forEach(s => s.classList.remove('visible'));
    if (state.view === 'list') $('#list-section').classList.add('visible');
    else $('#calendar-section').classList.add('visible');

    renderCalendar();
    renderList();
    renderStats();
    updateViewTabs();
  }

  function updateViewTabs() {
    $$('#view-month, #view-week, #view-list').forEach(btn => btn.classList.remove('active'));
    if (state.view === 'month') $('#view-month').classList.add('active');
    if (state.view === 'week') $('#view-week').classList.add('active');
    if (state.view === 'list') $('#view-list').classList.add('active');
  }

  function renderCalendar() {
    const grid = $('#calendar-grid');
    grid.innerHTML = '';

    if (state.view === 'month') {
      const start = startOfWeek(startOfMonth(state.cursor));
      const end = endOfMonth(state.cursor);
      const days = [];
      for (let i = 0; i < 42; i++) { // 6 weeks grid
        const d = addDays(start, i);
        days.push(d);
      }
      days.forEach(d => grid.appendChild(renderDayCell(d)));
    } else if (state.view === 'week') {
      const start = startOfWeek(state.cursor);
      for (let i = 0; i < 7; i++) grid.appendChild(renderDayCell(addDays(start, i)));
    }
  }

  function renderDayCell(dateObj) {
    const iso = toISODate(dateObj);
    const posts = state.posts.filter(p => p.date === iso);

    const cell = document.createElement('div');
    cell.className = 'day-cell';
    cell.dataset.date = iso;
    cell.ondragover = (e) => { e.preventDefault(); };
    cell.ondrop = (e) => {
      const id = e.dataTransfer.getData('text/plain');
      movePostToDate(id, iso);
    };

    const header = document.createElement('div');
    header.className = 'day-header';
    const weekday = fmtWeekdayShort.format(dateObj);
    const dayNum = fmtDay.format(dateObj);
    header.innerHTML = `<span class="weekday">${weekday}</span><span class="daynum">${dayNum}</span>`;

    const list = document.createElement('div');
    list.className = 'day-posts';

    posts.forEach(p => list.appendChild(renderPostCard(p)));

    cell.appendChild(header);
    cell.appendChild(list);
    return cell;
  }

  function renderPostCard(p) {
    const card = document.createElement('div');
    card.className = 'post-card';
    card.draggable = true;
    card.ondragstart = (e) => { e.dataTransfer.setData('text/plain', p.id); card.classList.add('dragging'); };
    card.ondragend = () => card.classList.remove('dragging');

    const left = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'post-title';
    title.textContent = p.title;
    const meta = document.createElement('div');
    meta.className = 'post-meta';
    meta.textContent = `${p.platform} • ${p.contentType}`;
    left.appendChild(title);
    left.appendChild(meta);

    const right = document.createElement('div');
    right.className = 'post-badges';
    const bStatus = document.createElement('span');
    bStatus.className = `badge status-${p.status}`;
    bStatus.textContent = p.status.replace('_', ' ');
    right.appendChild(bStatus);

    const actions = document.createElement('div');
    actions.className = 'card-actions';
    const editBtn = document.createElement('button'); editBtn.className = 'mini'; editBtn.title = 'Edit'; editBtn.textContent = '✎';
    const delBtn = document.createElement('button'); delBtn.className = 'mini'; delBtn.title = 'Delete'; delBtn.textContent = '🗑';
    const toggleBtn = document.createElement('button'); toggleBtn.className = 'mini'; toggleBtn.title = 'Toggle status'; toggleBtn.textContent = '✓';
    actions.append(editBtn, delBtn, toggleBtn);

    editBtn.onclick = () => openModal(p);
    delBtn.onclick = () => removePost(p.id);
    toggleBtn.onclick = () => cycleStatus(p.id);

    card.appendChild(left);
    const rightWrap = document.createElement('div');
    rightWrap.style.display = 'flex';
    rightWrap.style.gap = '6px';
    rightWrap.style.alignItems = 'center';
    rightWrap.appendChild(right);
    rightWrap.appendChild(actions);
    card.appendChild(rightWrap);
    return card;
  }

  // ---------- List view ----------
  let listState = { filterPlatform: '', filterStatus: '', filterType: '', search: '', sortBy: 'date', sortDir: 'asc' };

  function renderList() {
    const rows = $('#post-rows');
    rows.innerHTML = '';
    let arr = [...state.posts];

    // filters
    if (listState.filterPlatform) arr = arr.filter(p => p.platform === listState.filterPlatform);
    if (listState.filterStatus) arr = arr.filter(p => p.status === listState.filterStatus);
    if (listState.filterType) arr = arr.filter(p => p.contentType === listState.filterType);
    if (listState.search) {
      const s = listState.search.toLowerCase();
      arr = arr.filter(p => (p.title + ' ' + (p.notes||'')).toLowerCase().includes(s));
    }

    // sort
    arr.sort((a, b) => {
      const dir = listState.sortDir === 'asc' ? 1 : -1;
      const va = a[listState.sortBy];
      const vb = b[listState.sortBy];
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });

    arr.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${fmtListDate.format(parseISO(p.date))}</td>
        <td>${escapeHtml(p.title)}</td>
        <td>${escapeHtml(p.platform)}</td>
        <td><span class="badge status-${p.status}">${p.status.replace('_',' ')}</span></td>
        <td>${escapeHtml(p.contentType)}</td>
        <td>
          <button class="ghost-btn" data-edit="${p.id}">Edit</button>
          <button class="ghost-btn" data-del="${p.id}">Delete</button>
        </td>`;
      rows.appendChild(tr);
    });

    rows.querySelectorAll('button[data-edit]').forEach(b => b.onclick = () => openModal(state.posts.find(p => p.id === b.dataset.edit)));
    rows.querySelectorAll('button[data-del]').forEach(b => b.onclick = () => removePost(b.dataset.del));
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[m]));
  }

  // ---------- Stats ----------
  function renderStats() {
    const start = startOfWeek(state.cursor);
    const days = Array.from({ length: 7 }, (_, i) => toISODate(addDays(start, i)));
    const weekPosts = state.posts.filter(p => days.includes(p.date));
    const published = weekPosts.filter(p => p.status === 'published').length;

    $('#stat-planned').textContent = String(weekPosts.length);
    $('#stat-published').textContent = String(published);
    $('#stat-empty').textContent = String(days.filter(d => !weekPosts.some(p => p.date === d)).length);

    const pctPlanned = Math.min(100, Math.round((weekPosts.length / 10) * 100));
    const pctPublished = weekPosts.length ? Math.round((published / weekPosts.length) * 100) : 0;
    $('#progress-planned').style.width = pctPlanned + '%';
    $('#progress-published').style.width = pctPublished + '%';

    const emptyWrap = $('#empty-days');
    emptyWrap.innerHTML = '';
    days.forEach((d, i) => { if (!weekPosts.some(p => p.date === d)) {
      const span = document.createElement('span');
      span.textContent = fmtWeekdayShort.format(addDays(start, i));
      emptyWrap.appendChild(span);
    }});
  }

  // ---------- CRUD ----------
  function saveAll() { storage.save(state.posts); render(); }

  function openModal(p) {
    $('#post-form').reset();
    $('#post-id').value = p?.id || '';
    $('#post-title').value = p?.title || '';
    $('#post-date').value = p?.date || toISODate(new Date());
    $('#post-platform').value = p?.platform || 'Instagram';
    $('#post-status').value = p?.status || 'idea';
    $('#post-type').value = p?.contentType || 'text';
    $('#post-notes').value = p?.notes || '';
    $('#modal-title').textContent = p ? 'Edit Post' : 'Add Post';
    $('#post-modal').showModal();
  }

  function upsertFromForm(e) {
    e?.preventDefault();
    const id = $('#post-id').value || uid();
    const post = {
      id,
      title: $('#post-title').value.trim(),
      date: $('#post-date').value,
      platform: $('#post-platform').value,
      status: $('#post-status').value,
      contentType: $('#post-type').value,
      notes: $('#post-notes').value.trim()
    };
    if (!post.title || !post.date) { showToast('Please fill title and date'); return; }
    const idx = state.posts.findIndex(p => p.id === id);
    if (idx >= 0) state.posts[idx] = post; else state.posts.push(post);
    $('#post-modal').close();
    showToast('Saved');
    saveAll();
  }

  function removePost(id) {
    if (!confirm('Delete this post?')) return;
    state.posts = state.posts.filter(p => p.id !== id);
    showToast('Deleted');
    saveAll();
  }

  function movePostToDate(id, isoDate) {
    const p = state.posts.find(x => x.id === id);
    if (!p) return;
    p.date = isoDate;
    showToast('Moved');
    saveAll();
  }

  function cycleStatus(id) {
    const p = state.posts.find(x => x.id === id);
    if (!p) return;
    const order = ['idea', 'in_progress', 'published'];
    const next = order[(order.indexOf(p.status) + 1) % order.length];
    p.status = next;
    saveAll();
  }

  // ---------- Controls ----------
  function bindControls() {
    $('#view-month').onclick = () => { state.view = 'month'; render(); };
    $('#view-week').onclick = () => { state.view = 'week'; render(); };
    $('#view-list').onclick = () => { state.view = 'list'; render(); };

    $('#prev-period').onclick = () => { state.cursor = addDays(state.cursor, state.view === 'week' ? -7 : -30); render(); };
    $('#next-period').onclick = () => { state.cursor = addDays(state.cursor, state.view === 'week' ? 7 : 30); render(); };
    $('#today').onclick = () => { state.cursor = new Date(); render(); };

    $('#add-post').onclick = () => openModal();
    $('#post-form').addEventListener('submit', upsertFromForm);

    // list filters
    $('#filter-platform').onchange = (e) => { listState.filterPlatform = e.target.value; renderList(); };
    $('#filter-status').onchange = (e) => { listState.filterStatus = e.target.value; renderList(); };
    $('#filter-type').onchange = (e) => { listState.filterType = e.target.value; renderList(); };
    $('#search').oninput = (e) => { listState.search = e.target.value; renderList(); };
    $('#sort-by').onchange = (e) => { listState.sortBy = e.target.value; renderList(); };
    $('#sort-dir').onclick = () => { listState.sortDir = listState.sortDir === 'asc' ? 'desc' : 'asc'; renderList(); };

    // theme
    $('#theme-toggle').onclick = () => {
      const next = storage.themeGet() === 'dark' ? 'light' : 'dark';
      storage.themeSet(next); applyTheme();
    };

    // close dialog on backdrop click (simple UX)
    $('#post-modal').addEventListener('click', (e) => {
      const dialog = e.currentTarget;
      const rect = dialog.getBoundingClientRect();
      const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (!inside) dialog.close();
    });
  }

  // ---------- Init ----------
  function init() {
    applyTheme();
    state.posts = ensureSeed();
    bindControls();
    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
