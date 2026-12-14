import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSlidingThumb } from '../lib/motion';

/** The Sweety drop. */
export function DropIcon({ size = 26, className = '' }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={`drop-icon ${className}`}>
      <defs>
        <radialGradient id="drop-fill" cx="38%" cy="58%" r="70%">
          <stop offset="0" stopColor="#ef5a72" />
          <stop offset="0.55" stopColor="#c41e3a" />
          <stop offset="1" stopColor="#8c1028" />
        </radialGradient>
      </defs>
      <path d="M16 3c5 7 9 11.5 9 16a9 9 0 0 1-18 0c0-4.5 4-9 9-16z" fill="url(#drop-fill)" />
      <path d="M11.6 19.5a4.6 4.6 0 0 0 3.1 4.3" fill="none" stroke="rgba(255,255,255,.7)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** A heartbeat trace that runs while something is loading or saving. */
export function Pulse({ className = '' }) {
  return (
    <svg className={`pulse ${className}`} viewBox="0 0 60 20" width="42" height="14" aria-hidden="true">
      <path d="M0 10h14l3-6 4 12 4-14 4 16 3-8h28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="100" />
    </svg>
  );
}

/** "Loading…" with a heartbeat trace. */
export function Loading({ children = 'Loading…' }) {
  return (
    <p className="loading" role="status">
      <Pulse /> <span>{children}</span>
    </p>
  );
}

/** A check mark that draws itself, used next to "saved" messages. */
export function CheckMark() {
  return (
    <svg className="check-draw" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" pathLength="100" />
      <path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="100" />
    </svg>
  );
}

/**
 * Segmented tabs: a recessed track with a raised thumb that slides to the
 * chosen tab.
 */
export function Tabs({ items, value, onChange, label }) {
  const [ref, thumb] = useSlidingThumb(value);
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref}>
      <span className="tab-thumb" style={thumb} aria-hidden="true" />
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          data-active={value === item.value}
          className={`tab${value === item.value ? ' is-active' : ''}`}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Four arcs around a drop: one per slot, coloured by that reading's status.
 * Arcs fill in as readings are logged.
 */
export function DayProgress({ slots, readings }) {
  const bySlot = Object.fromEntries(readings.map((r) => [r.slot, r]));
  const r = 26;
  const c = 2 * Math.PI * r;
  const seg = c / 4;
  const gap = 6;
  return (
    <div className="day-progress" role="img" aria-label={`${readings.length} of 4 readings logged`}>
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        {slots.map((slot, i) => {
          const reading = bySlot[slot.key];
          return (
            <g key={slot.key} transform={`rotate(${-90 + i * 90 + (gap / c) * 180} 32 32)`}>
              <circle className="ring-track" cx="32" cy="32" r={r} strokeDasharray={`${seg - gap} ${c}`} />
              <circle
                className={`ring-fill${reading ? ` is-on status-${reading.status}` : ''}`}
                cx="32"
                cy="32"
                r={r}
                strokeDasharray={`${seg - gap} ${c}`}
                strokeDashoffset={reading ? 0 : seg - gap}
              />
            </g>
          );
        })}
      </svg>
      <span className="day-progress-count" aria-hidden="true">
        {readings.length}
        <small>/4</small>
      </span>
    </div>
  );
}

/** Slow drifting shapes behind the glass: blood cells and saline light. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <span className="cell cell-a" />
      <span className="cell cell-b" />
      <span className="cell cell-c" />
      <span className="glow glow-a" />
      <span className="glow glow-b" />
    </div>
  );
}

/* ---------- Confirm dialog ---------- */

const ConfirmContext = createContext(null);

/**
 * `const confirm = useConfirm(); if (await confirm({...})) …`
 * A glass dialog that replaces the browser's own confirm box.
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [closing, setClosing] = useState(false);
  const confirmBtn = useRef(null);
  const lastFocus = useRef(null);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        lastFocus.current = document.activeElement;
        setClosing(false);
        setRequest({ ...opts, resolve });
      }),
    [],
  );

  const close = useCallback(
    (answer) => {
      if (!request) return;
      setClosing(true);
      const finish = () => {
        request.resolve(answer);
        setRequest(null);
        setClosing(false);
        lastFocus.current?.focus?.();
      };
      if (typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(finish, 160);
      else finish();
    },
    [request],
  );

  useEffect(() => {
    if (!request) return undefined;
    confirmBtn.current?.focus();
    const onKey = (e) => e.key === 'Escape' && close(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, close]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <div className={`dialog-scrim${closing ? ' is-closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-body">
            <h2 id="dialog-title">{request.title}</h2>
            {request.body && <p id="dialog-body">{request.body}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn btn-quiet" onClick={() => close(false)}>
                {request.cancelLabel || 'Cancel'}
              </button>
              <button type="button" ref={confirmBtn} className={`btn ${request.danger ? 'btn-danger-solid' : 'btn-primary'}`} onClick={() => close(true)}>
                {request.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  // Outside the provider (e.g. a component test), fall back to the browser's box.
  return confirm || ((opts) => Promise.resolve(window.confirm(opts.body || opts.title)));
}
