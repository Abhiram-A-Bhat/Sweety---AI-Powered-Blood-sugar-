import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { DropIcon, Pulse } from '../components/ui';

/** Login and sign-up share one page; `mode` picks which. */
export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'patient' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  // Bumped when the form is refused, so the card can shake again.
  const [refused, setRefused] = useState(0);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined, form: undefined }));
  };

  function check() {
    const found = {};
    if (isRegister && !form.name.trim()) found.name = 'Please enter your name.';
    if (!form.email.trim()) found.email = 'Please enter your email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = 'Please enter a valid email address.';
    if (!form.password) found.password = 'Please enter your password.';
    else if (isRegister && form.password.length < 8) found.password = 'Password must be at least 8 characters.';
    return found;
  }

  async function submit(e) {
    e.preventDefault();
    const found = check();
    if (Object.keys(found).length) {
      setRefused((n) => n + 1);
      return setErrors(found);
    }
    setBusy(true);
    try {
      const body = isRegister ? form : { email: form.email, password: form.password };
      const user = await signIn(mode, body);
      navigate(user.role === 'doctor' ? '/doctor' : '/', { replace: true });
    } catch (err) {
      setErrors(err.details || { [err.field || 'form']: err.message });
      setRefused((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (f) => errors[f] && <p className="field-error" role="alert">{errors[f]}</p>;

  return (
    <div className="auth">
      <div className="auth-intro">
        <p className="brand big">
          <DropIcon size={44} className="beat" />
          Sweety
        </p>
        <h1>Four readings a day, one clear picture.</h1>
        {/* A glucose trace that draws itself across the page, settling inside the target band. */}
        <svg className="hero-trace" viewBox="0 0 520 120" aria-hidden="true">
          <rect className="hero-band" x="0" y="34" width="520" height="52" rx="10" />
          <path
            className="hero-line"
            pathLength="100"
            d="M0 70 C40 70 50 30 80 34 S120 92 150 84 S200 22 236 40 S280 74 310 66 S360 46 392 56 S450 64 480 60 L520 60"
          />
          <circle className="hero-dot" cx="520" cy="60" r="5" />
        </svg>
        <p>Log your fasting and after-meal blood glucose, then see daily and monthly highs, lows and averages.</p>
      </div>

      <form key={isRegister ? 'register' : 'login'} className={`auth-card glass${refused ? ` shake-${refused % 2}` : ''}`} onSubmit={submit} noValidate>
        <h2>{isRegister ? 'Create your account' : 'Log in'}</h2>
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        {isRegister && (
          <div className="field">
            <label htmlFor="name">Name</label>
            <input id="name" autoComplete="name" value={form.name} onChange={set('name')} aria-invalid={Boolean(errors.name)} />
            {fieldError('name')}
          </div>
        )}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" value={form.email} onChange={set('email')} aria-invalid={Boolean(errors.email)} />
          {fieldError('email')}
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={form.password}
            onChange={set('password')}
            aria-invalid={Boolean(errors.password)}
          />
          {isRegister && <p className="hint">At least 8 characters.</p>}
          {fieldError('password')}
        </div>
        {isRegister && (
          <fieldset className="field role-choice">
            <legend>I am a</legend>
            <div className="role-keys">
              {[
                { value: 'patient', label: 'Patient' },
                { value: 'doctor', label: 'Doctor' },
              ].map((r) => (
                <label key={r.value} className={`slot-option${form.role === r.value ? ' is-selected' : ''}`}>
                  <input type="radio" name="role" value={r.value} checked={form.role === r.value} onChange={set('role')} />
                  <span className="slot-led" aria-hidden="true" />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button className={`btn btn-primary wide${busy ? ' is-busy' : ''}`} disabled={busy}>
          {busy && <Pulse />}
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
        </button>
        <p className="switch">
          {isRegister ? (
            <>
              Already have an account? <Link to="/login">Log in</Link>
            </>
          ) : (
            <>
              New to Sweety? <Link to="/register">Create an account</Link>
            </>
          )}
        </p>
        {!isRegister && <p className="hint demo">Demo login after seeding: demo@sweety.app / Demo@1234</p>}
      </form>
    </div>
  );
}
