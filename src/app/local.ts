import { WritableSignal, signal } from '@angular/core';

/**
 * A signal whose value survives a reload.
 *
 * The community layer has no backend: the deployed API answers only the
 * catalogue. Without this, signing in, writing a post or casting a vote would
 * be undone by a refresh, and none of those screens could be judged. It exists
 * for the stand-in only — when the real endpoints land, state comes back from
 * the server and this goes away with them.
 *
 * Reads are defensive on purpose. `localStorage` holds whatever an earlier
 * version of this app wrote, and neither stale JSON nor a browser that refuses
 * storage altogether (Safari in private mode throws on write) may stop the app
 * from starting. Either way the caller gets `initial`.
 */
export function persisted<T>(key: string, initial: T): WritableSignal<T> {
  const inner = signal(load(key, initial));

  // set/update are replaced rather than wrapped in an `effect` so that this
  // can be called from a field initialiser, where no injection context exists.
  const set = inner.set.bind(inner);
  const update = inner.update.bind(inner);
  inner.set = (value) => {
    set(value);
    save(key, value);
  };
  inner.update = (fn) => {
    update(fn);
    save(key, inner());
  };
  return inner;
}

function load<T>(key: string, initial: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? initial : (JSON.parse(raw) as T);
  } catch {
    return initial;
  }
}

function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The signal still holds the value for this
    // session, which is the most that can be promised.
  }
}
