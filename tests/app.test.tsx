// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BlockEvent } from '../shared/event.ts';
import { makeEvent } from './helpers.ts';

vi.mock('../src/components/MapView.tsx', () => ({ default: () => <div>מפה</div> }));

const HOUR = 3_600_000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();
const dayOf = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + offset));

const reported = (): BlockEvent =>
  makeEvent({
    id: 'news-1', title: 'דיווח על חסימה', place: 'כביש 4', city: 'בני ברק', closure: 'reported', official: false,
    policeStatus: null, start: null, end: null, day: dayOf(0), reportedAt: iso(-HOUR / 2),
    sources: [{ outlet: 'ynet', url: 'https://ynet.test/1', publishedAt: iso(-HOUR / 2), official: false }],
  });
const planned = (): BlockEvent =>
  makeEvent({ id: 'police-2', day: dayOf(48 * HOUR), start: iso(48 * HOUR), end: null, closure: 'approved', roads: ['קפלן', 'בגין'] });

function serve(events: BlockEvent[], isUp = true) {
  vi.stubGlobal('fetch', async (url: string) => {
    if (!isUp) throw new TypeError('offline');
    if (url.includes('api.github.com')) {
      return url.includes('/branches/') ? Response.json({}) : new Response('', { status: 404 });
    }
    if (url.includes('overrides')) return new Response('', { status: 404 });
    const health = [{ id: 'police', name: 'משטרת ישראל', ok: true, checkedAt: iso(0), lastOkAt: iso(0), items: 9 }];
    return Response.json({ version: 1, updatedAt: iso(0), events, health });
  });
}

async function open(path: string) {
  window.history.replaceState(null, '', path);
  const { App } = await import('../src/App.tsx');
  render(<App />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
}

beforeEach(() => {
  vi.stubEnv('VITE_GITHUB_REPO', 'someone/blocklive');
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  window.scrollTo = () => {};
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('home', () => {
  test('lists a reported closure with its status and source in words', async () => {
    serve([reported()]);
    await open('/');
    const row = screen.getByRole('link', { name: /כביש 4, בני ברק/ });
    expect(row.textContent).toContain('חסום עכשיו');
    expect(row.textContent).toContain('לא רשמי: ynet');
  });
  test('opens an event and comes back', async () => {
    serve([planned()]);
    await open('/');
    fireEvent.click(screen.getByRole('button', { name: 'לכל השבוע' }));
    fireEvent.click(screen.getByRole('link', { name: /רחוב קפלן/ }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('רחוב קפלן, תל אביב');
    expect(screen.getByText(/שעת סיום לא פורסמה/)).toBeTruthy();
    expect(screen.getByText('בגין')).toBeTruthy();
    expect(document.activeElement?.id).toBe('main');
    fireEvent.click(screen.getByRole('link', { name: /חזרה/ }));
    expect(window.location.pathname).toBe('/');
    expect(document.title).toBe('BlockLive: חסימות כבישים בגלל הפגנות');
  });
  test('remembers the chosen city', async () => {
    serve([reported()]);
    await open('/');
    fireEvent.change(screen.getByLabelText('עיר'), { target: { value: 'בני ברק' } });
    expect(window.localStorage.getItem('blocklive.city')).toBe('בני ברק');
  });
  test('an empty list does not promise open roads', async () => {
    serve([]);
    await open('/');
    expect(screen.getByText(/לא אומר בוודאות/)).toBeTruthy();
  });
  test('a failed load says so and offers another try', async () => {
    serve([], false);
    await open('/');
    expect(screen.getByRole('alert').textContent).toContain('המידע לא נטען');
    serve([reported()]);
    fireEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }));
    expect(await screen.findByRole('link', { name: /כביש 4/ })).toBeTruthy();
  });
  test('switches to dark mode and remembers it', async () => {
    serve([]);
    await open('/');
    fireEvent.click(screen.getByRole('button', { name: 'מצב כהה' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('blocklive.theme')).toBe('dark');
  });
});

describe('manual fixes that fail to load', () => {
  const hidden = () => ({ version: 1, hidden: ['news-1'], edits: {} });
  const withOverrides = (answer: () => Response) => {
    serve([reported()]);
    const read = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string) => (url.includes('overrides') ? answer() : read(url)));
  };
  test('a hidden event stays hidden when a later refresh fails', async () => {
    withOverrides(() => Response.json(hidden()));
    await open('/');
    expect(screen.queryByRole('link', { name: /כביש 4/ })).toBeNull();
    withOverrides(() => new Response('', { status: 429 }));
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByRole('link', { name: /כביש 4/ })).toBeNull();
  });
  test('the reader is told when they never loaded', async () => {
    withOverrides(() => new Response('', { status: 503 }));
    await open('/');
    expect(screen.getByText(/התיקונים הידניים לא נטענו/)).toBeTruthy();
  });
});

test.each([
  ['/about', 'מקורות והסרת אחריות'],
  ['/accessibility', 'הצהרת נגישות'],
  ['/nowhere', 'הדרך הזו חסומה'],
  ['/event/gone', 'האירוע לא נמצא'],
])('%s has its own heading', async (path, heading) => {
  serve([]);
  await open(path);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(heading);
});

describe('admin', () => {
  const signIn = async () => {
    await open('/admin');
    fireEvent.change(screen.getByLabelText('מפתח GitHub'), { target: { value: 'test-key' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'כניסה' })); });
    await screen.findByRole('heading', { name: 'תקינות מקורות' });
  };
  const savedBodies = () => {
    const bodies: Array<{ content: string }> = [];
    const read = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method !== 'PUT') return read(url, init);
      bodies.push(JSON.parse(String(init.body)));
      return Response.json({ content: { sha: 's' } });
    });
    return bodies;
  };

  test('hides an event', async () => {
    serve([planned()]);
    const bodies = savedBodies();
    await signIn();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^הסתרת/ })); });
    expect(JSON.parse(atob(bodies[0]!.content)).hidden).toEqual(['police-2']);
    expect(await screen.findByRole('button', { name: /^הצגת/ })).toBeTruthy();
    expect(screen.getByText(/נשמר/)).toBeTruthy();
  });
  test('edits an event', async () => {
    serve([planned()]);
    const bodies = savedBodies();
    await signIn();
    fireEvent.click(screen.getByRole('button', { name: /^עריכת/ }));
    const form = within(screen.getByRole('form', { name: /^עריכת/ }));
    fireEvent.change(form.getByLabelText(/^רחובות/), { target: { value: '' } });
    fireEvent.change(form.getByLabelText('סוג'), { target: { value: 'possible' } });
    await act(async () => { fireEvent.click(form.getByRole('button', { name: 'שמירה' })); });
    expect(JSON.parse(atob(bodies[0]!.content)).edits['police-2']).toEqual({ roads: [], closure: 'possible' });
  });
  test('leaves no key behind after signing out', async () => {
    serve([]);
    await signIn();
    expect(window.sessionStorage.length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'יציאה' }));
    expect(window.sessionStorage.length).toBe(0);
  });
});
