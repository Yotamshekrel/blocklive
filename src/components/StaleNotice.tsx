import { updatedLabel } from './Header.tsx';

export function StaleNotice({ since }: { since: string | null }) {
  if (!since) return null;
  return (
    <p className="stale" role="status">
      <strong>המידע לא מעודכן.</strong> רשימת המשטרה נקראה לאחרונה: {updatedLabel(since).replace('עודכן ', '')}.
      ייתכנו חסימות שלא מופיעות כאן.
    </p>
  );
}
