import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { EMPTY_OVERRIDES, setHidden } from '../shared/overrides.ts';

const load = async () => import('../src/admin/github.ts');

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_GITHUB_REPO', 'someone/blocklive');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('manual fixes on GitHub', () => {
  test('starts empty when no file was saved yet', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/branches/') ? Response.json({}) : new Response('', { status: 404 }));
    const { readOverrides } = await load();
    expect(await readOverrides('t')).toEqual({ overrides: EMPTY_OVERRIDES, sha: null });
  });
  test('saves to the overrides branch and reads it back', async () => {
    let saved: { content: string; branch: string } | null = null;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer t');
      expect(url.startsWith('https://api.github.com/repos/someone/blocklive/')).toBe(true);
      if (url.includes('/branches/')) return Response.json({});
      if (init.method === 'PUT') {
        saved = JSON.parse(String(init.body));
        return Response.json({ content: { sha: 'new' } });
      }
      return Response.json({ content: saved!.content, sha: 'new' });
    });
    const { readOverrides, saveOverrides } = await load();
    const overrides = setHidden(EMPTY_OVERRIDES, 'police-1', true);
    expect((await saveOverrides('t', { overrides, sha: null }, 'Hide')).sha).toBe('new');
    expect(saved!.branch).toBe('overrides');
    expect((await readOverrides('t')).overrides).toEqual(overrides);
  });
  test.each([[401, 'לא תקין'], [403, 'הרשאה'], [409, 'בינתיים'], [500, '500']])('explains error %i', async (status, text) => {
    vi.stubGlobal('fetch', async () => new Response('', { status }));
    const { readOverrides } = await load();
    await expect(readOverrides('t')).rejects.toThrow(text);
  });
  test('explains a lost connection and a damaged file', async () => {
    const { readOverrides, encodeBase64 } = await load();
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    await expect(readOverrides('t')).rejects.toThrow('אין חיבור');
    vi.stubGlobal('fetch', async () => Response.json({ content: encodeBase64('{"version":2}'), sha: 'x' }));
    await expect(readOverrides('t')).rejects.toThrow('פגום');
  });
  test('does nothing until a repository is configured', async () => {
    vi.stubEnv('VITE_GITHUB_REPO', '');
    const { readOverrides } = await load();
    await expect(readOverrides('t')).rejects.toThrow('לא מחובר');
  });
});
