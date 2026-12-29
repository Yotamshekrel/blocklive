import { describe, expect, test } from 'vitest';
import { buildNewsEvents } from '../scanner/merge.ts';
import { parseJunctions } from '../scanner/organizers/junctions.ts';
import { organizerReports, weeklyJunctionReports } from '../scanner/organizers/read.ts';
import { parsePosts, type Post } from '../scanner/organizers/telegram.ts';
import { NOW } from './helpers.ts';

const message = (id: number, text: string, at: string): string =>
  `<div class="tgme_widget_message_wrap"><div data-post="kaplanforce/${id}">
   <div class="tgme_widget_message_text js-message_text" dir="auto">${text}</div>
   <a href="#"><time datetime="${at}" class="time">1</time></a></div></div>`;
const post = (text: string, publishedAt = '2026-12-29T18:00:00.000Z'): Post => ({
  lines: text.split('\n'), publishedAt, url: 'https://t.me/x/1',
});

describe('public Telegram page', () => {
  test('reads lines, link and time, and skips old posts', () => {
    const html =
      message(1, 'ישן', '2026-12-01T10:00:00+00:00') +
      message(2, '<b>*הפגנה*</b><br/>מחר | 19:30 &amp; עוד', '2026-12-29T18:00:00+00:00');
    expect(parsePosts(html, NOW)).toEqual([
      { lines: ['הפגנה', 'מחר | 19:30 & עוד'], publishedAt: '2026-12-29T18:00:00.000Z', url: 'https://t.me/kaplanforce/2' },
    ]);
  });
  test('a page without posts is a failure, not an empty answer', () => {
    expect(() => parsePosts('<html></html>', NOW)).toThrow();
  });
});

describe('organisers’ posts', () => {
  const read = (text: string) => organizerReports([post(text)], 'כוח קפלן');
  test.each([
    ['עצרת תמיכה\nשבת | 2/1/2027 | 19:30 | כיכר החטופים | תל אביב', '2027-01-02', '19:30', 'כיכר החטופים'],
    ['מחר נפגין! 20:00 בכיכר הבימה', '2026-12-30', '20:00', 'כיכר הבימה'],
  ])('%s', (text, day, startClock, place) => {
    expect(read(text)).toMatchObject([{ mode: 'planned', day, startClock, place, item: { organizer: true } }]);
  });
  test.each([
    'הפגנה גדולה הייתה בקפלן',
    'מחר 20:00 הרצאה בתל אביב',
    'הפגנה בקפלן\nהסעות מחר 17:00 מחיפה',
    'הפגנה\nמחר 20:00 בזום',
    'ההפגנה מחר 20:00 בכיכר הבימה בוטלה',
    'ההפגנה בוטלה!\nמחר 20:00 בקפלן',
    'ההפגנה מחר 20:00 בקפלן לא תתקיים',
    'אמש בהפגנה: אלפים ב-20:00 בקפלן, מוצ"ש מטורף',
  ])('ignored: %s', (text) => expect(read(text)).toEqual([]));
  const at = (hour: string) => `2026-12-29T${hour}:00:00.000Z`;
  const announcement = post('הפגנה מחר 20:00 בקפלן', at('10'));
  test.each(['ההפגנה מחר בקפלן בוטלה', 'ההפגנה בוטלה', 'ביטלנו את ההפגנה'])('a later cancellation removes it: %s', (text) => {
    expect(organizerReports([announcement, post(text, at('12'))], 'x')).toEqual([]);
  });
  test('other cancellations and earlier ones leave it in place', () => {
    const others = [post('ההפגנה בחיפה בוטלה', at('12')), post('נדרוש ביטול חוקים', at('12')), post('ההפגנה בוטלה', at('08'))];
    expect(organizerReports([...others, announcement], 'x')).toHaveLength(1);
  });
  test('the newest post decides the hour', () => {
    const events = buildNewsEvents(organizerReports([announcement, post('עדכון: הפגנה מחר 18:00 בקפלן', at('12'))], 'x'));
    expect(events.map((e) => e.start)).toEqual(['2026-12-30T16:00:00.000Z']);
  });
  test('the same details repeated in several posts give one event', () => {
    const posts = [post('הפגנה מחר 20:00 בקפלן'), { ...post('תזכורת, הפגנה מחר 20:00 בקפלן'), url: 'https://t.me/x/2' }];
    const events = buildNewsEvents(organizerReports(posts, 'כוח קפלן'));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ official: false, closure: 'possible', title: 'הפגנה שפרסמו המארגנים' });
    expect(events[0]!.sources).toMatchObject([{ outlet: 'כוח קפלן', organizer: true, official: false }]);
  });
});

describe('weekly junction list', () => {
  const link = (name: string) => `<a href="https://x.test/p/?custom_field_12=1&#038;custom_field_04=${name}#shg">a</a>`;
  const html = ['צומת%20גומא', 'צומת גומא', 'צומת ויצמן (כפר סבא)', 'צומת פולג- נתניה', 'צומת ביאליק ר״ג', 'צומת מג&#39;דל', 'דימונה', 'כיכר פריז', 'צומת איילון', 'הרצל', ''].map(link).join('');
  const junctions = parseJunctions(html);
  test('cleans names, finds the city and drops what is not a place', () => {
    expect(junctions).toEqual([
      { place: 'צומת גומא', city: null },
      { place: 'צומת ויצמן, כפר סבא', city: 'כפר סבא' },
      { place: 'צומת פולג, נתניה', city: 'נתניה' },
      { place: 'צומת ביאליק רמת גן', city: 'רמת גן' },
      { place: "צומת מג'דל", city: null },
      { place: 'דימונה', city: 'דימונה' },
      { place: 'כיכר פריז', city: 'ירושלים' },
      { place: 'צומת איילון', city: null },
    ]);
  });
  const weekly = 'הפגנות הצמתים\nגם ביום חמישי הזה! כמות הצמתים גדלה\nכל יום חמישי 19:30';
  test('uses the day and hour of the newest announcement', () => {
    const reports = weeklyJunctionReports([post(weekly)], junctions, 'אם תרצו', 'https://x.test/p/');
    expect(reports).toHaveLength(8);
    expect(reports[0]).toMatchObject({ day: '2026-12-31', startClock: '19:30', endClock: null, place: 'צומת גומא' });
  });
  test('without a recent announcement the list means nothing', () => {
    expect(weeklyJunctionReports([post('שבת שלום')], junctions, 'אם תרצו', 'https://x.test/p/')).toEqual([]);
  });
  const weeklyDays = (...posts: Post[]) => [
    ...new Set(weeklyJunctionReports(posts, junctions, 'x', 'https://x.test/p/').map((r) => r.day)),
  ];
  test.each([
    'ההפגנות בצמתים ביום חמישי בוטלו', 'ההפגנות בצמתים השבוע בוטלו', 'ההפגנה בצמתים ביום חמישי 19:30 לא תתקיים',
  ])('cancelled later: %s', (text) => expect(weeklyDays(post(weekly), post(text, '2026-12-30T08:00:00.000Z'))).toEqual([]));
  test('one cancelled junction removes only itself', () => {
    const reports = weeklyJunctionReports(
      [post(weekly), post('ההפגנה בצומת פולג בוטלה', '2026-12-30T08:00:00.000Z')], junctions, 'x', 'https://x.test/p/');
    expect(reports).toHaveLength(7);
  });
  test.each([
    'ביום שלישי 08:00 דיון בבית המשפט על החסימה בצומת רעננה',
    'תודה לכל מי שעמד בהפגנה בצמתים ביום חמישי ב-19:30',
  ])('not an announcement of the round: %s', (text) => expect(weeklyDays(post(text))).toEqual([]));
  test('a stated date wins over the weekday', () => {
    expect(weeklyDays(post('הפגנות בצמתים, ביום חמישי הזה 7.1 ב-19:30'))).toEqual(['2027-01-07']);
  });
  test('a cancelled week is not shown', () => {
    const posts = [post(weekly), post('ההפגנות בצמתים ביום חמישי 19:30 בוטלו', '2026-12-30T08:00:00.000Z')];
    expect(weeklyJunctionReports(posts, junctions, 'אם תרצו', 'https://x.test/p/')).toEqual([]);
  });
});
