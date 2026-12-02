// Platform: one active tab.
//
// Why (2026-12): every tab keeps its own copy of the day in memory and saves
// the whole store. With two tabs open, whichever saved last silently erased
// the other's changes; at midnight both showed the day-transition modal and
// the second answer overwrote the first. Decision: only one tab is active at
// a time. Older tabs stop writing and show a calm overlay.
//
// How: a Web Lock held for the tab's lifetime. A new tab takes it with
// `steal`, which rejects the old holder's request, and that is how the old tab
// learns it lost. The browser releases the lock when a tab closes or crashes,
// so there is no stale "someone else has it" state to clean up.
//
// Exception: while a focus session runs in the active tab, a new tab does NOT
// take over on its own. It asks first ("Use here"), because taking over
// interrupts the session; the new tab's crash recovery then offers to pick it
// up. "Use here" always reloads, so the taking tab boots from fresh storage
// instead of whatever it held in memory.
//
// Browsers without Web Locks (very old ones) keep the old behaviour: every
// tab is active.

const LOCK_NAME = 'daybyday-active-tab';
// "This tab is (or asked to become) the active one." sessionStorage is per
// tab and survives a reload, so a reload of the active tab always reclaims,
// even mid-session, when its outgoing page may still hold the lock for a
// moment (that reload is exactly the crash-recovery case). Set by a
// successful claim and by "Use here"; cleared when another tab takes over.
// Not a daybyday_ localStorage key: never exported, never seen by other tabs.
const OWNER_FLAG = 'daybyday-tab-owner';
const setOwnerFlag = (on) => {
  try {
    if (on) sessionStorage.setItem(OWNER_FLAG, '1');
    else sessionStorage.removeItem(OWNER_FLAG);
  } catch (e) { /* no sessionStorage: a reload is then a normal open */ }
};

// Resolves to { active: true } once this tab holds the lock, or
// { active: false, reason: 'busy' } when another tab is active and
// `isBusyElsewhere()` says it is in the middle of something (a focus session).
// `onLost` runs if a newer tab later takes the lock from this one.
export async function claimTab({ isBusyElsewhere = () => false, onLost = () => {} } = {}) {
  if (typeof navigator === 'undefined' || !navigator.locks) return { active: true };

  let insisted = false;
  try { insisted = sessionStorage.getItem(OWNER_FLAG) === '1'; } catch (e) { /* normal open */ }

  if (!insisted) {
    try {
      const { held = [] } = await navigator.locks.query();
      if (held.some(l => l.name === LOCK_NAME) && isBusyElsewhere()) {
        return { active: false, reason: 'busy' };
      }
    } catch (e) { /* query unavailable: fall through and take the lock */ }
  }

  await new Promise(resolve => {
    navigator.locks.request(LOCK_NAME, { steal: true }, () => {
      resolve();
      return new Promise(() => {}); // hold until the tab goes away
    }).catch(() => { // stolen by a newer tab
      setOwnerFlag(false);
      onLost();
    });
  });
  setOwnerFlag(true);
  return { active: true };
}

// "Use here": take over on the next boot, unconditionally.
export function useHere() {
  setOwnerFlag(true);
  location.reload();
}
