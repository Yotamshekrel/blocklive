import { z } from 'zod';
import { EMPTY_OVERRIDES, overridesSchema, type Overrides } from '../../shared/overrides.ts';
import { GITHUB_REPO, OVERRIDES_BRANCH, OVERRIDES_FILE } from '../config.ts';

const fileSchema = z.object({ content: z.string(), sha: z.string() });
const savedSchema = z.object({ content: z.object({ sha: z.string() }) });

export interface OverridesFile {
  overrides: Overrides;
  /** Version of the file on GitHub, or null when it does not exist yet. */
  sha: string | null;
}

export class AdminError extends Error {}

const MESSAGES: Record<number, string> = {
  401: 'המפתח לא תקין או שפג תוקפו.',
  403: 'למפתח אין הרשאה לשנות את הקובץ.',
  404: 'הקובץ או הענף לא נמצאו. בדקו שהמפתח שייך למאגר הזה.',
  409: 'מישהו שינה את הקובץ בינתיים. התחברו מחדש ונסו שוב.',
  422: 'מישהו שינה את הקובץ בינתיים. התחברו מחדש ונסו שוב.',
};

export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

export function decodeBase64(encoded: string): string {
  const binary = atob(encoded.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

async function callGitHub(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  if (!GITHUB_REPO) throw new AdminError('האתר עוד לא מחובר למאגר ב-GitHub.');
  try {
    return await fetch(`https://api.github.com/repos/${GITHUB_REPO}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
  } catch (error) {
    console.error('GitHub is not reachable', error);
    throw new AdminError('אין חיבור ל-GitHub. נסו שוב.');
  }
}

function assertOk(response: Response): void {
  if (response.ok) return;
  throw new AdminError(MESSAGES[response.status] ?? `GitHub החזיר שגיאה ${response.status}.`);
}

const contentsPath = `/contents/${OVERRIDES_FILE}`;

export async function readOverrides(token: string): Promise<OverridesFile> {
  // The branch check tells a wrong key apart from a file that was never saved.
  assertOk(await callGitHub(token, `/branches/${OVERRIDES_BRANCH}`));
  const response = await callGitHub(token, `${contentsPath}?ref=${OVERRIDES_BRANCH}`);
  if (response.status === 404) return { overrides: EMPTY_OVERRIDES, sha: null };
  assertOk(response);
  const file = fileSchema.parse(await response.json());
  const parsed = overridesSchema.safeParse(JSON.parse(decodeBase64(file.content)));
  if (!parsed.success) throw new AdminError('קובץ התיקונים ב-GitHub פגום. צריך לתקן אותו ידנית.');
  return { overrides: parsed.data, sha: file.sha };
}

export async function saveOverrides(
  token: string,
  { overrides, sha }: OverridesFile,
  message: string,
): Promise<OverridesFile> {
  const valid = overridesSchema.parse(overrides);
  const response = await callGitHub(token, contentsPath, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      branch: OVERRIDES_BRANCH,
      content: encodeBase64(`${JSON.stringify(valid, null, 2)}\n`),
      ...(sha ? { sha } : {}),
    }),
  });
  assertOk(response);
  return { overrides: valid, sha: savedSchema.parse(await response.json()).content.sha };
}
