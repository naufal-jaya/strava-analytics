import { useEffect, useState } from 'react';
import type { UnitSystem } from './types';

const UNIT_EVENT = 'strava:unit-change';

function readUnitCookie(): UnitSystem | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)unit_system=(metric|imperial)/);
  return match ? (match[1] as UnitSystem) : null;
}

export function setGlobalUnitSystem(next: UnitSystem): void {
  if (typeof window === 'undefined') return;
  document.cookie = `unit_system=${next}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent<UnitSystem>(UNIT_EVENT, { detail: next }));
  void fetch('/api/preferences/units', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ unit: next }),
  }).catch(() => {
    // Cookie already updated client-side; ignore transient network errors.
  });
}

export function useUnitSystem(initialUnit: UnitSystem = 'metric'): UnitSystem {
  const [unit, setUnit] = useState<UnitSystem>(initialUnit);

  useEffect(() => {
    const cookieUnit = readUnitCookie();
    if (cookieUnit && cookieUnit !== unit) {
      setUnit(cookieUnit);
    }

    const handler = (event: Event) => {
      const detail = (event as CustomEvent<UnitSystem>).detail;
      if (detail === 'metric' || detail === 'imperial') {
        setUnit(detail);
      }
    };

    window.addEventListener(UNIT_EVENT, handler);
    return () => window.removeEventListener(UNIT_EVENT, handler);
  }, []);

  return unit;
}
