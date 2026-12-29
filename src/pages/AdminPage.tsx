import { useCallback, useEffect, useState } from 'react';
import type { Overrides } from '../../shared/overrides.ts';
import { EventTable } from '../admin/EventTable.tsx';
import { HealthTable } from '../admin/HealthTable.tsx';
import { LoginForm } from '../admin/LoginForm.tsx';
import { AdminError, readOverrides, saveOverrides, type OverridesFile } from '../admin/github.ts';
import { readToken, writeToken } from '../admin/session.ts';
import type { DataState } from '../data.ts';
import { useTitle } from '../useTitle.ts';

const errorText = (error: unknown): string => {
  if (error instanceof AdminError) return error.message;
  console.error('Admin action failed', error);
  return 'משהו השתבש. נסו שוב.';
};

export function AdminPage({ data, now }: { data: DataState; now: number }) {
  useTitle('ניהול אירועים');
  const [token, setToken] = useState<string | null>(null);
  const [file, setFile] = useState<OverridesFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const login = useCallback(async (candidate: string) => {
    setIsBusy(true);
    setError(null);
    try {
      setFile(await readOverrides(candidate));
      setToken(candidate);
      writeToken(candidate);
    } catch (failure) {
      writeToken(null);
      setError(errorText(failure));
    } finally {
      setIsBusy(false);
    }
  }, []);

  useEffect(() => {
    const saved = readToken();
    if (saved) void login(saved);
  }, [login]);

  const logout = () => {
    writeToken(null);
    setToken(null);
    setFile(null);
    setNotice(null);
  };

  const change = async (next: Overrides, message: string): Promise<boolean> => {
    if (!token || !file) return false;
    setIsBusy(true);
    setError(null);
    setNotice(null);
    try {
      setFile(await saveOverrides(token, { ...file, overrides: next }, message));
      setNotice('נשמר. השינוי יופיע באתר תוך כמה דקות.');
      return true;
    } catch (failure) {
      setError(errorText(failure));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="admin">
      <h1>ניהול אירועים</h1>
      {!file && <LoginForm error={error} isBusy={isBusy} onLogin={(value) => void login(value)} />}
      {file && (
        <>
          <button type="button" className="text-button" onClick={logout}>יציאה</button>
          <p role="status">{isBusy ? 'שומר…' : notice}</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          {data.phase === 'ready' ? (
            <>
              <EventTable events={data.file.events} overrides={file.overrides} now={now} isBusy={isBusy} onChange={change} />
              <h2>תקינות מקורות</h2>
              <HealthTable health={data.file.health} />
            </>
          ) : (
            <p>{data.phase === 'loading' ? 'טוען אירועים…' : 'האירועים לא נטענו. רעננו את העמוד.'}</p>
          )}
        </>
      )}
    </div>
  );
}
