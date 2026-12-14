import { useEffect, useState } from 'react';
import { api, tokenStore } from './api';

// Shown under every piece of AI-written text.
export const AI_DISCLAIMER = 'Written by AI from your readings. Not medical advice.';

// One status request per signed-in session, shared by every component.
let cached = { token: null, promise: null };

/**
 * True when the server has AI turned on. False while loading, on any error,
 * and for doctors (the AI routes are patient-only), so AI controls only
 * appear when they will work.
 */
export function useAiEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    const token = tokenStore.get();
    if (cached.token !== token || !cached.promise) {
      cached = {
        token,
        promise: api
          .aiStatus()
          .then((res) => Boolean(res?.enabled))
          .catch(() => false),
      };
    }
    cached.promise.then((value) => live && setEnabled(value));
    return () => {
      live = false;
    };
  }, []);
  return enabled;
}
