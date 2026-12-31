import type { UnitSystem } from './types';

export const METERS_PER_KM = 1000;
export const METERS_PER_MILE = 1609.344;
export const FEET_PER_METER = 3.28084;

export interface UnitLabels {
  distance: string;
  distanceLong: string;
  pace: string;
  elevation: string;
}

export function getUnitLabels(unit: UnitSystem): UnitLabels {
  if (unit === 'imperial') {
    return {
      distance: 'mi',
      distanceLong: 'miles',
      pace: '/mi',
      elevation: 'ft',
    };
  }
  return {
    distance: 'km',
    distanceLong: 'kilometers',
    pace: '/km',
    elevation: 'm',
  };
}

export function distanceValue(meters: number | null | undefined, unit: UnitSystem): number {
  const safe = typeof meters === 'number' && Number.isFinite(meters) ? Math.max(0, meters) : 0;
  return unit === 'imperial' ? safe / METERS_PER_MILE : safe / METERS_PER_KM;
}

export function formatDistance(
  meters: number | null | undefined,
  unit: UnitSystem,
  decimals = 2,
  includeUnit = true,
): string {
  const value = distanceValue(meters, unit);
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return includeUnit ? `${formatted} ${getUnitLabels(unit).distance}` : formatted;
}

export function elevationValue(meters: number | null | undefined, unit: UnitSystem): number {
  const safe = typeof meters === 'number' && Number.isFinite(meters) ? meters : 0;
  return unit === 'imperial' ? safe * FEET_PER_METER : safe;
}

export function formatElevation(
  meters: number | null | undefined,
  unit: UnitSystem,
  includeUnit = true,
): string {
  const value = Math.round(elevationValue(meters, unit));
  const formatted = value.toLocaleString('en-US');
  return includeUnit ? `${formatted} ${getUnitLabels(unit).elevation}` : formatted;
}

export function paceSecondsPerUnit(
  distanceMeters: number | null | undefined,
  timeSeconds: number | null | undefined,
  unit: UnitSystem,
): number | null {
  if (
    typeof distanceMeters !== 'number' ||
    typeof timeSeconds !== 'number' ||
    !Number.isFinite(distanceMeters) ||
    !Number.isFinite(timeSeconds) ||
    distanceMeters <= 0 ||
    timeSeconds <= 0
  ) {
    return null;
  }
  const units = distanceValue(distanceMeters, unit);
  if (units <= 0) return null;
  return timeSeconds / units;
}

export function paceSecondsFromSpeed(
  speedMps: number | null | undefined,
  unit: UnitSystem,
): number | null {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps <= 0) {
    return null;
  }
  const metersPerUnit = unit === 'imperial' ? METERS_PER_MILE : METERS_PER_KM;
  return metersPerUnit / speedMps;
}

export function formatPaceSeconds(secPerUnit: number | null | undefined): string {
  if (typeof secPerUnit !== 'number' || !Number.isFinite(secPerUnit) || secPerUnit <= 0) {
    return '--:--';
  }
  const rounded = Math.round(secPerUnit);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatPace(
  distanceMeters: number | null | undefined,
  timeSeconds: number | null | undefined,
  unit: UnitSystem,
  includeUnit = true,
): string {
  const sec = paceSecondsPerUnit(distanceMeters, timeSeconds, unit);
  const text = formatPaceSeconds(sec);
  return includeUnit && text !== '--:--' ? `${text} ${getUnitLabels(unit).pace}` : text;
}

export function formatPaceFromSpeed(
  speedMps: number | null | undefined,
  unit: UnitSystem,
  includeUnit = true,
): string {
  const sec = paceSecondsFromSpeed(speedMps, unit);
  const text = formatPaceSeconds(sec);
  return includeUnit && text !== '--:--' ? `${text} ${getUnitLabels(unit).pace}` : text;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationCompact(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '0m';
  }
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
}
