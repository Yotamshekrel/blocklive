import { XMLParser } from 'fast-xml-parser';
import { DAY_MS } from '../../shared/time.ts';
import { readText, type Fetcher } from '../http.ts';
import { plainText, removePhones } from '../text.ts';

export interface NewsItem {
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  outlet: string;
  /** Published by the people who organise the demonstration. */
  organizer?: boolean;
}

export interface Feed {
  id: string;
  name: string;
  url: string;
  /** Aggregators name the real outlet inside each item. */
  isAggregator?: boolean;
}

const googleNews = (query: string): string =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:1d`)}&hl=he&gl=IL&ceid=IL:he`;

export const FEEDS: readonly Feed[] = [
  { id: 'ynet', name: 'ynet', url: 'https://www.ynet.co.il/Integration/StoryRss1854.xml' },
  { id: 'walla', name: 'וואלה', url: 'https://rss.walla.co.il/feed/22' },
  { id: 'maariv', name: 'מעריב', url: 'https://www.maariv.co.il/Rss/RssFeedsMivzakiChadashot' },
  { id: 'haaretz', name: 'הארץ', url: 'https://www.haaretz.co.il/srv/htz---all-articles' },
  { id: 'israelhayom', name: 'ישראל היום', url: 'https://www.israelhayom.co.il/rss.xml' },
  { id: 'c14', name: 'ערוץ 14', url: 'https://www.now14.co.il/feed/' },
  { id: 'inn', name: 'ערוץ 7', url: 'https://www.inn.co.il/Rss.aspx' },
  { id: 'srugim', name: 'סרוגים', url: 'https://www.srugim.co.il/feed' },
  { id: 'jdn', name: 'JDN', url: 'https://www.jdn.co.il/feed/' },
  { id: 'mako', name: 'N12', url: 'https://rcs.mako.co.il/rss/news-military.xml' },
  { id: 'google-1', name: 'Google News: חסימות', url: googleNews('חסימות כבישים הפגנה'), isAggregator: true },
  { id: 'google-2', name: 'Google News: כביש נחסם', url: googleNews('כביש נחסם מפגינים'), isAggregator: true },
  {
    // These outlets refuse GitHub's servers, so their public headlines come through Google News.
    id: 'google-3',
    name: 'Google News: מעריב, ערוץ 14, ערוץ 7',
    url: googleNews(
      '(site:maariv.co.il OR site:c14.co.il OR site:inn.co.il) -site:sport1.maariv.co.il (הפגנה OR מפגינים OR חסימת)',
    ),
    isAggregator: true,
  },
  {
    id: 'google-4',
    name: 'Google News: הפגנות קרובות',
    url: googleNews('(הפגנה OR הפגנת OR עצרת OR מחאה) (הערב OR מחר OR "מוצאי שבת")'),
    isAggregator: true,
  },
  {
    id: 'google-5',
    name: 'Google News: מוקדי הפגנות',
    url: googleNews('(הפגנה OR הפגנת OR מפגינים) (קפלן OR בגין OR איילון OR "כיכר הבימה" OR "כיכר פריז" OR צומת)'),
    isAggregator: true,
  },
];

/** Outlets we accept through an aggregator, by site address. Names alone are easy to imitate. */
const OUTLET_BY_HOST: Readonly<Record<string, string>> = {
  'ynet.co.il': 'ynet',
  'walla.co.il': 'וואלה',
  'maariv.co.il': 'מעריב',
  'haaretz.co.il': 'הארץ',
  'israelhayom.co.il': 'ישראל היום',
  'c14.co.il': 'ערוץ 14',
  'now14.co.il': 'ערוץ 14',
  'inn.co.il': 'ערוץ 7',
  'srugim.co.il': 'סרוגים',
  'jdn.co.il': 'JDN',
  'mako.co.il': 'N12',
  'kan.org.il': 'כאן חדשות',
  '13tv.co.il': 'חדשות 13',
  'globes.co.il': 'גלובס',
  'makorrishon.co.il': 'מקור ראשון',
  'kikar.co.il': 'כיכר השבת',
  'bhol.co.il': 'בחדרי חרדים',
};

export function outletByUrl(siteUrl: string): string | null {
  if (!URL.canParse(siteUrl)) return null;
  const host = new URL(siteUrl).hostname.replace(/^www\./, '');
  return Object.hasOwn(OUTLET_BY_HOST, host) ? OUTLET_BY_HOST[host]! : null;
}

/** Long enough for any real headline or summary. */
const MAX_FIELD_LENGTH = 5_000;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  processEntities: false,
  parseTagValue: false,
  isArray: (name) => name === 'item',
});

/** Feeds often escape their markup twice. Elements with attributes arrive as objects. */
function asText(value: unknown): string {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)['#text'] : value;
  return typeof raw === 'string' ? plainText(plainText(raw.slice(0, MAX_FIELD_LENGTH))) : '';
}

function sourceUrl(value: unknown): string {
  const url = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)['@url'] : null;
  return typeof url === 'string' ? url : '';
}

function asHttpUrl(value: string): string | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
}

export function parseFeed(xml: string, feed: Feed, now: number): NewsItem[] {
  const channel = parser.parse(xml)?.rss?.channel;
  if (channel === undefined) throw new Error('Not an RSS feed');
  const items: unknown = channel?.item ?? [];
  if (!Array.isArray(items)) throw new Error('Unexpected feed shape');
  return items.flatMap((raw: Record<string, unknown>) => {
    const publishedMs = Date.parse(asText(raw.pubDate));
    const url = asHttpUrl(asText(raw.link));
    const rawTitle = asText(raw.title);
    const sourceName = asText(raw.source);
    const outlet = feed.isAggregator ? outletByUrl(sourceUrl(raw.source)) : feed.name;
    const isRecent = publishedMs <= now + DAY_MS / 24 && now - publishedMs <= DAY_MS;
    if (!url || !rawTitle || !outlet || !isRecent) return [];
    const suffix = ` - ${sourceName}`;
    const title = feed.isAggregator && rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle;
    return [
      {
        title: removePhones(title).slice(0, 300),
        summary: feed.isAggregator ? '' : removePhones(asText(raw.description)).slice(0, 600),
        url,
        publishedAt: new Date(Math.min(publishedMs, now)).toISOString(),
        outlet,
      },
    ];
  });
}

export async function fetchFeed(feed: Feed, fetcher: Fetcher, now: number): Promise<NewsItem[]> {
  return parseFeed(await readText(await fetcher(feed.url)), feed, now);
}
