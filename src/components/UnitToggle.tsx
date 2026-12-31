import React from 'react';
import { setGlobalUnitSystem, useUnitSystem } from '../lib/unitStore';
import type { UnitSystem } from '../lib/types';

interface Props {
  initialUnit: UnitSystem;
}

export default function UnitToggle({ initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);

  return (
    <div
      className="inline-flex items-center rounded-lg border border-gray-800 bg-gray-900/90 p-0.5 text-xs font-semibold"
      role="group"
      aria-label="Unit system"
    >
      <button
        type="button"
        onClick={() => setGlobalUnitSystem('metric')}
        className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
          unit === 'metric'
            ? 'bg-[#fc4c02] text-white shadow-sm'
            : 'text-gray-400 hover:text-gray-200'
        }`}
        aria-pressed={unit === 'metric'}
      >
        KM
      </button>
      <button
        type="button"
        onClick={() => setGlobalUnitSystem('imperial')}
        className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
          unit === 'imperial'
            ? 'bg-[#fc4c02] text-white shadow-sm'
            : 'text-gray-400 hover:text-gray-200'
        }`}
        aria-pressed={unit === 'imperial'}
      >
        MI
      </button>
    </div>
  );
}
