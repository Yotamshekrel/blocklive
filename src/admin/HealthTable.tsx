import type { SourceHealth } from '../../shared/event.ts';
import { updatedLabel } from '../components/Header.tsx';

export function HealthTable({ health }: { health: readonly SourceHealth[] }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="תקינות מקורות">
      <table>
        <thead>
          <tr>
            <th scope="col">מקור</th>
            <th scope="col">מצב</th>
            <th scope="col">פריטים</th>
            <th scope="col">סריקה מוצלחת אחרונה</th>
          </tr>
        </thead>
        <tbody>
          {health.map((entry) => (
            <tr key={entry.id}>
              <td>{entry.name}</td>
              <td data-ok={entry.ok}>{entry.ok ? 'תקין' : 'נכשל'}</td>
              <td>{entry.items}</td>
              <td>{entry.lastOkAt ? updatedLabel(entry.lastOkAt).replace('עודכן ', '') : 'אף פעם'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
