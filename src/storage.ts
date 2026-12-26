// Saved games and settings. Some browsers block or fill up storage; the game then plays on without saving.
export function load(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* not saved */ } }
export function forget(key: string) { try { localStorage.removeItem(key); } catch { /* nothing saved */ } }
