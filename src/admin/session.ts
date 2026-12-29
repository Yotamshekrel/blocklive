/** The key lives in this tab only and is gone when the tab closes. */
const KEY = 'blocklive.admin-token';

export function readToken(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch (error) {
    console.warn('Session storage is not available', error);
    return null;
  }
}

export function writeToken(token: string | null): void {
  try {
    if (token) window.sessionStorage.setItem(KEY, token);
    else window.sessionStorage.removeItem(KEY);
  } catch (error) {
    console.warn('The key will be forgotten on refresh', error);
  }
}
