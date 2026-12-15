// UI: the settings dialog (gear on the sidebar rail) and today's focus editor.
//
// DOM. Not portable.
//
// Backup/restore RULES live in js/core/backup.js — this file only presents
// them and performs the download, because handing the user a file is a
// platform concern (a native build offers a share sheet instead).
//
// Import is destructive and irreversible, so the flow is deliberately
// two-step: pick the file, read a summary of what it contains
// (describeBackup), and only then confirm. Never collapse that into one click.

let _ctx = null;
export function configure(c) { _ctx = c; }
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// SETTINGS
// One organized home for app-level options, in pages (PAGES below). A new
// option goes in a group on its page; a new kind of option may get a page.
// =========================================================


export function downloadExport() {
  const blob = new Blob([JSON.stringify(ctx.collectExportPayload(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `day-by-day-backup-${ctx.getTodayString()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A labelled switch row: the text and its hint on the left, the switch on
// the right; the whole row toggles it.
function toggleRow({ id, text, hint, checked, onChange }) {
  const row = document.createElement('label');
  row.className = 'settings-toggle-row';
  row.htmlFor = id;
  const label = document.createElement('span');
  label.className = 'settings-toggle-text';
  label.textContent = text;
  const hintEl = document.createElement('span');
  hintEl.className = 'settings-hint';
  hintEl.textContent = hint;
  label.appendChild(hintEl);
  const sw = document.createElement('span');
  sw.className = 'toggle-switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = checked;
  // Applies at once, behind the open Settings window: you see the result.
  input.addEventListener('change', () => onChange(input.checked));
  const track = document.createElement('span');
  track.className = 'toggle-track';
  sw.append(input, track);
  row.append(label, sw);
  return row;
}

// The pages of the Settings window, in the order of its left panel.
// Icons: Phosphor (fill).
const PAGES = [
  { id: 'general', label: 'General', intro: 'Help getting around, and what changed lately.',
    icon: '<path d="M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm88-29.84q.06-2.16,0-4.32l14.92-18.64a8,8,0,0,0,1.48-7.06,107.21,107.21,0,0,0-10.88-26.25,8,8,0,0,0-6-3.93l-23.72-2.64q-1.48-1.56-3-3L186,40.54a8,8,0,0,0-3.94-6,107.71,107.71,0,0,0-26.25-10.87,8,8,0,0,0-7.06,1.49L130.16,40Q128,40,125.84,40L107.2,25.11a8,8,0,0,0-7.06-1.48A107.6,107.6,0,0,0,73.89,34.51a8,8,0,0,0-3.93,6L67.32,64.27q-1.56,1.49-3,3L40.54,70a8,8,0,0,0-6,3.94,107.71,107.71,0,0,0-10.87,26.25,8,8,0,0,0,1.49,7.06L40,125.84Q40,128,40,130.16L25.11,148.8a8,8,0,0,0-1.48,7.06,107.21,107.21,0,0,0,10.88,26.25,8,8,0,0,0,6,3.93l23.72,2.64q1.49,1.56,3,3L70,215.46a8,8,0,0,0,3.94,6,107.71,107.71,0,0,0,26.25,10.87,8,8,0,0,0,7.06-1.49L125.84,216q2.16.06,4.32,0l18.64,14.92a8,8,0,0,0,7.06,1.48,107.21,107.21,0,0,0,26.25-10.88,8,8,0,0,0,3.93-6l2.64-23.72q1.56-1.48,3-3L215.46,186a8,8,0,0,0,6-3.94,107.71,107.71,0,0,0,10.87-26.25,8,8,0,0,0-1.49-7.06Z"/>' },
  { id: 'appearance', label: 'Appearance', intro: 'How Day by Day looks. Changes show at once.',
    icon: '<path d="M200.77,53.89A103.27,103.27,0,0,0,128,24h-1.07A104,104,0,0,0,24,128c0,43,26.58,79.06,69.36,94.17A32,32,0,0,0,136,192a16,16,0,0,1,16-16h46.21a31.81,31.81,0,0,0,31.2-24.88,104.43,104.43,0,0,0,2.59-24A103.28,103.28,0,0,0,200.77,53.89ZM84,168a12,12,0,1,1,12-12A12,12,0,0,1,84,168Zm0-56a12,12,0,1,1,12-12A12,12,0,0,1,84,112Zm44-24a12,12,0,1,1,12-12A12,12,0,0,1,128,88Zm44,24a12,12,0,1,1,12-12A12,12,0,0,1,172,112Z"/>' },
  { id: 'data', label: 'Data & backup', intro: 'Everything lives in this browser. Export a backup now and then: clearing browser data would erase the app.',
    icon: '<path d="M128,24C74.17,24,32,48.6,32,80v96c0,31.4,42.17,56,96,56s96-24.6,96-56V80C224,48.6,181.83,24,128,24Zm80,104c0,9.62-7.88,19.43-21.61,26.92C170.93,163.35,150.19,168,128,168s-42.93-4.65-58.39-13.08C55.88,147.43,48,137.62,48,128V111.36c17.06,15,46.23,24.64,80,24.64s62.94-9.68,80-24.64Zm-21.61,74.92C170.93,211.35,150.19,216,128,216s-42.93-4.65-58.39-13.08C55.88,195.43,48,185.62,48,176V159.36c17.06,15,46.23,24.64,80,24.64s62.94-9.68,80-24.64V176C208,185.62,200.12,195.43,186.39,202.92Z"/>' },
  { id: 'about', label: 'About', intro: 'A finitude-aware daily focus app.',
    icon: '<path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-4,48a12,12,0,1,1-12,12A12,12,0,0,1,124,72Zm12,112a16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40a8,8,0,0,1,0,16Z"/>' },
];
const svg = (paths, size = 18) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${paths}</svg>`;
const X_ICON = '<path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/>';
const CARET_LEFT = '<path d="M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z"/>';
const CARET_RIGHT = '<path d="M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"/>';

// The page Settings opens on: the last one looked at this session.
let lastPage = 'general';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
// A group of rows under a small heading, in one card.
function group(title, ...rows) {
  const frag = document.createDocumentFragment();
  if (title) frag.appendChild(el('p', 'settings-group-label', title));
  const card = el('div', 'settings-card');
  rows.forEach(r => card.appendChild(r));
  frag.appendChild(card);
  return frag;
}
// A row with text and a hint on the left and a control (or controls) on the right.
function controlRow(text, hint, ...controls) {
  const row = el('div', 'settings-card-row');
  const label = el('span', 'settings-toggle-text', text);
  if (hint) label.appendChild(el('span', 'settings-hint', hint));
  const right = el('div', 'settings-row-controls');
  controls.forEach(c => right.appendChild(c));
  row.append(label, right);
  return row;
}

// Settings (maintainer, 2026-12-15): a window of its own, like a
// professional app's. A left panel of pages (General, Appearance, Data &
// backup, About) and the open page's controls on the right, in grouped
// cards. On a phone, the panel is a list, and a page opens over it with a
// back link (style.css § Settings). docs/features.md § Settings.
export function openSettingsModal(startPage) {
  const overlay = el('div', 'modal-overlay cat-modal-overlay settings-overlay');
  const modal = el('div', 'settings-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'settings-title');

  const nav = el('nav', 'settings-nav');
  nav.setAttribute('aria-label', 'Settings pages');
  const navTitle = el('h2', 'settings-title', 'Settings');
  navTitle.id = 'settings-title';
  // Escape closes it, unless a window opened on top of it (What's new)
  // is the one Escape is for.
  const onKey = e => {
    if (e.key !== 'Escape') return;
    const overlays = document.querySelectorAll('body > .modal-overlay');
    if (overlays[overlays.length - 1] === overlay) close();
  };
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  document.addEventListener('keydown', onKey);
  const mkClose = () => {
    const b = el('button', 'settings-close');
    b.type = 'button';
    b.setAttribute('aria-label', 'Close settings');
    b.innerHTML = svg(X_ICON, 14);
    b.addEventListener('click', close);
    return b;
  };
  const navHead = el('div', 'settings-nav-head');
  navHead.append(navTitle, mkClose());
  nav.appendChild(navHead);
  const navList = el('div', 'settings-nav-list');
  nav.appendChild(navList);
  const navFoot = el('p', 'settings-nav-foot', `Day by Day v${ctx.APP_VERSION} · your data never leaves this browser.`);
  nav.appendChild(navFoot);

  const body = el('div', 'settings-body');
  const pages = {};
  const navBtns = PAGES.map(pg => {
    const b = el('button', 'settings-nav-btn');
    b.type = 'button';
    b.dataset.page = pg.id;
    b.innerHTML = `<span class="settings-nav-icon">${svg(pg.icon)}</span><span class="settings-nav-label"></span><span class="settings-nav-caret">${svg(CARET_RIGHT, 14)}</span>`;
    b.querySelector('.settings-nav-label').textContent = pg.label;
    b.addEventListener('click', () => show(pg.id, true));
    navList.appendChild(b);

    const page = el('section', 'settings-page');
    page.dataset.page = pg.id;
    page.setAttribute('aria-labelledby', `settings-page-title-${pg.id}`);
    const head = el('div', 'settings-page-head');
    const back = el('button', 'settings-back');
    back.type = 'button';
    back.innerHTML = `${svg(CARET_LEFT, 16)}<span>Settings</span>`;
    back.addEventListener('click', () => { modal.classList.add('at-list'); b.focus(); });
    head.append(back, mkClose());
    const title = el('h3', 'settings-page-title', pg.label);
    title.id = `settings-page-title-${pg.id}`;
    page.append(head, title, el('p', 'settings-page-intro', pg.intro));
    body.appendChild(page);
    pages[pg.id] = page;
    return b;
  });

  // On a phone the window opens on the list (unless a page was asked for);
  // on a computer, on the last page looked at.
  const phone = window.matchMedia('(max-width: 800px)').matches;
  function show(id, fromNav) {
    lastPage = id;
    navBtns.forEach(b => {
      const on = b.dataset.page === id;
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    Object.values(pages).forEach(p => { p.hidden = p.dataset.page !== id; });
    modal.classList.remove('at-list');
    body.scrollTop = 0;
    if (fromNav && phone) pages[id].querySelector('.settings-back').focus();
  }

  // ── Data & backup ────────────────────────────────────────

  const dataRow = document.createElement('div');
  dataRow.className = 'settings-row';
  const dataStatus = document.createElement('p');
  dataStatus.className = 'settings-hint settings-status';

  const exportBtn = document.createElement('button');
  exportBtn.className = 'btn btn-primary';
  exportBtn.textContent = 'Export backup';
  exportBtn.addEventListener('click', () => {
    downloadExport();
    dataStatus.textContent = 'Backup downloaded.';
  });

  const importBtn = document.createElement('button');
  importBtn.className = 'btn btn-ghost';
  importBtn.textContent = 'Import backup…';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'application/json,.json';
  fileInput.className = 'hidden';
  importBtn.addEventListener('click', () => fileInput.click());

  // Import confirmation — shown once a file parses as a backup.
  const confirmArea = document.createElement('div');
  confirmArea.className = 'settings-confirm hidden';
  const confirmText = document.createElement('p');
  confirmText.className = 'settings-hint';
  const confirmRow = document.createElement('div');
  confirmRow.className = 'settings-row';
  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'btn btn-primary settings-danger-btn';
  confirmBtn.textContent = 'Replace & reload';
  const cancelImportBtn = document.createElement('button');
  cancelImportBtn.className = 'btn btn-ghost';
  cancelImportBtn.textContent = 'Cancel';
  confirmRow.append(confirmBtn, cancelImportBtn);
  confirmArea.append(confirmText, confirmRow);

  let pendingImport = null;
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let payload = null;
      try { payload = JSON.parse(reader.result); } catch (e) {}
      if (!payload || payload.app !== 'day-by-day' || !payload.keys) {
        dataStatus.textContent = 'That file isn\'t a Day by Day backup.';
        confirmArea.classList.add('hidden');
        return;
      }
      pendingImport = payload;
      const when = payload.exportedAt ? new Date(payload.exportedAt).toLocaleDateString() : 'an unknown date';
      confirmText.textContent = `Backup from ${when} — ${ctx.describeBackup(payload)}. Importing replaces everything currently in the app.`;
      dataStatus.textContent = '';
      confirmArea.classList.remove('hidden');
    };
    reader.readAsText(file);
  });

  confirmBtn.addEventListener('click', () => {
    if (!pendingImport) return;
    const err = ctx.applyImportPayload(pendingImport);
    if (err) {
      dataStatus.textContent = err;
      confirmArea.classList.add('hidden');
      pendingImport = null;
      return;
    }
    location.reload();
  });
  cancelImportBtn.addEventListener('click', () => {
    pendingImport = null;
    confirmArea.classList.add('hidden');
  });

  dataRow.append(exportBtn, importBtn);
  pages.data.append(group(null, controlRow('Backup', 'A file with everything in the app: tasks, history, hours, settings.', dataRow), confirmArea), dataStatus, fileInput);

  // ── Appearance ───────────────────────────────────────────
  // Theme: System / Light / Dark (2026-12-12). System follows the device,
  // also as it changes. Applies at once, like the switches.
  const themeGroup = el('div', 'settings-segment');
  themeGroup.setAttribute('role', 'radiogroup');
  themeGroup.setAttribute('aria-labelledby', 'settings-theme-label');
  const themeBtns = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([value, label]) => {
    const b = el('button', 'settings-segment-btn', label);
    b.type = 'button';
    b.dataset.theme = value;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => { ctx.setTheme(value); markTheme(); });
    themeGroup.appendChild(b);
    return b;
  });
  const markTheme = () => themeBtns.forEach(b => b.setAttribute('aria-checked', String(b.dataset.theme === ctx.getThemeChoice())));
  markTheme();
  const themeRow = controlRow('Theme', 'System follows your phone or computer.', themeGroup);
  themeRow.classList.add('settings-theme-row');
  themeRow.querySelector('.settings-toggle-text').id = 'settings-theme-label';
  const shapesRow = toggleRow({
    id: 'settings-shapes-toggle',
    text: 'Background shapes',
    hint: 'The soft colours drifting behind the page, tinted by today\'s focus areas. Off for a plain background.',
    checked: ctx.blobsOn(),
    onChange: on => ctx.setBackgroundShapes(on),
  });
  // The good-spell glow (2026-12-15): the neon line across the top while
  // you're in one. Off leaves the words in the header.
  const glowRow = toggleRow({
    id: 'settings-spell-glow-toggle',
    text: 'Good-spell glow',
    hint: 'The neon line breathing across the top while you\'re in a good spell. Off, the words "In a good spell" still show.',
    checked: ctx.spellGlowOn(),
    onChange: on => ctx.setSpellGlow(on),
  });
  pages.appearance.append(group('Look', themeRow), group('Motion & effects', shapesRow, glowRow));

  // ── General ──────────────────────────────────────────────
  // Replay: runs on example data (see js/core/onboarding.js); the user's
  // real tasks are never touched, so no confirmation is needed.
  const tourBtn = el('button', 'btn btn-ghost settings-replay-tour', 'Replay');
  tourBtn.type = 'button';
  tourBtn.addEventListener('click', () => ctx.replayTour());
  const newsBtn = el('button', 'btn btn-ghost settings-whats-new', "What's new");
  newsBtn.type = 'button';
  // Opens on top of Settings; closing it comes back here.
  newsBtn.addEventListener('click', () => ctx.openWhatsNew());
  pages.general.append(group('Getting around',
    controlRow('The tour', 'Walk through the app again with example tasks. Your own data stays exactly as it is.', tourBtn),
    controlRow('What\'s new', `The notes for each version, newest first. You're on v${ctx.APP_VERSION}.`, newsBtn)));

  // ── About ────────────────────────────────────────────────
  pages.about.append(group(null,
    controlRow('Version', null, el('span', 'settings-value', `v${ctx.APP_VERSION}`)),
    controlRow('Your data', 'Stays in this browser. Nothing is sent anywhere; a backup is a file you keep.')));
  pages.about.appendChild(el('p', 'settings-page-note', 'Inspired by Oliver Burkeman\'s Four Thousand Weeks: embrace limits, act imperfectly, focus on what matters.'));

  modal.append(nav, body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
  show(startPage || lastPage);
  if (phone && !startPage) modal.classList.add('at-list');
}

// Three ways in: the rail's gear (desktop), the dock bar's and the drawer
// header's (phones, where the rail is hidden; without one Settings, and so
// export, was unreachable on a phone).
['settings-btn', 'dock-settings-btn', 'sidebar-settings-btn'].forEach(id => {
  const btn = document.getElementById(id);
  // A wrapper: the click event must not become startPage.
  if (btn) btn.addEventListener('click', () => openSettingsModal());
});

// =========================================================
// TODAY'S FOCUS EDITOR — sidebar row → picker modal.
// Set focus areas if the day-start modal was skipped, or change them
// mid-day when the plan isn't working out. Same chips + up-to-3 rule
// as the day-transition modal; zero selected = no filter.
// =========================================================
export function openEditFocusModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay cat-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'cat-modal focus-edit-modal';

  const header = document.createElement('div');
  header.className = 'cat-modal-header';
  const title = document.createElement('h3');
  title.className = 'cat-modal-title';
  title.textContent = 'Today\'s focus';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';
  closeBtn.addEventListener('click', () => overlay.remove());
  header.append(title, closeBtn);

  const hint = document.createElement('p');
  hint.className = 'settings-hint';
  hint.textContent = 'Pick up to 3 life areas for today — the backlog card and sidebar follow along. Plans change; that\'s allowed.';

  // Same chip grid + selection rule as the day-transition modal.
  const catGrid = document.createElement('div');
  catGrid.className = 'day-modal-cat-grid';
  const selectedCats = new Set(ctx.state.focusCategoryIds || []);

  ctx.activeCategories().forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'day-modal-cat-btn' + (selectedCats.has(cat.id) ? ' selected' : '');
    btn.dataset.catId = cat.id;
    const allTimeHours = cat.totalHours || 0;
    btn.innerHTML = `<span class="dmc-emoji">${cat.emoji}</span><span class="dmc-name">${cat.name}</span>${allTimeHours > 0 ? `<span class="dmc-hours">${allTimeHours.toFixed(0)}h</span>` : ''}`;
    btn.addEventListener('click', () => {
      if (selectedCats.has(cat.id)) {
        selectedCats.delete(cat.id);
        btn.classList.remove('selected');
      } else {
        if (selectedCats.size >= 3) {
          // Drop the oldest *pick*, FIFO. A Set preserves insertion order, so
          // its first value is the earliest selection — querySelector would
          // instead return whichever selected button sits leftmost in the
          // grid, which is rarely the one chosen first.
          const oldestId = selectedCats.values().next().value;
          selectedCats.delete(oldestId);
          const oldestBtn = catGrid.querySelector(`.day-modal-cat-btn[data-cat-id="${oldestId}"]`);
          if (oldestBtn) oldestBtn.classList.remove('selected');
        }
        selectedCats.add(cat.id);
        btn.classList.add('selected');
      }
      intentionFields.refresh();
    });
    catGrid.appendChild(btn);
  });

  // Same optional time intentions as the morning modal, so they can be
  // adjusted mid-day without waiting for tomorrow.
  const intentionFields = ctx.makeIntentionFields(
    () => Array.from(selectedCats),
    ctx.state.focusIntentions,
  );

  const actions = document.createElement('div');
  actions.className = 'cat-modal-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => overlay.remove());
  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = 'Set focus';
  saveBtn.addEventListener('click', () => {
    ctx.state.focusCategoryIds = Array.from(selectedCats);
    ctx.state.focusIntentions = intentionFields.collect();
    ctx.saveState();
    ctx.renderSidebar();
    ctx.renderBacklog(); // backlog card filters by focus categories
    ctx.applyBlobColors();
    overlay.remove();
  });
  actions.append(cancelBtn, saveBtn);

  modal.append(header, hint, catGrid, intentionFields.el, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) overlay.remove(); });
}

