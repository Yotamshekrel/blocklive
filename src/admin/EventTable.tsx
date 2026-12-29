import { Fragment, useState } from 'react';
import type { BlockEvent } from '../../shared/event.ts';
import { applyEdits, setEdit, setHidden, type Overrides } from '../../shared/overrides.ts';
import { eventStatus, timeRangeLabel } from '../../shared/status.ts';
import { israelDayLabel } from '../../shared/time.ts';
import { placeTitle } from '../components/EventRow.tsx';
import { EditEvent } from './EditEvent.tsx';

interface EventTableProps {
  events: readonly BlockEvent[];
  overrides: Overrides;
  now: number;
  isBusy: boolean;
  onChange: (next: Overrides, message: string) => Promise<boolean>;
}

export function EventTable({ events, overrides, now, isBusy, onChange }: EventTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const edited = applyEdits(events, overrides);
  if (events.length === 0) return <p>אין אירועים בשבוע הקרוב.</p>;
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="טבלת אירועים">
      <table>
        <thead>
          <tr>
            <th scope="col">מתי</th>
            <th scope="col">איפה</th>
            <th scope="col">סטטוס</th>
            <th scope="col">מקור</th>
            <th scope="col">פעולות</th>
          </tr>
        </thead>
        <tbody>
          {edited.map((event, index) => {
            const isHidden = overrides.hidden.includes(event.id);
            const isEdited = event.id in overrides.edits;
            const name = placeTitle(event);
            return (
              <Fragment key={event.id}>
                <tr data-hidden={isHidden}>
                  <td>{israelDayLabel(event.day)}<br />{timeRangeLabel(event)}</td>
                  <td><strong>{name}</strong><br />{event.title}</td>
                  <td>{isHidden ? 'מוסתר' : eventStatus(event, now).label}{isEdited && <><br />נערך ידנית</>}</td>
                  <td>{event.sources.map((source) => source.outlet).join(', ')}</td>
                  <td className="row-actions">
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`עריכת ${name}`}
                      aria-expanded={editingId === event.id}
                      onClick={() => setEditingId(editingId === event.id ? null : event.id)}
                    >
                      עריכה
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      disabled={isBusy}
                      aria-label={`${isHidden ? 'הצגת' : 'הסתרת'} ${name}`}
                      onClick={() =>
                        void onChange(setHidden(overrides, event.id, !isHidden), `${isHidden ? 'Show' : 'Hide'} ${event.id}`)
                      }
                    >
                      {isHidden ? 'הצגה' : 'הסתרה'}
                    </button>
                  </td>
                </tr>
                {editingId === event.id && (
                  <tr>
                    <td colSpan={5}>
                      <EditEvent
                        original={events[index]!}
                        current={event}
                        isBusy={isBusy}
                        onCancel={() => setEditingId(null)}
                        onSave={(edit) =>
                          void onChange(setEdit(overrides, event.id, edit), `Edit ${event.id}`).then(
                            (isSaved) => isSaved && setEditingId(null),
                          )
                        }
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
