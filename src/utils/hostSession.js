const KEY = "party-game-hub-host-session";

export function saveHostSession(code) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, savedAt: Date.now() }));
  } catch {
    // localStorage unavailable — resume just won't be offered next time
  }
}

export function getSavedHostSession() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearHostSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
