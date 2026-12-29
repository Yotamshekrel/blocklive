import { Link } from '../router.tsx';
import { useTitle } from '../useTitle.ts';

export function NotFoundPage() {
  useTitle('העמוד לא נמצא');
  return (
    <div className="message">
      <h1>הדרך הזו חסומה</h1>
      <p>העמוד שחיפשתם לא קיים.</p>
      <Link to="/">לרשימת החסימות</Link>
    </div>
  );
}
