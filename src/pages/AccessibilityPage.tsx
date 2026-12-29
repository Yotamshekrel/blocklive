import { CONTACT_URL } from '../config.ts';
import { Link } from '../router.tsx';
import { useTitle } from '../useTitle.ts';

export function AccessibilityPage() {
  useTitle('הצהרת נגישות');
  return (
    <article className="prose">
      <Link to="/" className="back">→ חזרה לרשימה</Link>
      <h1>הצהרת נגישות</h1>
      <p>האתר נבנה במטרה לעמוד בתקן הישראלי ת"י 5568 ברמה AA.</p>

      <h2>מה עשינו</h2>
      <ul>
        <li>אפשר להפעיל את כל האתר במקלדת.</li>
        <li>הסטטוס כתוב במילים, ולא רק בצבע.</li>
        <li>כל המידע שבמפה מופיע גם ברשימה.</li>
        <li>יש מצב בהיר ומצב כהה, והטקסט גדל עם הגדלת הדפדפן.</li>
        <li>תנועה במפה מתבטלת כשהמכשיר מוגדר להפחתת תנועה.</li>
      </ul>

      <h2>מה עוד לא מושלם</h2>
      <ul>
        <li>רקע המפה מגיע משירות חיצוני, ושמות הרחובות שבו לא נקראים בקורא מסך.</li>
        <li>האתר עוד לא נבדק על ידי יועץ נגישות מוסמך.</li>
      </ul>

      {CONTACT_URL && (
        <>
          <h2>נתקלתם בבעיה?</h2>
          <p><a href={CONTACT_URL} target="_blank" rel="noopener noreferrer">כתבו לנו בעמוד הפרויקט ב-GitHub</a></p>
        </>
      )}
      <p className="quiet">עודכן בדצמבר 2026.</p>
    </article>
  );
}
