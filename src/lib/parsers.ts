import { gunzipSync, strFromU8, unzipSync } from 'fflate';

export type IngestSource = 'ios_shortcut' | 'strava_archive' | 'gpx' | 'tcx';

export interface NormalizedSplitInput {
  split_index: number;
  distance: number;
  elapsed_time: number;
  moving_time: number;
  average_speed: number;
  elevation_difference?: number;
  average_heartrate?: number;
  max_heartrate?: number;
}

export interface NormalizedRunInput {
  source: IngestSource;
  source_activity_id: number;
  name: string;
  start_date: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  average_speed?: number;
  max_speed?: number;
  total_elevation_gain?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  sport_type: string;
  description?: string;
  map_summary_polyline?: string;
  splits: NormalizedSplitInput[];
}

interface TrackPoint {
  lat?: number;
  lon?: number;
  ele?: number;
  timeMs?: number;
  distM?: number;
  hr?: number;
}

const RUNNING_KEYWORDS = [
  'run',
  'running',
  'treadmill',
  'trailrun',
  'virtualrun',
  'jog',
];

export function isRunningActivityType(rawType: string | null | undefined): boolean {
  if (!rawType) return false;
  const normalized = rawType.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.includes('ride') || normalized.includes('bike') || normalized.includes('cycl')) {
    return false;
  }
  if (normalized.includes('swim') || normalized.includes('walk') || normalized.includes('hik')) {
    return false;
  }
  return RUNNING_KEYWORDS.some((kw) => normalized.includes(kw));
}

function normalizeSportType(rawType: string | null | undefined): string {
  const lower = (rawType ?? '').trim().toLowerCase();
  if (lower.includes('trail')) return 'TrailRun';
  if (lower.includes('virtual') || lower.includes('treadmill') || lower.includes('indoor')) {
    return 'VirtualRun';
  }
  return 'Run';
}

function defaultRunName(startIso: string): string {
  const d = new Date(startIso);
  const hour = Number.isNaN(d.getTime()) ? 8 : d.getUTCHours();
  if (hour < 12) return 'Morning Run';
  if (hour < 17) return 'Afternoon Run';
  return 'Evening Run';
}

export function parseDurationFlexible(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Plain numeric seconds
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.round(Number(trimmed));
  }

  // HH:MM:SS or MM:SS
  if (/^\d+:\d{1,2}(:\d{1,2})?$/.test(trimmed)) {
    const parts = trimmed.split(':').map(Number);
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  }

  // Natural language like "1 hr 12 min 30 sec" or "45 min"
  let total = 0;
  let matched = false;
  const hrMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  const minMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\b/i);
  const secMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/i);
  if (hrMatch) {
    total += Number(hrMatch[1]) * 3600;
    matched = true;
  }
  if (minMatch) {
    total += Number(minMatch[1]) * 60;
    matched = true;
  }
  if (secMatch) {
    total += Number(secMatch[1]);
    matched = true;
  }
  return matched ? Math.round(total) : null;
}

export function parseDistanceFlexible(
  raw: unknown,
  unitHint?: string,
  assumeMeters = false,
): number | null {
  let num: number | null = null;
  let unit = (unitHint ?? '').trim().toLowerCase();

  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    num = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/,/g, '');
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?$/);
    if (!match) return null;
    num = Number(match[1]);
    if (match[2]) unit = match[2].toLowerCase();
  }

  if (num === null || !Number.isFinite(num) || num < 0) return null;

  if (unit === 'mi' || unit === 'mile' || unit === 'miles') {
    return Number((num * 1609.344).toFixed(1));
  }
  if (unit === 'km' || unit === 'kilometer' || unit === 'kilometers') {
    return Number((num * 1000).toFixed(1));
  }
  if (unit === 'm' || unit === 'meter' || unit === 'meters') {
    return Number(num.toFixed(1));
  }

  if (assumeMeters) {
    return Number(num.toFixed(1));
  }

  // Heuristic when unit omitted: values < 100 are typically kilometers for runs
  return Number((num < 100 ? num * 1000 : num).toFixed(1));
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function encodeSignedNumber(num: number): string {
  let sgnNum = num < 0 ? ~(num << 1) : num << 1;
  let encoded = '';
  while (sgnNum >= 0x20) {
    encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
    sgnNum >>= 5;
  }
  encoded += String.fromCharCode(sgnNum + 63);
  return encoded;
}

export function encodePolyline(
  points: Array<[number, number]>,
  maxPoints = 200,
): string | undefined {
  if (points.length < 2) return undefined;

  let sampled = points;
  if (points.length > maxPoints) {
    const step = (points.length - 1) / (maxPoints - 1);
    sampled = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(points[Math.round(i * step)]);
    }
  }

  let lastLat = 0;
  let lastLng = 0;
  let result = '';

  for (const [lat, lng] of sampled) {
    const latE5 = Math.round(lat * 1e5);
    const lngE5 = Math.round(lng * 1e5);
    result += encodeSignedNumber(latE5 - lastLat);
    result += encodeSignedNumber(lngE5 - lastLng);
    lastLat = latE5;
    lastLng = lngE5;
  }

  return result;
}

function buildMetricsFromTrackpoints(points: TrackPoint[]): {
  startDate: string;
  distance: number;
  movingTime: number;
  elapsedTime: number;
  averageSpeed?: number;
  maxSpeed?: number;
  totalElevationGain?: number;
  averageHeartrate?: number;
  maxHeartrate?: number;
  polyline?: string;
  splits: NormalizedSplitInput[];
} | null {
  if (points.length < 2) return null;

  const firstTime = points.find((p) => typeof p.timeMs === 'number')?.timeMs;
  const lastTime = [...points].reverse().find((p) => typeof p.timeMs === 'number')?.timeMs;
  const startDate = firstTime ? new Date(firstTime).toISOString() : new Date().toISOString();

  let cumulativeDist = 0;
  let movingTime = 0;
  let totalElevGain = 0;
  let lastSmoothedEle: number | undefined;
  let maxSpeed = 0;
  let hrSum = 0;
  let hrCount = 0;
  let maxHr = 0;

  const coords: Array<[number, number]> = [];
  const splits: NormalizedSplitInput[] = [];

  let splitStartDist = 0;
  let splitStartTimeMs = firstTime ?? 0;
  let splitMovingSec = 0;
  let splitStartEle: number | undefined = points[0].ele;
  let splitHrSum = 0;
  let splitHrCount = 0;
  let splitMaxHr = 0;
  let splitIndex = 1;

  const flushSplit = (endTimeMs: number, endEle: number | undefined) => {
    const d = cumulativeDist - splitStartDist;
    const elapsed = Math.max(1, Math.round((endTimeMs - splitStartTimeMs) / 1000));
    const moving = Math.max(1, Math.round(splitMovingSec > 0 ? splitMovingSec : elapsed));
    if (d < 50) return;

    splits.push({
      split_index: splitIndex++,
      distance: Number(d.toFixed(1)),
      elapsed_time: elapsed,
      moving_time: moving,
      average_speed: Number((d / moving).toFixed(3)),
      elevation_difference:
        endEle !== undefined && splitStartEle !== undefined
          ? Number((endEle - splitStartEle).toFixed(1))
          : undefined,
      average_heartrate: splitHrCount > 0 ? Math.round(splitHrSum / splitHrCount) : undefined,
      max_heartrate: splitMaxHr > 0 ? Math.round(splitMaxHr) : undefined,
    });

    splitStartDist = cumulativeDist;
    splitStartTimeMs = endTimeMs;
    splitMovingSec = 0;
    splitStartEle = endEle;
    splitHrSum = 0;
    splitHrCount = 0;
    splitMaxHr = 0;
  };

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.lat !== undefined && p.lon !== undefined) {
      coords.push([p.lat, p.lon]);
    }
    if (p.hr !== undefined && p.hr > 0) {
      hrSum += p.hr;
      hrCount += 1;
      if (p.hr > maxHr) maxHr = p.hr;
      splitHrSum += p.hr;
      splitHrCount += 1;
      if (p.hr > splitMaxHr) splitMaxHr = p.hr;
    }

    if (p.ele !== undefined) {
      if (lastSmoothedEle === undefined) {
        lastSmoothedEle = p.ele;
      } else {
        const diff = p.ele - lastSmoothedEle;
        if (diff >= 2) {
          totalElevGain += diff;
          lastSmoothedEle = p.ele;
        } else if (diff <= -2) {
          lastSmoothedEle = p.ele;
        }
      }
    }

    if (i === 0) continue;
    const prev = points[i - 1];

    let stepDist = 0;
    if (p.distM !== undefined && prev.distM !== undefined && p.distM >= prev.distM) {
      stepDist = p.distM - prev.distM;
    } else if (
      p.lat !== undefined &&
      p.lon !== undefined &&
      prev.lat !== undefined &&
      prev.lon !== undefined
    ) {
      stepDist = haversineMeters(prev.lat, prev.lon, p.lat, p.lon);
    }

    cumulativeDist += stepDist;

    let stepSec = 0;
    if (p.timeMs !== undefined && prev.timeMs !== undefined && p.timeMs >= prev.timeMs) {
      stepSec = (p.timeMs - prev.timeMs) / 1000;
    }

    if (stepSec > 0) {
      const speed = stepDist / stepSec;
      const isPause = stepSec > 15 && speed < 0.4;
      if (!isPause) {
        movingTime += stepSec;
        splitMovingSec += stepSec;
      }
      if (speed > maxSpeed && speed < 12) {
        maxSpeed = speed;
      }
    }

    if (cumulativeDist - splitStartDist >= 1000 && p.timeMs !== undefined) {
      flushSplit(p.timeMs, p.ele);
    }
  }

  const endTimeMs = lastTime ?? splitStartTimeMs;
  flushSplit(endTimeMs, points[points.length - 1].ele);

  const elapsedTime =
    firstTime !== undefined && lastTime !== undefined && lastTime >= firstTime
      ? Math.round((lastTime - firstTime) / 1000)
      : Math.round(movingTime);
  const roundedMoving = Math.max(elapsedTime > 0 ? 1 : 0, Math.round(movingTime || elapsedTime));

  if (cumulativeDist <= 0 && elapsedTime <= 0) return null;

  return {
    startDate,
    distance: Number(cumulativeDist.toFixed(1)),
    movingTime: roundedMoving,
    elapsedTime: Math.max(roundedMoving, elapsedTime),
    averageSpeed: roundedMoving > 0 ? Number((cumulativeDist / roundedMoving).toFixed(3)) : undefined,
    maxSpeed: maxSpeed > 0 ? Number(maxSpeed.toFixed(3)) : undefined,
    totalElevationGain: totalElevGain > 0 ? Number(totalElevGain.toFixed(1)) : 0,
    averageHeartrate: hrCount > 0 ? Math.round(hrSum / hrCount) : undefined,
    maxHeartrate: maxHr > 0 ? Math.round(maxHr) : undefined,
    polyline: encodePolyline(coords),
    splits,
  };
}

export function parseAppleShortcutPayload(body: unknown): NormalizedRunInput[] {
  let items: unknown[] = [];
  if (Array.isArray(body)) {
    items = body;
  } else if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>;
    if (Array.isArray(obj.workouts)) {
      items = obj.workouts;
    } else if (obj.workout && typeof obj.workout === 'object') {
      items = [obj.workout];
    } else {
      items = [obj];
    }
  }

  const results: NormalizedRunInput[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    const rawType = String(
      item.type ?? item.workout_type ?? item.sport_type ?? item.activityType ?? 'Running',
    );
    if (!isRunningActivityType(rawType)) continue;

    const rawStart = item.start ?? item.start_date ?? item.startDate;
    const startParsed = rawStart ? new Date(String(rawStart)) : null;
    if (!startParsed || Number.isNaN(startParsed.getTime())) continue;
    const startIso = startParsed.toISOString();

    const rawEnd = item.end ?? item.end_date ?? item.endDate;
    const endParsed = rawEnd ? new Date(String(rawEnd)) : null;

    let durationSec = parseDurationFlexible(
      item.duration_seconds ?? item.moving_time ?? item.duration,
    );
    if (
      (durationSec === null || durationSec === 0) &&
      endParsed &&
      !Number.isNaN(endParsed.getTime()) &&
      endParsed.getTime() > startParsed.getTime()
    ) {
      durationSec = Math.round((endParsed.getTime() - startParsed.getTime()) / 1000);
    }

    const assumeMeters = item.distance_meters !== undefined && item.distance_meters !== null;
    const distanceM = parseDistanceFlexible(
      item.distance_meters ?? item.distance,
      typeof (item.distance_unit ?? item.unit) === 'string'
        ? String(item.distance_unit ?? item.unit)
        : undefined,
      assumeMeters,
    );

    if (distanceM === null || distanceM <= 0 || durationSec === null || durationSec <= 0) {
      continue;
    }

    const elapsedSec =
      parseDurationFlexible(item.elapsed_time) ??
      (endParsed && !Number.isNaN(endParsed.getTime()) && endParsed.getTime() > startParsed.getTime()
        ? Math.round((endParsed.getTime() - startParsed.getTime()) / 1000)
        : durationSec);

    const elevRaw = item.elevation_gain_meters ?? item.total_elevation_gain ?? item.elevation;
    const elevation =
      typeof elevRaw === 'number' && Number.isFinite(elevRaw)
        ? elevRaw
        : typeof elevRaw === 'string' && Number.isFinite(Number(elevRaw))
          ? Number(elevRaw)
          : undefined;

    const avgHrRaw = item.average_heartrate ?? item.avg_hr;
    const maxHrRaw = item.max_heartrate ?? item.max_hr;
    const avgHr = Number.isFinite(Number(avgHrRaw)) && Number(avgHrRaw) > 0 ? Math.round(Number(avgHrRaw)) : undefined;
    const maxHr = Number.isFinite(Number(maxHrRaw)) && Number(maxHrRaw) > 0 ? Math.round(Number(maxHrRaw)) : undefined;

    const rawName = item.name ?? item.title;
    const name =
      typeof rawName === 'string' && rawName.trim() ? rawName.trim() : defaultRunName(startIso);

    results.push({
      source: 'ios_shortcut',
      source_activity_id: Math.floor(startParsed.getTime() / 1000),
      name,
      start_date: startIso,
      distance: distanceM,
      moving_time: durationSec,
      elapsed_time: Math.max(durationSec, elapsedSec),
      average_speed: Number((distanceM / durationSec).toFixed(3)),
      total_elevation_gain: elevation,
      average_heartrate: avgHr,
      max_heartrate: maxHr,
      sport_type: normalizeSportType(rawType),
      description: typeof item.description === 'string' ? item.description : undefined,
      splits: [],
    });
  }

  return results;
}

function extractTagText(xml: string, tagName: string): string | undefined {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const match = xml.match(re);
  if (!match) return undefined;
  return match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

export function parseGpxXml(xml: string, fallbackName?: string): NormalizedRunInput | null {
  const name = extractTagText(xml, 'name') || fallbackName || 'Imported GPX Run';
  const rawType = extractTagText(xml, 'type');
  if (rawType && !isRunningActivityType(rawType)) {
    return null;
  }

  const points: TrackPoint[] = [];
  const trkptRegex = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi;
  let match: RegExpExecArray | null;

  while ((match = trkptRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const body = match[2] ?? '';
    const latMatch = attrs.match(/lat="([^"]+)"/i) ?? attrs.match(/lat='([^']+)'/i);
    const lonMatch = attrs.match(/lon="([^"]+)"/i) ?? attrs.match(/lon='([^']+)'/i);
    const lat = latMatch ? Number(latMatch[1]) : undefined;
    const lon = lonMatch ? Number(lonMatch[1]) : undefined;

    const eleText = extractTagText(body, 'ele');
    const timeText = extractTagText(body, 'time');
    const hrMatch = body.match(/<(?:gpxtpx:|ns3:)?hr[^>]*>(\d+(?:\.\d+)?)<\/(?:gpxtpx:|ns3:)?hr>/i);

    points.push({
      lat: lat !== undefined && Number.isFinite(lat) ? lat : undefined,
      lon: lon !== undefined && Number.isFinite(lon) ? lon : undefined,
      ele: eleText !== undefined && Number.isFinite(Number(eleText)) ? Number(eleText) : undefined,
      timeMs: timeText ? new Date(timeText).getTime() : undefined,
      hr: hrMatch ? Number(hrMatch[1]) : undefined,
    });
  }

  const metrics = buildMetricsFromTrackpoints(points);
  if (!metrics) return null;

  const startMs = new Date(metrics.startDate).getTime();
  return {
    source: 'gpx',
    source_activity_id: Math.floor(startMs / 1000),
    name,
    start_date: metrics.startDate,
    distance: metrics.distance,
    moving_time: metrics.movingTime,
    elapsed_time: metrics.elapsedTime,
    average_speed: metrics.averageSpeed,
    max_speed: metrics.maxSpeed,
    total_elevation_gain: metrics.totalElevationGain,
    average_heartrate: metrics.averageHeartrate,
    max_heartrate: metrics.maxHeartrate,
    sport_type: normalizeSportType(rawType || 'Run'),
    map_summary_polyline: metrics.polyline,
    splits: metrics.splits,
  };
}

export function parseTcxXml(xml: string, fallbackName?: string): NormalizedRunInput | null {
  const sportMatch = xml.match(/<Activity\b[^>]*Sport="([^"]+)"/i);
  const rawSport = sportMatch?.[1] ?? 'Running';
  if (rawSport && rawSport.toLowerCase() !== 'other' && !isRunningActivityType(rawSport)) {
    return null;
  }

  const points: TrackPoint[] = [];
  const tpRegex = /<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/gi;
  let match: RegExpExecArray | null;

  while ((match = tpRegex.exec(xml)) !== null) {
    const body = match[1];
    const timeText = extractTagText(body, 'Time');
    const latText = extractTagText(body, 'LatitudeDegrees');
    const lonText = extractTagText(body, 'LongitudeDegrees');
    const eleText = extractTagText(body, 'AltitudeMeters');
    const distText = extractTagText(body, 'DistanceMeters');
    const hrBlock = extractTagText(body, 'HeartRateBpm');
    const hrText = hrBlock ? extractTagText(hrBlock, 'Value') : undefined;

    points.push({
      lat: latText !== undefined && Number.isFinite(Number(latText)) ? Number(latText) : undefined,
      lon: lonText !== undefined && Number.isFinite(Number(lonText)) ? Number(lonText) : undefined,
      ele: eleText !== undefined && Number.isFinite(Number(eleText)) ? Number(eleText) : undefined,
      distM: distText !== undefined && Number.isFinite(Number(distText)) ? Number(distText) : undefined,
      timeMs: timeText ? new Date(timeText).getTime() : undefined,
      hr: hrText !== undefined && Number.isFinite(Number(hrText)) ? Number(hrText) : undefined,
    });
  }

  const metrics = buildMetricsFromTrackpoints(points);
  if (!metrics) return null;

  const startMs = new Date(metrics.startDate).getTime();
  return {
    source: 'tcx',
    source_activity_id: Math.floor(startMs / 1000),
    name: fallbackName || defaultRunName(metrics.startDate),
    start_date: metrics.startDate,
    distance: metrics.distance,
    moving_time: metrics.movingTime,
    elapsed_time: metrics.elapsedTime,
    average_speed: metrics.averageSpeed,
    max_speed: metrics.maxSpeed,
    total_elevation_gain: metrics.totalElevationGain,
    average_heartrate: metrics.averageHeartrate,
    max_heartrate: metrics.maxHeartrate,
    sport_type: normalizeSportType(rawSport),
    map_summary_polyline: metrics.polyline,
    splits: metrics.splits,
  };
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export interface StravaCsvRun extends NormalizedRunInput {
  filename?: string;
}

export function parseStravaCsv(csvText: string): StravaCsvRun[] {
  const rows = parseCsvRows(csvText.replace(/^\uFEFF/, ''));
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim());
  const findCol = (name: string) =>
    header.findIndex((h) => h.toLowerCase() === name.toLowerCase());

  const idIdx = findCol('Activity ID');
  const dateIdx = findCol('Activity Date');
  const nameIdx = findCol('Activity Name');
  const typeIdx = findCol('Activity Type');
  const descIdx = findCol('Activity Description');
  const elapsedIdx = findCol('Elapsed Time');
  const movingIdx = findCol('Moving Time');
  const distIdx = findCol('Distance');
  const distMetersIdx = findCol('Distance.1');
  const elevIdx = findCol('Elevation Gain');
  const avgSpeedIdx = findCol('Average Speed');
  const maxSpeedIdx = findCol('Max Speed');
  const avgHrIdx = findCol('Average Heart Rate');
  const maxHrIdx = findCol('Max Heart Rate');
  const filenameIdx = findCol('Filename');

  const results: StravaCsvRun[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 3) continue;

    const rawType = typeIdx >= 0 ? r[typeIdx] : '';
    if (!isRunningActivityType(rawType)) continue;

    const rawDate = dateIdx >= 0 ? r[dateIdx] : '';
    const parsedDate = new Date(rawDate);
    if (!rawDate || Number.isNaN(parsedDate.getTime())) continue;
    const startIso = parsedDate.toISOString();

    const idVal = idIdx >= 0 ? Number(r[idIdx]) : NaN;
    const sourceActivityId =
      Number.isInteger(idVal) && idVal > 0 ? idVal : Math.floor(parsedDate.getTime() / 1000);

    let distanceM: number | null = null;
    if (distMetersIdx >= 0 && r[distMetersIdx]?.trim()) {
      distanceM = parseDistanceFlexible(r[distMetersIdx], 'm', true);
    }
    if (distanceM === null && distIdx >= 0 && r[distIdx]?.trim()) {
      const rawDist = r[distIdx].trim().replace(/,/g, '');
      const num = Number(rawDist);
      if (Number.isFinite(num) && num >= 0) {
        // Strava CSV Distance column is usually km (with decimals or < 100)
        distanceM = rawDist.includes('.') || num < 100 ? num * 1000 : num;
      }
    }
    if (distanceM === null || distanceM <= 0) continue;

    const elapsedSec = parseDurationFlexible(elapsedIdx >= 0 ? r[elapsedIdx] : null) ?? 0;
    const movingSec =
      parseDurationFlexible(movingIdx >= 0 ? r[movingIdx] : null) ?? elapsedSec;
    if (movingSec <= 0 && elapsedSec <= 0) continue;

    const safeMoving = Math.max(1, movingSec || elapsedSec);
    const safeElapsed = Math.max(safeMoving, elapsedSec);

    const elevVal = elevIdx >= 0 ? Number(r[elevIdx]) : NaN;
    const avgSpeedVal = avgSpeedIdx >= 0 ? Number(r[avgSpeedIdx]) : NaN;
    const maxSpeedVal = maxSpeedIdx >= 0 ? Number(r[maxSpeedIdx]) : NaN;
    const avgHrVal = avgHrIdx >= 0 ? Number(avgHrIdx) : NaN;
    const maxHrVal = maxHrIdx >= 0 ? Number(r[maxHrIdx]) : NaN;

    results.push({
      source: 'strava_archive',
      source_activity_id: sourceActivityId,
      name: (nameIdx >= 0 ? r[nameIdx]?.trim() : '') || defaultRunName(startIso),
      start_date: startIso,
      distance: Number(distanceM.toFixed(1)),
      moving_time: safeMoving,
      elapsed_time: safeElapsed,
      average_speed:
        Number.isFinite(avgSpeedVal) && avgSpeedVal > 0
          ? Number(avgSpeedVal.toFixed(3))
          : Number((distanceM / safeMoving).toFixed(3)),
      max_speed: Number.isFinite(maxSpeedVal) && maxSpeedVal > 0 ? maxSpeedVal : undefined,
      total_elevation_gain: Number.isFinite(elevVal) ? elevVal : undefined,
      average_heartrate:
        Number.isFinite(avgHrVal) && avgHrVal > 0 ? Math.round(avgHrVal) : undefined,
      max_heartrate:
        Number.isFinite(maxHrVal) && maxHrVal > 0 ? Math.round(maxHrVal) : undefined,
      sport_type: normalizeSportType(rawType),
      description: descIdx >= 0 && r[descIdx]?.trim() ? r[descIdx].trim() : undefined,
      filename: filenameIdx >= 0 && r[filenameIdx]?.trim() ? r[filenameIdx].trim() : undefined,
      splits: [],
    });
  }

  return results;
}

function decodeMaybeGzip(data: Uint8Array, path: string): string {
  const bytes = path.toLowerCase().endsWith('.gz') ? gunzipSync(data) : data;
  return strFromU8(bytes);
}

export function parseStravaArchiveZip(bytes: Uint8Array): NormalizedRunInput[] {
  const entries = unzipSync(bytes);
  const entryNames = Object.keys(entries);

  const csvKey = entryNames.find((k) => /(^|\/)activities\.csv$/i.test(k));
  const lookup = new Map<string, Uint8Array>();
  for (const name of entryNames) {
    lookup.set(name.toLowerCase(), entries[name]);
    const base = name.split('/').pop()?.toLowerCase();
    if (base) lookup.set(base, entries[name]);
  }

  if (csvKey) {
    const csvText = strFromU8(entries[csvKey]);
    const csvRuns = parseStravaCsv(csvText);

    return csvRuns.map((run) => {
      if (!run.filename) return run;
      const lowerName = run.filename.toLowerCase();
      const baseName = run.filename.split('/').pop()?.toLowerCase() ?? lowerName;
      const fileData = lookup.get(lowerName) ?? lookup.get(baseName);
      if (!fileData) return run;

      try {
        const lowerClean = lowerName.replace(/\.gz$/, '');
        if (lowerClean.endsWith('.gpx') || lowerClean.endsWith('.tcx')) {
          const xml = decodeMaybeGzip(fileData, lowerName);
          const parsed = lowerClean.endsWith('.gpx')
            ? parseGpxXml(xml, run.name)
            : parseTcxXml(xml, run.name);
          if (parsed) {
            return {
              ...run,
              splits: parsed.splits,
              map_summary_polyline: parsed.map_summary_polyline ?? run.map_summary_polyline,
              average_heartrate: run.average_heartrate ?? parsed.average_heartrate,
              max_heartrate: run.max_heartrate ?? parsed.max_heartrate,
              total_elevation_gain: run.total_elevation_gain ?? parsed.total_elevation_gain,
            };
          }
        }
      } catch {
        // Keep CSV row even if individual track file is corrupt or unsupported.
      }
      return run;
    });
  }

  // Fallback: archive containing standalone GPX/TCX files
  const runs: NormalizedRunInput[] = [];
  for (const name of entryNames) {
    const lower = name.toLowerCase();
    const clean = lower.replace(/\.gz$/, '');
    if (!clean.endsWith('.gpx') && !clean.endsWith('.tcx')) continue;
    try {
      const xml = decodeMaybeGzip(entries[name], lower);
      const base = name.split('/').pop()?.replace(/\.(gpx|tcx)(\.gz)?$/i, '');
      const parsed = clean.endsWith('.gpx') ? parseGpxXml(xml, base) : parseTcxXml(xml, base);
      if (parsed) runs.push(parsed);
    } catch {
      // Skip unreadable file.
    }
  }
  return runs;
}
