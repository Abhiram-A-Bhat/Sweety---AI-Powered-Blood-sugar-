import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const links =
    user.role === 'doctor'
      ? [{ to: '/doctor', label: 'My patients' }]
      : [
          { to: '/', label: 'Today', end: true },
          { to: '/readings', label: 'All readings' },
          { to: '/reports', label: 'Reports' },
          { to: '/care-team', label: 'Care team' },
        ];
  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <NavLink to={user.role === 'doctor' ? '/doctor' : '/'} className="brand">
          <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
            <path d="M16 3c5 7 9 11.5 9 16a9 9 0 0 1-18 0c0-4.5 4-9 9-16z" fill="currentColor" />
          </svg>
          Sweety
        </NavLink>
        <nav aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <span className="account-name">
            {user.name}
            {user.role === 'doctor' && <span className="role-tag">Doctor</span>}
          </span>
          <button className="btn btn-quiet" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main id="main" className="page">
        <Outlet />
      </main>
    </div>
  );
}
