import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeOverviewStats,
  computePersonalBests,
  computeYearOverYearCumulative,
  decodePolylineToSvgPath,
} from '../../src/lib/analytics.ts';
import type { ActivityRecord, ActivitySplitRecord } from '../../src/lib/types.ts';

const baseActivities: ActivityRecord[] = [
  {
    id: 'a1',
    owner_id: 'u1',
    source: 'strava',
    source_activity_id: 101,
    name: 'Morning 5K',
    start_date: '2026-01-10T06:00:00Z',
    distance: 5000,
    moving_time: 1500,
    elapsed_time: 1520,
    average_speed: 3.333,
    max_speed: 4.1,
    total_elevation_gain: 30,
    average_heartrate: 152,
    max_heartrate: 170,
    sport_type: 'Run',
    description: null,
  },
  {
    id: 'a2',
    owner_id: 'u1',
    source: 'strava',
    source_activity_id: 102,
    name: 'Faster 5K',
    start_date: '2026-03-15T06:00:00Z',
    distance: 5000,
    moving_time: 1380,
    elapsed_time: 1390,
    average_speed: 3.623,
    max_speed: 4.4,
    total_elevation_gain: 25,
    average_heartrate: 162,
    max_heartrate: 180,
    sport_type: 'Run',
    description: null,
  },
];

test('computeOverviewStats aggregates totals correctly', () => {
  const stats = computeOverviewStats(baseActivities);
  assert.equal(stats.totalDistanceM, 10000);
  assert.equal(stats.totalMovingTimeS, 2880);
  assert.equal(stats.activityCount, 2);
  assert.equal(stats.totalElevationM, 55);
  assert.equal(stats.longestRunM, 5000);
});

test('computePersonalBests tracks progression from activities and splits', () => {
  const splits: Record<string, ActivitySplitRecord[]> = {
    a1: [
      { id: 's1', activity_id: 'a1', split_index: 1, distance: 1000, elapsed_time: 300, moving_time: 300, average_speed: 3.33, elevation_difference: 5, average_heartrate: 145, max_heartrate: 155 },
      { id: 's2', activity_id: 'a1', split_index: 2, distance: 1000, elapsed_time: 290, moving_time: 290, average_speed: 3.44, elevation_difference: 0, average_heartrate: 152, max_heartrate: 160 },
      { id: 's3', activity_id: 'a1', split_index: 3, distance: 1000, elapsed_time: 305, moving_time: 305, average_speed: 3.27, elevation_difference: 2, average_heartrate: 154, max_heartrate: 162 },
      { id: 's4', activity_id: 'a1', split_index: 4, distance: 1000, elapsed_time: 310, moving_time: 310, average_speed: 3.22, elevation_difference: 3, average_heartrate: 155, max_heartrate: 165 },
      { id: 's5', activity_id: 'a1', split_index: 5, distance: 1000, elapsed_time: 315, moving_time: 315, average_speed: 3.17, elevation_difference: 4, average_heartrate: 158, max_heartrate: 170 },
    ],
  };

  const cards = computePersonalBests(baseActivities, splits, []);
  const oneK = cards.find((c) => c.distanceKey === '1k');
  const fiveK = cards.find((c) => c.distanceKey === '5k');

  assert.equal(oneK?.best?.elapsedTime, 290);
  assert.equal(oneK?.best?.source, 'splits');

  assert.equal(fiveK?.progression.length, 2);
  assert.equal(fiveK?.best?.elapsedTime, 1390);
  assert.equal(fiveK?.best?.improvementSeconds, 130);
});

test('computeYearOverYearCumulative accumulates monthly totals', () => {
  const yoy = computeYearOverYearCumulative(baseActivities, 'metric');
  assert.deepEqual(yoy.years, [2026]);
  assert.equal(yoy.series[0]['2026'], 5);
  assert.equal(yoy.series[1]['2026'], 5);
  assert.equal(yoy.series[2]['2026'], 10);
});

test('decodePolylineToSvgPath decodes valid polyline and rejects invalid input', () => {
  const svg = decodePolylineToSvgPath('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.ok(svg && svg.startsWith('M') && svg.includes('L'));
  assert.equal(decodePolylineToSvgPath(''), null);
});
