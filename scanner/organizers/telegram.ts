import { DAY_MS } from '../../shared/time.ts';
import { plainText, removePhones } from '../text.ts';

export interface Post {
  lines: string[];
  url: string;
  publishedAt: string;
}

/** Demonstrations are announced up to a week ahead. */
const MAX_AGE_MS = 7 * DAY_MS;
const MAX_POST_LENGTH = 20_000;
const TEXT_START = 'js-message_text';

function parsePost(html: string): Post | null {
  const id = /data-post="([\w]+\/\d+)"/.exec(html)?.[1];
  const time = /<time datetime="([^"]+)"/.exec(html)?.[1];
  const start = html.indexOf(TEXT_START);
  if (!id || !time || start < 0 || Number.isNaN(Date.parse(time))) return null;
  const end = html.indexOf('</div>', start);
  const text = html.slice(html.indexOf('>', start) + 1, end < 0 ? undefined : end).slice(0, MAX_POST_LENGTH);
  const lines = text
    .split(/<br\s?\/?>/)
    .map((line) => removePhones(plainText(line).replace(/[*_]/g, '')))
    .filter(Boolean);
  return { lines, url: `https://t.me/${id}`, publishedAt: new Date(time).toISOString() };
}

/** Reads the page Telegram shows to anyone for a public channel. No account or key is involved. */
export function parsePosts(html: string, now: number): Post[] {
  const blocks = html.split('tgme_widget_message_wrap').slice(1);
  if (blocks.length === 0) throw new Error('No posts found on the channel page');
  return blocks.flatMap((block) => {
    const post = parsePost(block);
    const age = post ? now - Date.parse(post.publishedAt) : Infinity;
    return post && age >= 0 && age <= MAX_AGE_MS ? [post] : [];
  });
}
