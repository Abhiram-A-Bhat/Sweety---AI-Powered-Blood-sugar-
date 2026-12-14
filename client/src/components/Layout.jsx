import { Suspense } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useSlidingThumb } from '../lib/motion';
import { useAiEnabled } from '../lib/ai';
import { DropIcon, Loading } from './ui';

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const aiOn = useAiEnabled();
  const links =
    user.role === 'doctor'
      ? [{ to: '/doctor', label: 'My patients' }]
      : [
          { to: '/', label: 'Today', end: true },
          { to: '/readings', label: 'All readings' },
          { to: '/reports', label: 'Reports' },
          { to: '/care-team', label: 'Care team' },
          // Last, so the other links don't move when it appears after the AI check.
          ...(aiOn ? [{ to: '/assistant', label: 'Ask Sweety' }] : []),
        ];
  const isActive = (l) => (l.end ? location.pathname === l.to : location.pathname.startsWith(l.to));
  const activeTo = links.find(isActive)?.to ?? '';
  const [navRef, thumb] = useSlidingThumb(activeTo);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar glass">
        <NavLink to={user.role === 'doctor' ? '/doctor' : '/'} className="brand">
          <DropIcon size={28} className="beat" />
          Sweety
        </NavLink>
        <nav aria-label="Main" ref={navRef}>
          <span className="nav-thumb" style={thumb} aria-hidden="true" />
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="nav-link" data-active={isActive(l)}>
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
        {/* Keyed on the path so each page settles in when it opens. */}
        <div key={location.pathname} className="route-enter">
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
