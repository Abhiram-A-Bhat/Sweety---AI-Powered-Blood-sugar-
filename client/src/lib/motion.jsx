import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Motion helpers. Every animation in Sweety goes through these so that one
 * check decides whether to move: people who ask their system for reduced
 * motion get the final state straight away. Test runners (jsdom) have no
 * matchMedia, so they get the final state too.
 */
export function motionAllowed() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * Counts a number up (or down) to `value`, the way a glucose meter settles
 * on a result. Starts from `from` (0 by default) whenever `value` or `runKey`
 * changes.
 */
export function useCountUp(value, { from = 0, duration = 700, runKey, enabled = true } = {}) {
  const [shown, setShown] = useState(() => (enabled && motionAllowed() && value != null ? from : value));
  useEffect(() => {
    if (value == null || !enabled || !motionAllowed() || from === value) {
      setShown(value);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(from + (value - from) * easeOutCubic(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    setShown(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, runKey, enabled]);
  return shown;
}

/** A number that counts up to `value`. Text only, so screen readers and tests read the final value once settled. */
export function CountUp({ value, decimals = 0, from = 0, duration, runKey, className }) {
  const shown = useCountUp(value, { from, duration, runKey });
  if (value == null) return null;
  const text = decimals ? Number(shown).toFixed(decimals) : String(Math.round(shown));
  return <span className={className}>{text}</span>;
}

/**
 * Keeps a sliding "thumb" under the active item of a row of buttons or links
 * (the main menu, report tabs). Returns a ref for the container and the style
 * for the thumb.
 */
export function useSlidingThumb(activeKey) {
  const ref = useRef(null);
  const [style, setStyle] = useState({ opacity: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const place = () => {
      const active = el.querySelector('[data-active="true"]');
      if (!active) return setStyle((s) => ({ ...s, opacity: 0 }));
      setStyle({
        opacity: 1,
        width: `${active.offsetWidth}px`,
        height: `${active.offsetHeight}px`,
        transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)`,
      });
    };
    place();
    window.addEventListener('resize', place);
    // Fonts load after first paint and change widths; place again once they are ready.
    document.fonts?.ready?.then(place).catch(() => {});
    return () => window.removeEventListener('resize', place);
  }, [activeKey]);
  return [ref, style];
}

/**
 * Press ripple for tactile controls: a soft ring spreads from the point
 * that was pressed, like a fingertip on a meter's rubber key.
 */
const RIPPLE_TARGETS = '.btn:not(.btn-link), .tab, .slot-option, .strip-cell button, .nav-link';
export function installRipple(root = document) {
  const onDown = (e) => {
    if (!motionAllowed()) return;
    const target = e.target.closest?.(RIPPLE_TARGETS);
    if (!target || target.disabled) return;
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.6;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    target.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove());
  };
  root.addEventListener('pointerdown', onDown);
  return () => root.removeEventListener('pointerdown', onDown);
}
