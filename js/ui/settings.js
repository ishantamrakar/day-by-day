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

import { icon } from './icons.js';
import { areaIcon } from './area-icon.js';
import { searchCities, TZ_FALLBACK, canonicalTz } from '../core/places.js';
import { savedCity, setSavedCity, deviceTimeZone } from './place.js';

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
// Icons: sprite names (icons.svg), Phosphor fill.
const PAGES = [
  { id: 'general', label: 'General', intro: 'Help getting around, and what changed lately.',
    icon: 'gear-six-fill' },
  { id: 'appearance', label: 'Appearance', intro: 'How Day by Day looks. Changes show at once.',
    icon: 'palette-fill' },
  { id: 'data', label: 'Data & backup', intro: 'Everything lives in this browser. Export a backup now and then: clearing browser data would erase the app.',
    icon: 'database-fill' },
  { id: 'about', label: 'About', intro: 'A finitude-aware daily focus app.',
    icon: 'info-fill' },
];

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
    b.innerHTML = icon('x', 14);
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
    b.innerHTML = `<span class="settings-nav-icon">${icon(pg.icon, 18)}</span><span class="settings-nav-label"></span><span class="settings-nav-caret">${icon('caret-right', 14)}</span>`;
    b.querySelector('.settings-nav-label').textContent = pg.label;
    b.addEventListener('click', () => show(pg.id, true));
    navList.appendChild(b);

    const page = el('section', 'settings-page');
    page.dataset.page = pg.id;
    page.setAttribute('aria-labelledby', `settings-page-title-${pg.id}`);
    const head = el('div', 'settings-page-head');
    const back = el('button', 'settings-back');
    back.type = 'button';
    back.innerHTML = `${icon('caret-left', 16)}<span>Settings</span>`;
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
  pages.general.append(group('Garden', ...placePicker()));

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

// Your city (2026-12-16): where the Garden's real sun and moon are drawn
// for. A search box over the offline list in js/core/places.js (no
// geolocation, no network), the chosen city above it, and "Use my time
// zone" to go back to none. The rule for which wins is resolvePlace: a city
// in another time zone than the device's is set aside, and a quiet note
// says so. Keyboard: arrows move through the results, Enter picks, Escape
// clears the search first and only then closes Settings.
// Returns the card's two rows: the city, and the search under it.
function placePicker() {
  const current = el('span', 'settings-value settings-place-current');
  const clearBtn = el('button', 'btn btn-ghost settings-place-clear', 'Use my time zone');
  clearBtn.type = 'button';
  const row = controlRow('Your city', 'Used for the garden\'s real sun and moon.', current, clearBtn);
  row.querySelector('.settings-toggle-text').id = 'settings-place-label';

  const search = el('div', 'settings-place-search');
  const input = el('input', 'cat-modal-input settings-place-input');
  input.type = 'search';
  input.id = 'settings-place-input';
  input.placeholder = 'Search for a city';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', 'settings-place-results');
  input.setAttribute('aria-labelledby', 'settings-place-label');
  const list = el('ul', 'settings-place-results');
  list.id = 'settings-place-results';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  const note = el('p', 'settings-hint settings-place-note');
  search.append(input, list, note);

  let results = [];
  let active = -1;
  const deviceTz = deviceTimeZone();
  const zoneLabel = (tz) => (tz ? (TZ_FALLBACK[canonicalTz(tz)]?.name || tz.split('/').pop().replace(/_/g, ' ')) : 'your device');

  function renderCurrent() {
    const city = savedCity();
    current.textContent = city ? `${city.name}, ${city.country}` : `From your time zone (${zoneLabel(deviceTz)})`;
    clearBtn.hidden = !city;
    // Quiet, not a warning: travelling is normal, and the city comes back
    // by itself once the device is home.
    const elsewhere = city && deviceTz && canonicalTz(city.tz) !== canonicalTz(deviceTz);
    note.textContent = elsewhere
      ? `This device is set to another time zone, so the garden follows it (${zoneLabel(deviceTz)}) for now.`
      : '';
    note.hidden = !elsewhere;
  }
  function renderResults() {
    list.innerHTML = '';
    results.forEach((c, i) => {
      const li = el('li', 'settings-place-option');
      li.id = `settings-place-opt-${c.id}`;
      li.dataset.city = c.id;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.append(el('span', 'settings-place-name', c.name), el('span', 'settings-place-country', c.country));
      // pointerdown, not click: the input keeps focus, so the list doesn't
      // blink shut under the finger first.
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(c.id); });
      list.appendChild(li);
    });
    const open = results.length > 0;
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (active >= 0 && results[active]) input.setAttribute('aria-activedescendant', `settings-place-opt-${results[active].id}`);
    else input.removeAttribute('aria-activedescendant');
  }
  function closeResults() { results = []; active = -1; renderResults(); }
  function pick(id) {
    setSavedCity(id);
    input.value = '';
    closeResults();
    renderCurrent();
  }

  input.addEventListener('input', () => {
    results = searchCities(input.value, 6);
    active = results.length ? 0 : -1;
    renderResults();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      renderResults();
    } else if (e.key === 'Enter') {
      if (active >= 0 && results[active]) { e.preventDefault(); pick(results[active].id); }
    } else if (e.key === 'Escape' && (input.value || results.length)) {
      // Settings closes on Escape at the document; a search in progress
      // takes this one. The next Escape closes Settings as usual.
      e.stopPropagation();
      e.preventDefault();
      input.value = '';
      closeResults();
    }
  });
  input.addEventListener('blur', closeResults);
  clearBtn.addEventListener('click', () => { pick(null); input.focus(); });

  renderCurrent();
  return [row, search];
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
  closeBtn.innerHTML = icon('x', 14);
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
    btn.innerHTML = `<span class="dmc-emoji">${areaIcon(cat, 18)}</span><span class="dmc-name">${cat.name}</span>${allTimeHours > 0 ? `<span class="dmc-hours">${allTimeHours.toFixed(0)}h</span>` : ''}`;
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

