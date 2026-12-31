import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activitySchema,
  bestEffortSchema,
  isRunningSportType,
  splitSchema,
} from '../src/processors/validation.js';
import { mapTrainingModelToRawActivity } from '../src/collectors/strava.js';

test('isRunningSportType accepts running types and rejects non-running', () => {
  assert.equal(isRunningSportType('Run'), true);
  assert.equal(isRunningSportType('TrailRun'), true);
  assert.equal(isRunningSportType('VirtualRun'), true);
  assert.equal(isRunningSportType('Ride'), false);
  assert.equal(isRunningSportType(undefined), false);
});

test('activitySchema validates running activity payload', () => {
  const valid = activitySchema.safeParse({
    source_activity_id: 12345,
    name: 'Evening Run',
    start_date: '2026-12-20T10:00:00.000Z',
    distance: 5200,
    moving_time: 1620,
    elapsed_time: 1650,
    average_speed: 3.21,
    total_elevation_gain: 42,
    sport_type: 'Run',
  });
  assert.equal(valid.success, true);

  const invalid = activitySchema.safeParse({
    source_activity_id: -1,
    name: '',
    start_date: 'not-a-date',
    distance: -5,
    moving_time: 10,
    elapsed_time: 10,
  });
  assert.equal(invalid.success, false);
});

test('splitSchema and bestEffortSchema validate valid payloads', () => {
  assert.equal(
    splitSchema.safeParse({
      split_index: 1,
      distance: 1000,
      elapsed_time: 295,
      moving_time: 295,
      average_speed: 3.39,
      elevation_difference: 4.5,
    }).success,
    true,
  );

  assert.equal(
    bestEffortSchema.safeParse({
      distance_key: '5k',
      distance: 5000,
      elapsed_time: 1380,
      achieved_at: '2026-12-20T10:00:00.000Z',
    }).success,
    true,
  );
});

test('mapTrainingModelToRawActivity maps Strava training JSON model', () => {
  const mapped = mapTrainingModelToRawActivity({
    id: 987654,
    name: 'Tempo Session',
    start_time: 1766224800,
    distance_raw: 8000,
    moving_time_raw: 2240,
    elapsed_time_raw: 2300,
    elevation_gain_raw: 65,
    sport_type: 'Run',
  });
  assert.ok(mapped);
  assert.equal(mapped.source_activity_id, 987654);
  assert.equal(mapped.distance, 8000);
  assert.equal(mapped.moving_time, 2240);

  const skippedRide = mapTrainingModelToRawActivity({
    id: 111,
    name: 'Bike Commute',
    start_time: 1766224800,
    distance_raw: 15000,
    moving_time_raw: 2400,
    sport_type: 'Ride',
  });
  assert.equal(skippedRide, null);
});
