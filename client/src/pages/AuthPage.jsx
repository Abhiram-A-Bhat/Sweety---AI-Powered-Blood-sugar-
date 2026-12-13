import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/** Login and sign-up share one page; `mode` picks which. */
export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'patient' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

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
    if (Object.keys(found).length) return setErrors(found);
    setBusy(true);
    try {
      const body = isRegister ? form : { email: form.email, password: form.password };
      const user = await signIn(mode, body);
      navigate(user.role === 'doctor' ? '/doctor' : '/', { replace: true });
    } catch (err) {
      setErrors(err.details || { [err.field || 'form']: err.message });
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (f) => errors[f] && <p className="field-error" role="alert">{errors[f]}</p>;

  return (
    <div className="auth">
      <div className="auth-intro">
        <p className="brand big">
          <svg viewBox="0 0 32 32" width="40" height="40" aria-hidden="true">
            <path d="M16 3c5 7 9 11.5 9 16a9 9 0 0 1-18 0c0-4.5 4-9 9-16z" fill="currentColor" />
          </svg>
          Sweety
        </p>
        <h1>Four readings a day, one clear picture.</h1>
        <p>Log your fasting and after-meal blood glucose, then see daily and monthly highs, lows and averages.</p>
      </div>

      <form className="auth-card" onSubmit={submit} noValidate>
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
            <label>
              <input type="radio" name="role" value="patient" checked={form.role === 'patient'} onChange={set('role')} /> Patient
            </label>
            <label>
              <input type="radio" name="role" value="doctor" checked={form.role === 'doctor'} onChange={set('role')} /> Doctor
            </label>
          </fieldset>
        )}
        <button className="btn btn-primary wide" disabled={busy}>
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
