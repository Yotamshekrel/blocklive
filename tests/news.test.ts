import { describe, expect, test } from 'vitest';
import { outletByUrl, parseFeed, type Feed, type NewsItem } from '../scanner/news/feeds.ts';
import { extractWithGemini } from '../scanner/news/gemini.ts';
import { extractByKeywords, findCity, isCandidate } from '../scanner/news/keywords.ts';
import { NOW } from './helpers.ts';

const item = (title: string, summary = ''): NewsItem => ({
  title, summary, url: 'https://example.com/a', outlet: 'ynet', publishedAt: '2026-12-30T10:00:00.000Z',
});
const first = (title: string, summary = '') => extractByKeywords(item(title, summary))[0];

describe('candidate filter', () => {
  test.each([
    ['לאחר הפגנות חרדים: כביש 4 נפתח לתנועה', true],
    ['הפגנת חרדים באזור בני ברק: זה הצפי לפקקים וחסימת כבישים', true],
    ['הפגנה בכיכר פריז: הכביש נחסם', true],
    ['המשטרה עוצרת מאות מפגינים, אך מזניחה את איסוף הראיות', false],
    ['חסימות כבישים ועימותים: מחאות הימין משתלטות על הנמלים בבריטניה', false],
    ['כביש 6 נחסם בגלל תאונה', false],
    ['נתיבי איילון נפתחו לתנועה', true],
  ])('%s', (title, expected) => {
    expect(isCandidate(item(title))).toBe(expected);
  });
});

describe('keyword reading', () => {
  test('a road blocked now', () => {
    expect(first('הפגנת הפלג: חרדים חוסמים את כביש 4 באזור מחלף גן יבנה')).toMatchObject({
      mode: 'blocking', place: 'כביש 4, מחלף גן יבנה', city: 'גן יבנה', day: '2026-12-30', startClock: null,
    });
  });
  test('an announced closure with hours', () => {
    expect(first('מחאה בקפלן מחר: חסימות כבישים החל מ-18:30 עד 22:00')).toMatchObject({
      mode: 'planned', place: 'רחוב קפלן', city: 'תל אביב', day: '2026-12-31', startClock: '18:30', endClock: '22:00',
    });
  });
  test('Saturday night resolves to the coming Saturday', () => {
    expect(first('נהגים שימו לב: חסימות כבישים בתל אביב במוצאי שבת בשל ההפגנה')?.day).toBe('2027-01-02');
  });
  test('a reopened road', () => {
    expect(first('הפגנת חרדים בבני ברק: כביש 4 נפתח לתנועה')).toMatchObject({ mode: 'opened', place: 'כביש 4' });
  });
  test('a street named after Sderot is not the city', () => {
    expect(first('מפגינים חוסמים את שדרות בן גוריון בתל אביב')?.city).toBe('תל אביב');
    expect(findCity('מפגינים חוסמים את שדרות בן גוריון')).toBeNull();
    expect(findCity('הפגנה בשדרות: כביש נחסם')).toBe('שדרות');
  });
  test.each([
    ['ביום שישי מפגינים יחסמו את כביש 4', '2027-01-01'],
    ['מחרתיים מפגינים יחסמו את כביש 4', '2027-01-01'],
    ['ב-3.1 מפגינים יחסמו את כביש 4', '2027-01-03'],
  ])('reads the day from: %s', (title, day) => {
    expect(first(title)?.day).toBe(day);
  });
  test('an unclear day gives no report instead of a guess', () => {
    expect(first('בשבוע הבא מפגינים יחסמו את כביש 4')).toBeUndefined();
  });
  test('no place means no report', () => {
    expect(first('הפגנות ברחבי הארץ: כבישים נחסמו')).toBeUndefined();
  });
  test('finds cities behind prefixes and short forms', () => {
    expect(findCity('חמישה מפגינים נעצרו בת"א')).toBe('תל אביב');
    expect(findCity('חסימות בירושלים ובמרכז')).toBe('ירושלים');
    expect(findCity('עומסים ברחבי הארץ')).toBeNull();
  });
});

describe('announced demonstrations that do not mention closures', () => {
  test.each([
    ['הערב: הפגנת ענק נוספת בבגין תל אביב', 'דרך מנחם בגין', 'תל אביב', '2026-12-30'],
    ['הפגנות חרדים היום בבני ברק ובתל השומר', 'בני ברק', 'בני ברק', '2026-12-30'],
    ['הפגנה מחר בכיכר הבימה', 'כיכר הבימה', 'תל אביב', '2026-12-31'],
    ['עצרת מחאה במוצאי שבת בקפלן', 'רחוב קפלן', 'תל אביב', '2027-01-02'],
    ['עצרת מחאה בכיכר הבימה תתקיים ב-2 בינואר', 'כיכר הבימה', 'תל אביב', '2027-01-02'],
    ['שבת שלום! הפגנה היום בצומת כרכור', 'צומת כרכור', null, '2026-12-30'],
    ['חסימות כבישים הערב בתל אביב בשל הפגנה', 'תל אביב', 'תל אביב', '2026-12-30'],
  ])('%s', (title, place, city, day) => {
    expect(isCandidate(item(title))).toBe(true);
    expect(first(title)).toMatchObject({ mode: 'planned', place, city, day });
  });
  test.each([
    'מפגינים נפצעו בהפגנה בתל אביב, היום ייערך דיון',
    'אחרי ההפגנה בקפלן: הערב דיון בכנסת',
    'ההפגנה הערב בתל אביב בוטלה',
    'בגלל הפגנת הימין: מופע הענק הערב בתל אביב נדחה',
    'כתב אישום היום נגד מפגין מההפגנה בחיפה',
    'מארגני המחאה: זו כמות המפגינים שהגיעה הערב לקפלן',
    'המארגנים ביטלו את ההפגנה הערב בקפלן',
    'ביטול ההפגנה הערב בכיכר הבימה',
    'ההפגנה הערב בקפלן לא תתקיים',
    'הפגנה גדולה בקפלן תתקיים בחודש הבא',
    'הפגנה גדולה בקפלן תתקיים בקרוב',
    'עצרת זיכרון הערב בירושלים',
    'הפגנת הימין בתל אביב: כך זה נראה',
    'הפגנה מחר מול שגרירות ארה"ב בלונדון',
  ])('ignored: %s', (title) => {
    expect(isCandidate(item(title))).toBe(false);
  });
  test('expected closures of a cancelled demonstration are not published', () => {
    expect(first('ההפגנה מחר בקפלן בוטלה, לא צפויות חסימות')).toBeUndefined();
  });
  test('a road blocked this evening is still a live report', () => {
    expect(first('הערב: מפגינים חוסמים את כביש 4')?.mode).toBe('blocking');
  });
});

describe('feeds', () => {
  const feed: Feed = { id: 'g', name: 'Google', url: 'https://x', isAggregator: true };
  const rss = (body: string) => `<rss><channel><title>t</title>${body}</channel></rss>`;
  const entry = (title: string, source: string, date = 'Wed, 30 Dec 2026 10:00:00 GMT', link = 'https://n/1', site = 'https://www.ynet.co.il') =>
    `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><source url="${site}">${source}</source></item>`;

  test('credits the real outlet and drops outlets that are not approved', () => {
    const hayom = entry('כביש נחסם - היום', 'היום', undefined, undefined, 'https://www.israelhayom.co.il');
    const imposter = entry('כביש נחסם - וואלה', 'וואלה', undefined, undefined, 'https://walla.example.com');
    expect(parseFeed(rss(hayom + imposter), feed, NOW)).toMatchObject([{ title: 'כביש נחסם', outlet: 'ישראל היום' }]);
    expect(outletByUrl('https://www.c14.co.il')).toBe('ערוץ 14');
    expect(outletByUrl('https://notynet.co.il')).toBeNull();
  });
  test('a huge broken description does not freeze the scan', () => {
    const xml = rss(`<item><title>כביש</title><link>https://n/1</link><pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate>
      <description><![CDATA[${'<'.repeat(400_000)}]]></description></item>`);
    const started = performance.now();
    parseFeed(xml, { id: 'a', name: 'a', url: 'https://x' }, NOW);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
  test('drops old items and unsafe links', () => {
    const old = entry('ישן', 'ynet', 'Mon, 21 Dec 2026 10:00:00 GMT');
    const unsafe = entry('רע', 'ynet', undefined, 'javascript:alert(1)');
    expect(parseFeed(rss(old + unsafe), feed, NOW)).toEqual([]);
  });
  test('strips markup and accepts an empty feed, but not a web page', () => {
    const xml = rss(entry('<![CDATA[<b>כביש</b> &quot;4&quot;]]>', 'ynet'));
    expect(parseFeed(xml, feed, NOW)[0]?.title).toBe('כביש "4"');
    expect(parseFeed(rss(''), feed, NOW)).toEqual([]);
    expect(() => parseFeed('<html><body>x</body></html>', feed, NOW)).toThrow('Not an RSS feed');
  });
});

describe('Gemini reading', () => {
  const answer = (rows: unknown) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(rows) }] } }] });
  const good = {
    item: 1, mode: 'planned', place: 'צומת כרכור', city: null, day: '2026-12-31', startClock: '19:30', endClock: null,
  };
  test('keeps valid rows next to their item and drops invalid ones', async () => {
    const reports = await extractWithGemini([item('א'), item('הפגנה מחר בצומת כרכור')], 'key', async (url, init) => {
      expect(url).not.toContain('key=');
      expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('key');
      return answer([good, { ...good, startClock: 'בערב' }, { ...good, item: 9 }]);
    });
    expect(reports).toHaveLength(2);
    expect(reports[0]).toEqual([]);
    expect(reports[1]).toHaveLength(1);
  });
  test('drops places and reopenings that the item never mentions', async () => {
    const rows = [
      { ...good, item: 0, mode: 'blocking', place: 'נתיבי איילון', city: 'תל אביב' },
      { ...good, item: 0, mode: 'opened', place: 'כביש 4' },
      { ...good, item: 0, mode: 'blocking', place: 'כביש 4', city: 'אילת' },
    ];
    const [reports] = await extractWithGemini([item('כביש 4 נחסם בהפגנה')], 'k', async () => answer(rows));
    expect(reports).toMatchObject([{ mode: 'blocking', place: 'כביש 4', city: null }]);
  });
  test('throws on an unexpected answer so the caller can fall back', async () => {
    await expect(extractWithGemini([item('א')], 'k', async () => Response.json({}))).rejects.toThrow();
  });
});
