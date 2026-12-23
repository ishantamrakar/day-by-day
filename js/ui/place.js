// UI: the Garden's place — the saved city, the device's time zone, and the
// coordinates the sky is drawn for.
//
// DOM-side (reads the device's time zone and storage). The rule for which
// coordinates win is resolvePlace in js/core/places.js; the setting itself
// is Settings → General → Your city (js/ui/settings.js).

import { PLACE_KEY } from '../core/keys.js';
import { resolvePlace, cityById } from '../core/places.js';
import { storageGet, storageSet, storageRemove } from '../platform/storage.js';

// The device's IANA zone ("Asia/Kathmandu"), or null if the platform won't say.
export function deviceTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) { return null; }
}

// The saved city, or null. An id no longer in the list reads as none.
export function savedCity() {
  return cityById(storageGet(PLACE_KEY));
}

// null = use my time zone (the key is removed, not set to an empty value).
export function setSavedCity(id) {
  if (id && cityById(id)) storageSet(PLACE_KEY, id);
  else storageRemove(PLACE_KEY);
}

// {lat, lon, source: 'city'|'timezone'|'default', name, tz}: where the sky is.
export function currentPlace(now = new Date()) {
  return resolvePlace(storageGet(PLACE_KEY), deviceTimeZone(), -now.getTimezoneOffset());
}
