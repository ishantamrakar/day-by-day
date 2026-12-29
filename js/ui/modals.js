// UI: the modal dialogs — category editing, quick-add, new area, task detail.
//
// DOM. Not portable.
//
// Each modal owns a single module-level handle (activeQuickAdd, activePicker,
// activeModal) and closes any previous one before opening. That is deliberate:
// stacked modals would fight over the page-inert rule (see
// docs/design-system.md § Modals), so there is only ever one.
//
// The MutationObserver in app.js watches for overlays entering and leaving the
// body and drives the `modal-open` class from that, so every close path —
// including a stray overlay.remove() — is covered without each modal having to
// remember to clean up after itself.

import { formatHours, hexToRgb } from '../core/format.js';
import { makeTimePicker } from './time-picker.js';
import { COLOR_SWATCHES, NEW_AREA_COLOR } from '../core/palette.js';
import { AREA_ICONS, areaIconName, colorForIcon } from '../core/area-icons.js';
import { areaIcon } from './area-icon.js';
import { icon } from './icons.js';

// Appends a rainbow "custom color" button to a container.
// Clicking opens a small positioned popover with a visible <input type="color">,
// a live preview swatch, and Cancel / OK buttons.
// onPick(hex) is called only when OK is confirmed.
export function appendColorPickerSwatch(container, currentColor, onPick, extraClass) {
  const btn = document.createElement('button');
  btn.className = 'cat-modal-swatch swatch-rainbow' + (extraClass ? ' ' + extraClass : '');
  btn.title = 'Custom color';
  btn.type = 'button';

  btn.addEventListener('click', e => {
    e.stopPropagation();
    // Remove any existing custom picker popover
    document.querySelectorAll('.custom-color-pop').forEach(p => p.remove());

    let pendingColor = currentColor || NEW_AREA_COLOR;

    const pop = document.createElement('div');
    pop.className = 'custom-color-pop';

    const title = document.createElement('div');
    title.className = 'custom-color-pop-title';
    title.textContent = 'Custom color';

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = pendingColor;
    colorInput.className = 'custom-color-input';

    const preview = document.createElement('div');
    preview.className = 'custom-color-preview';
    const previewSwatch = document.createElement('span');
    previewSwatch.className = 'custom-color-preview-swatch';
    previewSwatch.style.background = pendingColor;
    const previewHex = document.createElement('span');
    previewHex.className = 'custom-color-preview-hex';
    previewHex.textContent = pendingColor;
    preview.append(previewSwatch, previewHex);

    colorInput.addEventListener('input', () => {
      pendingColor = colorInput.value;
      previewSwatch.style.background = pendingColor;
      previewHex.textContent = pendingColor;
    });

    const actions = document.createElement('div');
    actions.className = 'custom-color-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-ghost';
    cancelBtn.style.fontSize = 'var(--fs-label)';
    cancelBtn.style.padding = '5px 10px';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', e => { e.stopPropagation(); pop.remove(); });

    const okBtn = document.createElement('button');
    okBtn.className = 'btn btn-primary';
    okBtn.style.fontSize = 'var(--fs-label)';
    okBtn.style.padding = '5px 10px';
    okBtn.textContent = 'OK';
    okBtn.type = 'button';
    okBtn.addEventListener('click', e => {
      e.stopPropagation();
      onPick(pendingColor);
      pop.remove();
    });

    actions.append(cancelBtn, okBtn);
    pop.append(title, colorInput, preview, actions);
    document.body.appendChild(pop);

    // Position near the trigger button
    const r = btn.getBoundingClientRect();
    const popW = 180;
    let left = r.left;
    if (left + popW > window.innerWidth - 8) left = window.innerWidth - popW - 8;
    pop.style.left = left + 'px';
    pop.style.top = (r.bottom + 6) + 'px';

    // Close on outside click
    setTimeout(() => {
      const close = ev => {
        if (!pop.contains(ev.target) && ev.target !== btn) {
          pop.remove();
          document.removeEventListener('pointerdown', close, true);
        }
      };
      document.addEventListener('pointerdown', close, true);
    }, 50);
  });

  container.appendChild(btn);
}

let _ctx = null;
export function configure(c) { _ctx = c; }

// Focuses a new window's first field a moment after it opens. Only if focus
// isn't already inside the window: on a busy device the timer can fire late,
// after you've tapped another field, and taking focus back then sent your
// typing to the wrong field (a quick win's hours landed in its name; found as
// a flaky test-hours.mjs check, 2026-12-10).
function focusFirstField(overlay, input, delay, after) {
  setTimeout(() => {
    if (!overlay.isConnected || overlay.contains(document.activeElement)) return;
    input.focus({ preventScroll: true });
    if (after) after();
  }, delay);
}
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// The icon grid both area pickers use: every icon in AREA_ICONS, each in
// the colour it suggests, the current one marked. A radio group, so a
// screen reader hears "Barbell, 1 of 48, selected".
export function buildIconGrid(selected, onPick) {
  const grid = document.createElement('div');
  grid.className = 'area-icon-grid';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', 'Icon');
  AREA_ICONS.forEach(({ name, color }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'area-icon-pick';
    b.dataset.icon = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(name === selected));
    b.setAttribute('aria-label', name.replace(/-/g, ' '));
    b.title = name.replace(/-/g, ' ');
    b.innerHTML = areaIcon({ icon: name, color }, 20);
    b.addEventListener('click', e => {
      e.stopPropagation();
      grid.querySelectorAll('.area-icon-pick').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      onPick(name);
    });
    grid.appendChild(b);
  });
  return grid;
}

// =========================================================
// INLINE CATEGORY EDIT — replaces card top row on pencil click
// =========================================================
export function openCatInlineEdit(cat, card, top, editBtn) {
  // Swap the top row for an edit row
  const editRow = document.createElement('div');
  editRow.className = 'sidebar-cat-edit-row';

  // The area's icon: a button opening the icon grid (an emoji picker until
  // 2026-12-15). Picking one also suggests its colour, as before.
  let editIcon = areaIconName(cat);
  const iconBtn = document.createElement('button');
  iconBtn.className = 'sidebar-cat-edit-emoji';
  iconBtn.title = 'Change icon';
  iconBtn.setAttribute('aria-label', 'Change icon');
  const paintIconBtn = () => { iconBtn.innerHTML = areaIcon({ icon: editIcon, color: editColor }, 18); };

  iconBtn.addEventListener('click', e => {
    e.stopPropagation();
    const existing = document.querySelector('.sidebar-emoji-picker-pop');
    if (existing) { existing.remove(); return; }
    const pop = document.createElement('div');
    pop.className = 'sidebar-emoji-picker-pop';
    pop.appendChild(buildIconGrid(editIcon, name => {
      editIcon = name;
      editColor = colorForIcon(name, editColor);
      colorDot.style.background = editColor;
      if (colorPop) { colorPop.remove(); colorPop = null; }
      paintIconBtn();
      pop.remove();
    }));
    document.body.appendChild(pop);
    const r = iconBtn.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    setTimeout(() => {
      const close = ev => { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('pointerdown', close, true); } };
      document.addEventListener('pointerdown', close, true);
    }, 50);
  });

  const nameInput = document.createElement('input');
  nameInput.className = 'sidebar-cat-edit-input';
  nameInput.value = cat.name;
  nameInput.maxLength = 30;

  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn btn-primary sidebar-cat-edit-save';
  saveBtn.textContent = 'Save';

  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost sidebar-cat-edit-cancel';
  cancelBtn.innerHTML = icon('x', 12);
  cancelBtn.setAttribute('aria-label', 'Cancel');

  // Color dot — shows current color, click to open popover
  let editColor = cat.color || colorForIcon(editIcon, COLOR_SWATCHES[0]);
  const colorDot = document.createElement('button');
  colorDot.className = 'sidebar-color-dot';
  colorDot.style.background = editColor;
  colorDot.title = 'Change color';

  paintIconBtn();
  editRow.append(iconBtn, nameInput, colorDot, saveBtn, cancelBtn);

  // Popover — shown when colorDot is clicked
  let colorPop = null;
  function openColorPop() {
    if (colorPop) { colorPop.remove(); colorPop = null; return; }
    colorPop = document.createElement('div');
    colorPop.className = 'sidebar-color-pop';
    // Deleted areas free their color; archived ones keep holding it
    const usedByOthers = new Set(ctx.categories.filter(c => c.id !== cat.id && !c.deleted).map(c => c.color).filter(Boolean));
    COLOR_SWATCHES.forEach(color => {
      const taken = usedByOthers.has(color);
      const sw = document.createElement('button');
      sw.className = 'cat-modal-swatch sidebar-swatch-sm' + (color === editColor ? ' selected' : '') + (taken ? ' swatch-taken' : '');
      sw.style.background = color;
      sw.title = taken ? 'Already used by another life area' : '';
      sw.disabled = taken;
      sw.addEventListener('click', e => {
        e.stopPropagation();
        if (taken) return;
        editColor = color;
        colorDot.style.background = color;
        colorPop.remove(); colorPop = null;
        paintIconBtn();
      });
      colorPop.appendChild(sw);
    });
    // Custom color picker
    appendColorPickerSwatch(colorPop, editColor, hex => {
      editColor = hex;
      colorDot.style.background = hex;
      paintIconBtn();
      // Close the palette popover after OK — color is committed
      if (colorPop) { colorPop.remove(); colorPop = null; }
    }, 'sidebar-swatch-sm');

    colorDot.insertAdjacentElement('afterend', colorPop);
    setTimeout(() => {
      const close = ev => {
        if (colorPop && !colorPop.contains(ev.target) && ev.target !== colorDot) {
          colorPop.remove(); colorPop = null;
          document.removeEventListener('pointerdown', close, true);
        }
      };
      document.addEventListener('pointerdown', close, true);
    }, 50);
  }
  colorDot.addEventListener('click', e => { e.stopPropagation(); openColorPop(); });

  function confirmEdit() {
    const newName = nameInput.value.trim();
    if (!newName) { nameInput.focus(); return; }
    cat.icon = editIcon; // the old `emoji` stays, unread (js/core/area-icons.js)
    cat.name = newName;
    cat.color = editColor;
    ctx.saveCategories();
    ctx.renderSidebar();
  }

  function cancelEdit() {
    document.querySelectorAll('.sidebar-emoji-picker-pop').forEach(x => x.remove());
    if (colorPop) { colorPop.remove(); colorPop = null; }
    editRow.replaceWith(top);
    editBtn.style.display = '';
  }

  saveBtn.addEventListener('click', e => { e.stopPropagation(); confirmEdit(); });
  cancelBtn.addEventListener('click', e => { e.stopPropagation(); cancelEdit(); });
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmEdit(); }
    if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
  });

  top.replaceWith(editRow);
  editBtn.style.display = 'none';
  nameInput.focus();
  nameInput.select();
}

// =========================================================
// QUICK-ADD MODAL (opened from the rail's area buttons)
// =========================================================
let activeQuickAdd = null;

export function closeQuickAdd() {
  if (activeQuickAdd) { activeQuickAdd.remove(); activeQuickAdd = null; }
}

export function openQuickAddModal(cat) {
  closeQuickAdd();
  closeModal();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay quick-add-modal-overlay';
  activeQuickAdd = overlay;

  const modal = document.createElement('div');
  modal.className = 'quick-add-modal';

  // Header with category badge
  const header = document.createElement('div');
  header.className = 'quick-add-header';

  const badge = document.createElement('div');
  badge.className = 'quick-add-cat-badge';
  badge.innerHTML = areaIcon(cat, 22);
  badge.style.background = cat.color + '22';
  badge.style.border = `1.5px solid ${cat.color}44`;

  const titleBlock = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'quick-add-title';
  title.textContent = `Add to ${cat.name}`;
  const subtitle = document.createElement('div');
  subtitle.className = 'quick-add-subtitle';
  subtitle.textContent = 'Goes straight to Today\'s Top 5 or Backlog';
  titleBlock.append(title, subtitle);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.style.marginLeft = 'auto';
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.addEventListener('click', closeQuickAdd);
  header.append(badge, titleBlock, closeBtn);

  // Task name input
  const inputRow = document.createElement('div');
  inputRow.className = 'quick-add-input-row';
  const taskInput = document.createElement('input');
  taskInput.type = 'text';
  taskInput.className = 'quick-add-input';
  taskInput.placeholder = 'What do you want to work on?';
  taskInput.maxLength = 100;
  inputRow.appendChild(taskInput);

  // Destination: Top 5 or Backlog
  const destRow = document.createElement('div');
  destRow.className = 'quick-add-dest-row';
  let dest = 'top5';

  const makeChip = (label, iconName, value) => {
    const chip = document.createElement('button');
    chip.className = 'quick-add-dest-chip' + (value === dest ? ' active' : '');
    chip.innerHTML = `${icon(iconName, 14)}<span>${label}</span>`;
    chip.addEventListener('click', () => {
      dest = value;
      destRow.querySelectorAll('.quick-add-dest-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
    });
    return chip;
  };
  destRow.append(
    makeChip("Today's Top 5", 'target', 'top5'),
    makeChip('Backlog', 'archive', 'backlog')
  );

  // Repeatable toggle
  const repeatRow = document.createElement('div');
  repeatRow.className = 'quick-add-repeat-row';
  const repeatLabelBlock = document.createElement('label');
  repeatLabelBlock.className = 'quick-add-repeat-label';
  repeatLabelBlock.htmlFor = 'quick-repeat-toggle';
  repeatLabelBlock.innerHTML = 'Repeatable task <span class="quick-add-repeat-sub">Carries forward to tomorrow if not done</span>';

  const toggleSwitch = document.createElement('label');
  toggleSwitch.className = 'toggle-switch';
  const toggleInput = document.createElement('input');
  toggleInput.type = 'checkbox';
  toggleInput.id = 'quick-repeat-toggle';
  const toggleTrack = document.createElement('span');
  toggleTrack.className = 'toggle-track';
  toggleSwitch.append(toggleInput, toggleTrack);
  repeatRow.append(repeatLabelBlock, toggleSwitch);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'quick-add-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', closeQuickAdd);
  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary';
  addBtn.textContent = 'Add Task';
  actions.append(cancelBtn, addBtn);

  function confirmAdd() {
    const name = taskInput.value.trim();
    if (!name) { taskInput.focus({ preventScroll: true }); return; }
    const repeatable = toggleInput.checked;

    if (dest === 'top5' && ctx.getActiveGoals().length < ctx.MAX_GOALS) {
      ctx.state.goals.push({ name, hours: 0, progress: 0, category: cat.id, repeatable });
      ctx.saveState(); ctx.render();
    } else {
      // Goes to backlog if Top 5 is full or backlog was chosen
      ctx.backlog.push({ name, category: cat.id, repeatable });
      ctx.saveBacklog(); ctx.renderBacklog();
      if (dest === 'top5') {
        // Let user know it went to backlog
        subtitle.textContent = 'Top 5 is full — added to Backlog instead';
        subtitle.style.color = 'var(--secondary-deep)';
        setTimeout(closeQuickAdd, 1200);
        return;
      }
    }
    closeQuickAdd();
  }

  addBtn.addEventListener('click', confirmAdd);
  taskInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmAdd(); } if (e.key === 'Escape') closeQuickAdd(); });

  modal.append(header, inputRow, destRow, repeatRow, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) closeQuickAdd(); });
  focusFirstField(overlay, taskInput, 60);
}

// =========================================================
// CATEGORY PICKER (icon-only pill popover)
// =========================================================
let activePicker = null;

export function closePicker() {
  if (activePicker) { activePicker.remove(); activePicker = null; }
  document.removeEventListener('pointerdown', onPickerOutsideClick, true);
}

function onPickerOutsideClick(e) {
  if (activePicker && !activePicker.contains(e.target)) closePicker();
  // Don't close if clicking inside the new-area modal
  if (e.target.closest && e.target.closest('.cat-modal-overlay')) return;
}


// =========================================================
// NEW AREA MODAL — full splash dialog
// =========================================================
let activeModal = null;

export function closeModal() {
  if (activeModal) { activeModal.remove(); activeModal = null; }
}

export function openNewCategoryModal(onSelect) {
  closeModal();

  const DEFAULT_ICON = 'star';

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay cat-modal-overlay';
  activeModal = overlay;

  const modal = document.createElement('div');
  modal.className = 'cat-modal';

  // Header
  const mHeader = document.createElement('div');
  mHeader.className = 'cat-modal-header';
  const mTitle = document.createElement('h2');
  mTitle.className = 'cat-modal-title';
  mTitle.textContent = 'New Life Area';
  const mClose = document.createElement('button');
  mClose.className = 'cat-modal-close';
  mClose.innerHTML = icon('x', 16);
  mClose.addEventListener('click', closeModal);
  mHeader.append(mTitle, mClose);

  // The area's icon: the grid of Phosphor icons (an emoji with a hidden
  // emoji-keyboard input until 2026-12-15). Picking one suggests its colour.
  let selectedIcon = DEFAULT_ICON;
  const iconSection = document.createElement('div');
  iconSection.className = 'cat-modal-section';
  const iconLabel = document.createElement('p');
  iconLabel.className = 'cat-modal-label';
  iconLabel.textContent = 'Choose an icon';
  const iconGrid = buildIconGrid(selectedIcon, name => {
    selectedIcon = name;
    selectedColor = colorForIcon(name, selectedColor);
    buildNewCatSwatches();
  });
  iconSection.append(iconLabel, iconGrid);

  // Name field
  const nameSection = document.createElement('div');
  nameSection.className = 'cat-modal-section';
  const nameLabel = document.createElement('label');
  nameLabel.className = 'cat-modal-label';
  nameLabel.textContent = 'Name this area';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'cat-modal-input';
  nameInput.placeholder = 'e.g. Mountain Biking, Music, Reading…';
  nameInput.maxLength = 30;
  nameSection.append(nameLabel, nameInput);

  // Color swatches
  const colorSection = document.createElement('div');
  colorSection.className = 'cat-modal-section';
  const colorLabel = document.createElement('label');
  colorLabel.className = 'cat-modal-label';
  colorLabel.textContent = 'Pick a color';
  const swatchRow = document.createElement('div');
  swatchRow.className = 'cat-modal-swatches';
  let selectedColor = colorForIcon(DEFAULT_ICON, COLOR_SWATCHES[0]);

  const usedColors = new Set(ctx.categories.filter(c => !c.deleted).map(c => c.color).filter(Boolean));

  function buildNewCatSwatches() {
    swatchRow.innerHTML = '';
    COLOR_SWATCHES.forEach(color => {
      const taken = usedColors.has(color);
      const swatch = document.createElement('button');
      swatch.className = 'cat-modal-swatch' + (color === selectedColor ? ' selected' : '') + (taken ? ' swatch-taken' : '');
      swatch.style.background = color;
      swatch.title = taken ? 'Already used by another life area' : '';
      swatch.disabled = taken && color !== selectedColor;
      swatch.addEventListener('click', () => {
        if (taken) return;
        selectedColor = color;
        swatchRow.querySelectorAll('.cat-modal-swatch').forEach(s => s.classList.remove('selected'));
        swatch.classList.add('selected');
      });
      swatchRow.appendChild(swatch);
    });
    // Custom color picker — on OK, inject/update a swatch and select it
    appendColorPickerSwatch(swatchRow, selectedColor, hex => {
      selectedColor = hex;
      swatchRow.querySelectorAll('.cat-modal-swatch:not(.swatch-rainbow):not(.swatch-custom)').forEach(s => s.classList.remove('selected'));
      let customSw = swatchRow.querySelector('.swatch-custom');
      if (!customSw) {
        customSw = document.createElement('button');
        customSw.className = 'cat-modal-swatch swatch-custom';
        customSw.title = 'Your custom color';
        customSw.addEventListener('click', () => {
          selectedColor = customSw.style.background; // always read current value
          swatchRow.querySelectorAll('.cat-modal-swatch').forEach(s => s.classList.remove('selected'));
          customSw.classList.add('selected');
        });
        swatchRow.querySelector('.swatch-rainbow').insertAdjacentElement('beforebegin', customSw);
      }
      customSw.style.background = hex;
      swatchRow.querySelectorAll('.cat-modal-swatch').forEach(s => s.classList.remove('selected'));
      customSw.classList.add('selected');
    });
  }
  buildNewCatSwatches();

  colorSection.append(colorLabel, swatchRow);

  // Vision note
  const visionSection = document.createElement('div');
  visionSection.className = 'cat-modal-section';
  const visionLabel = document.createElement('label');
  visionLabel.className = 'cat-modal-label';
  visionLabel.textContent = 'Your vision for this area';
  const visionHint = document.createElement('p');
  visionHint.className = 'cat-modal-hint';
  visionHint.textContent = 'Where do you see yourself when this area is thriving? What does success feel like?';
  const visionInput = document.createElement('textarea');
  visionInput.className = 'cat-modal-textarea';
  visionInput.placeholder = 'In 3 years I want to…';
  visionInput.rows = 3;
  visionSection.append(visionLabel, visionHint, visionInput);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'cat-modal-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', closeModal);
  const createBtn = document.createElement('button');
  createBtn.className = 'btn btn-primary';
  createBtn.textContent = 'Create Life Area';
  actions.append(cancelBtn, createBtn);

  function confirmCreate() {
    const name = nameInput.value.trim();
    if (!name) { nameInput.focus({ preventScroll: true }); nameInput.style.borderColor = 'var(--danger)'; return; }
    const id = 'custom_' + Date.now();
    const newCat = { id, name, icon: selectedIcon, color: selectedColor, totalHours: 0, vision: visionInput.value.trim() };
    ctx.categories.push(newCat);
    ctx.saveCategories();
    closeModal();
    ctx.renderSidebar();
    if (onSelect) onSelect(id);
  }

  createBtn.addEventListener('click', confirmCreate);
  nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmCreate(); } });

  modal.append(mHeader, iconSection, nameSection, colorSection, visionSection, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('pointerdown', e => {
    if (e.target === overlay) closeModal();
  });

  focusFirstField(overlay, nameInput, 80);
}

// Build the category pill — the area's icon only, opens context popover (category + repeatable)
// getRepeatable / setRepeatable are optional accessors for the repeatable state
export function createCategoryPill(catId, onCategorySelect, getRepeatable, setRepeatable) {
  let currentCatId = catId || 'general';
  const cat = ctx.getCategoryById(currentCatId);
  const pill = document.createElement('button');
  pill.className = 'cat-pill';
  pill.title = cat.name;
  pill.style.setProperty('--pill-color', cat.color);

  const emojiSpan = document.createElement('span');
  emojiSpan.className = 'cat-pill-emoji';
  emojiSpan.innerHTML = areaIcon(cat, 14);
  pill.appendChild(emojiSpan);

  pill.addEventListener('click', e => {
    e.stopPropagation();
    if (getRepeatable !== undefined) {
      // Full context popover: category + repeatable
      openTaskContextPicker(pill, currentCatId, getRepeatable(), (newCatId, newRepeatable) => {
        currentCatId = newCatId;
        onCategorySelect(newCatId);
        setRepeatable(newRepeatable);
        const newCat = ctx.getCategoryById(newCatId);
        pill.title = newCat.name;
        pill.style.setProperty('--pill-color', newCat.color);
        emojiSpan.innerHTML = areaIcon(newCat, 14);
        ctx.renderSidebar();
      });
    } else {
      // Category-only: same unified modal as Top 5, repeatable row hidden.
      openTaskContextPicker(pill, currentCatId, false, newCatId => {
        currentCatId = newCatId;
        onCategorySelect(newCatId);
        const newCat = ctx.getCategoryById(newCatId);
        pill.title = newCat.name;
        pill.style.setProperty('--pill-color', newCat.color);
        emojiSpan.innerHTML = areaIcon(newCat, 14);
        ctx.renderSidebar();
      }, { showRepeatable: false });
    }
  });

  return pill;
}

// Context popover shown when clicking the pill on an existing task row
// Shows category list + repeatable toggle in one floating panel
// Unified category/context modal. Used by every task-like row (Top 5 goals,
// backlog, distractions). Pass opts.showRepeatable === false to get a
// category-only picker (hides the repeatable toggle) — keeps the backlog and
// distraction pickers visually consistent with Top 5.
export function openTaskContextPicker(anchorEl, currentCatId, currentRepeatable, onConfirm, opts = {}) {
  const showRepeatable = opts.showRepeatable !== false;
  closePicker();
  closeModal();

  let selectedCatId = currentCatId || 'general';

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay task-context-modal-overlay';
  activeModal = overlay;

  const modal = document.createElement('div');
  modal.className = 'task-context-modal';

  // Header
  const header = document.createElement('div');
  header.className = 'task-context-modal-header';
  const title = document.createElement('h3');
  title.className = 'task-context-modal-title';
  title.textContent = showRepeatable ? 'Task Settings' : 'Life Area';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.innerHTML = icon('x', 16);
  closeBtn.addEventListener('click', closeModal);
  header.append(title, closeBtn);
  modal.appendChild(header);

  // Life Area section label — only when the repeatable section follows it,
  // otherwise the modal title already says "Life Area".
  if (showRepeatable) {
    const catLabel = document.createElement('div');
    catLabel.className = 'task-context-section-label';
    catLabel.textContent = 'Life Area';
    modal.appendChild(catLabel);
  }

  // Category list
  const list = document.createElement('div');
  list.className = 'cat-picker-list task-context-cat-list';

  ctx.activeCategories().forEach(cat => {
    const opt = document.createElement('button');
    opt.className = 'cat-picker-option' + (cat.id === selectedCatId ? ' selected' : '');
    opt.dataset.catId = cat.id;
    const emojiSpan = document.createElement('span');
    emojiSpan.className = 'cat-picker-emoji';
    emojiSpan.innerHTML = areaIcon(cat, 16);
    const nameSpan = document.createElement('span');
    nameSpan.textContent = cat.name;
    opt.append(emojiSpan, nameSpan);
    opt.addEventListener('click', () => {
      selectedCatId = cat.id;
      list.querySelectorAll('.cat-picker-option').forEach(o => o.classList.remove('selected'));
      opt.classList.add('selected');
    });
    list.appendChild(opt);
  });

  const newCatBtn = document.createElement('button');
  newCatBtn.className = 'cat-picker-new';
  newCatBtn.innerHTML = icon('plus-bold', 11) + ' New area…';
  newCatBtn.addEventListener('click', () => { closeModal(); openNewCategoryModal(newId => { selectedCatId = newId; }); });
  list.appendChild(newCatBtn);
  modal.appendChild(list);

  // Repeatable toggle row — only in full "Task Settings" mode.
  let toggleInput = null;
  if (showRepeatable) {
    const divider = document.createElement('div');
    divider.className = 'task-context-divider';
    modal.appendChild(divider);

    const repeatRow = document.createElement('div');
    repeatRow.className = 'context-picker-repeat-row';
    const repeatLabel = document.createElement('label');
    repeatLabel.className = 'context-picker-repeat-label';
    repeatLabel.htmlFor = 'ctx-repeat-toggle';
    repeatLabel.innerHTML = '↻ Repeatable <span>carries forward if not done</span>';

    const toggleSwitch = document.createElement('label');
    toggleSwitch.className = 'toggle-switch';
    toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.id = 'ctx-repeat-toggle';
    toggleInput.checked = currentRepeatable;
    const toggleTrack = document.createElement('span');
    toggleTrack.className = 'toggle-track';
    toggleSwitch.append(toggleInput, toggleTrack);
    repeatRow.append(repeatLabel, toggleSwitch);
    modal.appendChild(repeatRow);
  }

  // Done button
  const footer = document.createElement('div');
  footer.className = 'task-context-modal-footer';
  const doneBtn = document.createElement('button');
  doneBtn.className = 'cat-picker-done-btn';
  doneBtn.textContent = 'Done';
  doneBtn.addEventListener('click', () => {
    closeModal();
    onConfirm(selectedCatId, toggleInput ? toggleInput.checked : undefined);
  });
  footer.appendChild(doneBtn);
  modal.appendChild(footer);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Close on backdrop click
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) closeModal(); });

  // Scroll selected into view
  setTimeout(() => {
    const sel = list.querySelector('.cat-picker-option.selected');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }, 50);
}

// =========================================================
// TASK DETAIL MODAL — used by the + button (new task with category + repeatable)
// =========================================================
export function openTaskDetailModal(initial, onConfirm) {
  closeModal(); closeQuickAdd();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay quick-add-modal-overlay';
  activeModal = overlay;

  const modal = document.createElement('div');
  modal.className = 'quick-add-modal';
  // Optional `theme: { accent, dark }` so the modal can match where it was
  // opened from (focus mode passes its session colour and dark). `accent` is
  // any CSS colour; it tints the button, toggle, focus ring and background.
  // No theme: the usual light look.
  const theme = initial.theme;
  if (theme) {
    if (theme.accent) modal.style.setProperty('--modal-accent', theme.accent);
    if (theme.dark) {
      modal.classList.add('task-modal--dark');
      overlay.classList.add('task-modal-overlay--dark');
    }
  }

  // Header
  const header = document.createElement('div');
  header.className = 'quick-add-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'quick-add-title';
  // Callers that add somewhere other than Top 5 pass their own title.
  titleEl.textContent = initial.title || 'Add to Today\'s Top 5';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.style.marginLeft = 'auto';
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.addEventListener('click', closeModal);
  header.append(titleEl, closeBtn);

  // Task input
  const inputRow = document.createElement('div');
  inputRow.className = 'quick-add-input-row';
  const taskInput = document.createElement('input');
  taskInput.type = 'text';
  taskInput.className = 'quick-add-input';
  taskInput.placeholder = initial.placeholder || 'What do you want to work on?';
  taskInput.maxLength = 100;
  taskInput.value = initial.name || '';
  inputRow.appendChild(taskInput);

  // Category selector — pill grid
  const catSection = document.createElement('div');
  catSection.className = 'task-modal-cat-section';
  const catLabel = document.createElement('div');
  catLabel.className = 'cat-modal-label';
  catLabel.textContent = 'Life Area';
  const catGrid = document.createElement('div');
  catGrid.className = 'task-modal-cat-grid';
  let selectedCatId = initial.category || 'general';

  function renderCatGrid() {
    catGrid.innerHTML = '';
    ctx.activeCategories().forEach(cat => {
      const chip = document.createElement('button');
      chip.className = 'task-modal-cat-chip' + (cat.id === selectedCatId ? ' selected' : '');
      chip.style.setProperty('--chip-color', cat.color);
      chip.innerHTML = `${areaIcon(cat, 14)}<span>${cat.name}</span>`;
      chip.addEventListener('click', () => {
        selectedCatId = cat.id;
        catGrid.querySelectorAll('.task-modal-cat-chip').forEach(c => c.classList.remove('selected'));
        chip.classList.add('selected');
      });
      catGrid.appendChild(chip);
    });
    // + New area chip
    const newChip = document.createElement('button');
    newChip.className = 'task-modal-cat-chip task-modal-cat-new';
    newChip.textContent = '+ New';
    newChip.addEventListener('click', () => {
      closeModal();
      openNewCategoryModal(newId => {
        // Re-open this modal with the new category selected
        // Every option carried over (title, theme, placeholder…), so the
        // window comes back as it was, only with the new area chosen.
        openTaskDetailModal({ ...initial, name: taskInput.value, category: newId, repeatable: toggleInput.checked }, onConfirm);
      });
    });
    catGrid.appendChild(newChip);
  }
  renderCatGrid();
  catSection.append(catLabel, catGrid);

  // Repeatable toggle
  const repeatRow = document.createElement('div');
  repeatRow.className = 'quick-add-repeat-row';
  const repeatLabelBlock = document.createElement('label');
  repeatLabelBlock.className = 'quick-add-repeat-label';
  repeatLabelBlock.htmlFor = 'detail-repeat-toggle';
  repeatLabelBlock.innerHTML = 'Repeatable task <span class="quick-add-repeat-sub">Carries forward to tomorrow if not done</span>';
  const toggleSwitch = document.createElement('label');
  toggleSwitch.className = 'toggle-switch';
  const toggleInput = document.createElement('input');
  toggleInput.type = 'checkbox';
  toggleInput.id = 'detail-repeat-toggle';
  toggleInput.checked = initial.repeatable || false;
  const toggleTrack = document.createElement('span');
  toggleTrack.className = 'toggle-track';
  toggleSwitch.append(toggleInput, toggleTrack);
  repeatRow.append(repeatLabelBlock, toggleSwitch);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'cat-modal-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', closeModal);
  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary';
  addBtn.textContent = initial.confirmLabel || 'Add Task';
  addBtn.addEventListener('click', () => {
    const name = taskInput.value.trim();
    if (!name) { taskInput.focus({ preventScroll: true }); return; }
    closeModal();
    onConfirm({ name, category: selectedCatId, repeatable: toggleInput.checked });
  });
  actions.append(cancelBtn, addBtn);

  taskInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); }
    if (e.key === 'Escape') closeModal();
  });

  // `hideRepeatable`: for things that never carry forward (a distraction).
  modal.append(header, inputRow, catSection);
  if (!initial.hideRepeatable) modal.append(repeatRow);
  modal.append(actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) closeModal(); });
  focusFirstField(overlay, taskInput, 60, () => taskInput.setSelectionRange(taskInput.value.length, taskInput.value.length));
}

// Something finished: today's (the + sheet, Done today), or, with `opts`, one
// added from History (js/ui/history/day.js):
//   title, subtitle   what the window says it is
//   day, span         as makeTimePicker
//   needsTime         no Add without an amount
//   tasks             goals the time may go to instead of something new
//   onSave({ name, category, hours, mins, span, task })
//   edit, onDelete()  changing one that's there: { name, category, hours,
//                     maxHours, whole, held }, as app.js editableTime gives it
export function openLogDoneModal(opts = {}) {
  closeQuickAdd();
  closeModal();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay quick-add-modal-overlay';
  activeQuickAdd = overlay;

  const modal = document.createElement('div');
  modal.className = 'quick-add-modal';

  // Header
  const header = document.createElement('div');
  header.className = 'quick-add-header';
  const badge = document.createElement('div');
  badge.className = 'quick-add-cat-badge';
  badge.innerHTML = icon('check-circle-bold', 22);
  badge.style.color = 'var(--accent)';
  badge.style.background = 'rgba(var(--accent-rgb),0.15)';
  badge.style.border = '1.5px solid rgba(var(--accent-rgb),0.35)';
  const titleBlock = document.createElement('div');
  titleBlock.innerHTML = '<div class="quick-add-title"></div><div class="quick-add-subtitle"></div>';
  titleBlock.firstChild.textContent = opts.title || 'Log completed task';
  titleBlock.lastChild.textContent = opts.subtitle || 'Something you already finished today';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.style.marginLeft = 'auto';
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.addEventListener('click', closeQuickAdd);
  header.append(badge, titleBlock, closeBtn);

  // Task name input
  const inputRow = document.createElement('div');
  inputRow.className = 'quick-add-input-row';
  const taskInput = document.createElement('input');
  taskInput.type = 'text';
  taskInput.className = 'quick-add-input';
  taskInput.placeholder = 'What did you get done?';
  taskInput.maxLength = 100;
  // Pre-fill from the text input if something was typed there
  if (!opts.onSave && ctx.quickInputEl && ctx.quickInputEl.value.trim()) {
    taskInput.value = ctx.quickInputEl.value.trim();
    ctx.quickInputEl.value = '';
  }
  inputRow.appendChild(taskInput);

  // Category chips (same pill style as dest chips in quick-add modal)
  const edit = opts.edit || null;
  if (edit) taskInput.value = edit.name;
  let selectedCatId = edit ? edit.category : 'general';
  const catRow = document.createElement('div');
  catRow.className = 'quick-add-dest-row';

  ctx.activeCategories().forEach(cat => {
    const chip = document.createElement('button');
    chip.className = 'quick-add-dest-chip' + (cat.id === selectedCatId ? ' active' : '');
    chip.dataset.cat = cat.id;
    chip.innerHTML = `${areaIcon(cat, 14)}<span>${cat.name}</span>`;
    chip.addEventListener('click', () => { selectedCatId = cat.id; paintCats(selectedCatId); showList(null); });
    catRow.appendChild(chip);
  });

  // The area and the Top 5 are a pill each, and their lists open one at a time:
  // all of them at once made the window longer than a phone (maintainer,
  // 2026-12-28).
  const pills = document.createElement('div');
  pills.className = 'quick-add-pills';
  const pill = (className, list) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `quick-add-dest-chip quick-add-pill ${className}`;
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => showList(list.hidden ? list : null));
    b._list = list;
    list.hidden = true;
    pills.append(b);
    return b;
  };
  const areaPill = pill('quick-add-area-btn', catRow);
  function showList(list) {
    const had = [...pills.children].find(b => !b._list.hidden);
    [...pills.children].forEach(b => { b._list.hidden = b._list !== list; b.setAttribute('aria-expanded', String(b._list === list)); });
    if (!list && had) had.focus({ preventScroll: true }); // the chip that had focus is gone
  }
  function paintCats(id) {
    catRow.querySelectorAll('.quick-add-dest-chip').forEach(c => c.classList.toggle('active', c.dataset.cat === id));
    const cat = ctx.getCategoryById(id);
    areaPill.innerHTML = `${areaIcon(cat, 14)}<span></span>${icon('caret-down', 11)}`;
    areaPill.children[1].textContent = cat.name;
    areaPill.setAttribute('aria-label', `Life area: ${cat.name}`);
  }
  paintCats(selectedCatId);

  // One of today's tasks instead: its name and area show, held still, so
  // nothing in the window moves.
  let task = null, typed = '';
  const taskRow = document.createElement('div');
  taskRow.className = 'quick-add-dest-row quick-add-task-row';
  const pickTask = t => {
    if (!task) typed = taskInput.value;
    task = t;
    taskInput.value = t ? t.name : typed;
    taskInput.disabled = !!t;
    areaPill.disabled = !!t;
    taskPill.classList.toggle('active', !!t);
    paintCats(t ? t.category || 'general' : selectedCatId);
    [...taskRow.children].forEach(c => c.setAttribute('aria-pressed', String(c._task === t)));
    [...taskRow.children].forEach(c => c.classList.toggle('active', c._task === t));
    picker.refresh();
  };
  const tasks = opts.tasks || [], taskPill = tasks.length ? pill('quick-add-task-btn', taskRow) : null;
  if (taskPill) taskPill.innerHTML = `${icon('target-bold', 14)}<span>A Top 5 task</span>${icon('caret-down', 11)}`;
  if (tasks.length) [null, ...tasks].forEach(t => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'quick-add-dest-chip';
    chip._task = t;
    const label = document.createElement('span');
    label.textContent = t ? t.name : 'Something new';
    if (t) chip.innerHTML = areaIcon(ctx.getCategoryById(t.category || 'general'), 14);
    chip.append(label);
    chip.addEventListener('click', () => { pickTask(t); showList(null); });
    taskRow.append(chip);
  });

  // How long it took, and when. Optional: a win without time is still a win.
  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary';
  addBtn.textContent = edit ? 'Save' : opts.onSave ? 'Add' : 'Mark as done';
  const picker = makeTimePicker({
    day: opts.day || ctx.dayTimes, span: opts.span, length: edit ? Math.round(edit.hours * 60) : 0,
    maxMins: () => Math.max(0, Math.floor((edit ? edit.maxHours : 24 - ((task && task.hours) || 0)) * 60)),
    onChange: mins => { addBtn.disabled = !mins && !!(opts.needsTime || task); },
  });

  // Actions
  const actions = document.createElement('div');
  actions.className = 'quick-add-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', closeQuickAdd);

  function confirmLog() {
    if (addBtn.disabled) return;
    const name = taskInput.value.trim();
    if (!name) { taskInput.focus({ preventScroll: true }); return; }
    // Records the hours too (js/ui/done-today.js addQuickDone).
    if (opts.onSave) opts.onSave({ name, mins: picker.getMins(), category: selectedCatId, hours: picker.getHours(), span: picker.getSpan(), task });
    else ctx.addQuickDone(name, picker.getHours(), selectedCatId !== 'general' ? selectedCatId : null, picker.getSpan());
    closeQuickAdd();
  }

  addBtn.addEventListener('click', confirmLog);
  taskInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmLog(); } });
  // Wherever the focus is: the name can be held still, and then has none.
  document.addEventListener('keydown', function onKey(e) {
    if (!overlay.isConnected) document.removeEventListener('keydown', onKey);
    else if (e.key === 'Escape') { e.preventDefault(); closeQuickAdd(); }
  });
  actions.append(cancelBtn, addBtn);
  if (edit) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-ghost quick-add-delete';
    del.textContent = edit.whole ? 'Delete' : 'Delete this time';
    del.addEventListener('click', () => { opts.onDelete(); closeQuickAdd(); });
    actions.prepend(del);
  }
  // A task's own name and area: they show, held still, as when picking one.
  if (edit && edit.held) { taskInput.disabled = true; areaPill.disabled = true; }

  modal.append(header, inputRow, pills, catRow);
  if (tasks.length) { modal.append(taskRow); pickTask(null); }
  modal.append(picker.el, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) closeQuickAdd(); });
  focusFirstField(overlay, taskInput, 60);
}
