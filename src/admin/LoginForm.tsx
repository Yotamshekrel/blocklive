import { useState, type FormEvent } from 'react';

interface LoginFormProps {
  error: string | null;
  isBusy: boolean;
  onLogin: (token: string) => void;
}

export function LoginForm({ error, isBusy, onLogin }: LoginFormProps) {
  const [token, setToken] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (token.trim()) onLogin(token.trim());
  };
  return (
    <form className="form" onSubmit={submit}>
      <p>הכניסה היא עם מפתח GitHub אישי שמורשה לכתוב רק למאגר הזה. המפתח נשמר בלשונית הזו בלבד ונמחק כשסוגרים אותה.</p>
      <label>
        <span>מפתח GitHub</span>
        <input
          type="password"
          dir="ltr"
          autoComplete="off"
          value={token}
          onChange={(change) => setToken(change.target.value)}
          aria-describedby={error ? 'login-error' : undefined}
        />
      </label>
      {error && <p id="login-error" className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button" disabled={isBusy || !token.trim()}>
        {isBusy ? 'בודק…' : 'כניסה'}
      </button>
    </form>
  );
}
