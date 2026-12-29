import { z } from 'zod';

const repoSchema = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const configured = repoSchema.safeParse(import.meta.env.VITE_GITHUB_REPO);

/** "owner/name" of the public repository, or null when running locally. */
export const GITHUB_REPO: string | null = configured.success ? configured.data : null;
export const DATA_BRANCH = 'data';
export const OVERRIDES_BRANCH = 'overrides';
export const OVERRIDES_FILE = 'overrides.json';

const rawBase = (branch: string): string =>
  GITHUB_REPO ? `https://raw.githubusercontent.com/${GITHUB_REPO}/${branch}` : '/data';

export const EVENTS_URL = `${rawBase(DATA_BRANCH)}/events.json`;
export const OVERRIDES_URL = `${rawBase(OVERRIDES_BRANCH)}/${OVERRIDES_FILE}`;
export const CONTACT_URL = GITHUB_REPO ? `https://github.com/${GITHUB_REPO}/issues` : null;
