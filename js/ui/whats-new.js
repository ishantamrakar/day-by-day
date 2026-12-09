// UI: "What's new" — a card after an update, and the full list in Settings.
//
// The notes and the who-sees-what rule live in js/core/releases.js. This
// module only draws them. Storage comes in through the ctx (app.js), like
// every other UI module.
//
// The card is part of the page, not a pop-up: an update often lands on the
// same boot as the morning day modal, and two dialogs at once is exactly the
// stress the app avoids. It sits above the day, says its piece, and goes
// away with "Got it".

import { RELEASES, KINDS, unseenReleases } from '../core/releases.js';

const CARD_ID = 'whats-new-card';

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

// One release: kind tags and lines, grouped in KINDS order.
function releaseBody(release) {
  const list = document.createElement('ul');
  list.className = 'whats-new-list';
  Object.keys(KINDS).forEach(kind => {
    release.items.filter(it => it.kind === kind).forEach(it => {
      const li = document.createElement('li');
      const tag = document.createElement('span');
      tag.className = `whats-new-tag whats-new-tag-${kind}`;
      tag.textContent = KINDS[kind];
      const text = document.createElement('span');
      text.textContent = it.text;
      li.append(tag, text);
      list.appendChild(li);
    });
  });
  return list;
}

// ctx: { lastSeen: string|null, markSeen(version) }
// Shows the card if this browser hasn't seen the latest notes. Returns
// whether it did.
export function showWhatsNewIfUnseen(ctx) {
  const unseen = unseenReleases(ctx.lastSeen);
  if (!unseen.length || document.getElementById(CARD_ID)) return false;
  const latest = unseen[0];

  const card = document.createElement('section');
  card.id = CARD_ID;
  card.className = 'whats-new-card';
  card.setAttribute('aria-label', "What's new");

  const head = document.createElement('div');
  head.className = 'whats-new-head';
  const title = document.createElement('h2');
  title.className = 'whats-new-title';
  title.textContent = "What's new";
  const meta = document.createElement('span');
  meta.className = 'whats-new-meta';
  meta.textContent = `Version ${latest.version} · ${formatDate(latest.date)}`;
  head.append(title, meta);

  // Several releases unseen (a long break): the newest in full, the rest
  // a tap away rather than a wall of text.
  const body = releaseBody(latest);

  const actions = document.createElement('div');
  actions.className = 'whats-new-actions';
  if (unseen.length > 1 || RELEASES.length > 1) {
    const all = document.createElement('button');
    all.className = 'btn btn-ghost whats-new-all';
    all.textContent = unseen.length > 1 ? `See all ${unseen.length} updates` : 'Earlier updates';
    all.addEventListener('click', openWhatsNewModal);
    actions.appendChild(all);
  }
  const ok = document.createElement('button');
  ok.className = 'btn btn-primary whats-new-ok';
  ok.textContent = 'Got it';
  ok.addEventListener('click', () => {
    ctx.markSeen(RELEASES[0].version);
    card.remove();
  });
  actions.appendChild(ok);

  card.append(head, body, actions);
  const anchor = document.getElementById('nudge-banner');
  if (anchor) anchor.before(card);
  else document.getElementById('main-content')?.prepend(card);
  return true;
}

// Settings → What's new: every release, newest first. Follows the modal
// rules (docs/design-system.md § Modals): an overlay on <body>, closed by
// ✕, a tap outside, or Escape.
export function openWhatsNewModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay cat-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'cat-modal whats-new-modal';

  const header = document.createElement('div');
  header.className = 'cat-modal-header';
  const title = document.createElement('h3');
  title.className = 'cat-modal-title';
  title.textContent = "What's new";
  const closeBtn = document.createElement('button');
  closeBtn.className = 'cat-modal-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';
  const onKey = e => { if (e.key === 'Escape') close(); };
  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  }
  document.addEventListener('keydown', onKey);
  closeBtn.addEventListener('click', close);
  header.appendChild(closeBtn);
  header.prepend(title);
  modal.appendChild(header);

  RELEASES.forEach(release => {
    const section = document.createElement('div');
    section.className = 'cat-modal-section whats-new-release';
    const label = document.createElement('p');
    label.className = 'cat-modal-label';
    label.textContent = `Version ${release.version} · ${formatDate(release.date)}`;
    section.append(label, releaseBody(release));
    modal.appendChild(section);
  });

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
}
