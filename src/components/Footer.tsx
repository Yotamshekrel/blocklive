import { Link } from '../router.tsx';

export function Footer() {
  return (
    <footer className="site-footer">
      <p>המידע נאסף ממקורות פתוחים באינטרנט ועלול להיות חלקי. הוראות המשטרה והתמרורים קובעים.</p>
      <nav aria-label="מידע על האתר">
        <Link to="/about">מקורות והסרת אחריות</Link>
        <Link to="/accessibility">הצהרת נגישות</Link>
      </nav>
    </footer>
  );
}
