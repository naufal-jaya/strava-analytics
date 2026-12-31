import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
  defaultRunName,
  parseAppleShortcutPayload,
  parseGpxXml,
  parseStravaArchiveZip,
  parseStravaCsv,
  parseTcxXml,
} from '../../src/lib/parsers.ts';

const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <trk>
    <name>Park Loop</name>
    <type>running</type>
    <trkseg>
      <trkpt lat="-6.2000" lon="106.8000"><ele>10</ele><time>2026-12-30T06:00:00Z</time><extensions><gpxtpx:hr>140</gpxtpx:hr></extensions></trkpt>
      <trkpt lat="-6.2045" lon="106.8000"><ele>15</ele><time>2026-12-30T06:02:30Z</time><extensions><gpxtpx:hr>150</gpxtpx:hr></extensions></trkpt>
      <trkpt lat="-6.2090" lon="106.8000"><ele>20</ele><time>2026-12-30T06:05:00Z</time><extensions><gpxtpx:hr>155</gpxtpx:hr></extensions></trkpt>
      <trkpt lat="-6.2135" lon="106.8000"><ele>18</ele><time>2026-12-30T06:07:30Z</time><extensions><gpxtpx:hr>160</gpxtpx:hr></extensions></trkpt>
      <trkpt lat="-6.2180" lon="106.8000"><ele>22</ele><time>2026-12-30T06:10:00Z</time><extensions><gpxtpx:hr>165</gpxtpx:hr></extensions></trkpt>
    </trkseg>
  </trk>
</gpx>`;

const SAMPLE_TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase>
  <Activities>
    <Activity Sport="Running">
      <Lap>
        <Track>
          <Trackpoint><Time>2026-12-29T06:00:00Z</Time><DistanceMeters>0</DistanceMeters><AltitudeMeters>10</AltitudeMeters><HeartRateBpm><Value>145</Value></HeartRateBpm></Trackpoint>
          <Trackpoint><Time>2026-12-29T06:05:00Z</Time><DistanceMeters>1000</DistanceMeters><AltitudeMeters>14</AltitudeMeters><HeartRateBpm><Value>155</Value></HeartRateBpm></Trackpoint>
          <Trackpoint><Time>2026-12-29T06:10:00Z</Time><DistanceMeters>2000</DistanceMeters><AltitudeMeters>12</AltitudeMeters><HeartRateBpm><Value>160</Value></HeartRateBpm></Trackpoint>
        </Track>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

test('defaultRunName uses local timezone offset and Asia/Jakarta default', () => {
  // 22:53 UTC = 05:53 WIB (Asia/Jakarta) -> Morning Run
  assert.equal(defaultRunName('2026-12-26T22:53:58Z'), 'Morning Run');
  // Explicit +07:00 offset at 17:23 -> Evening Run
  assert.equal(
    defaultRunName('2026-12-31T10:23:26.000Z', '2026-12-31T17:23:26+07:00'),
    'Evening Run',
  );
  // 07:00 UTC = 14:00 WIB -> Afternoon Run
  assert.equal(defaultRunName('2026-12-31T07:00:00Z'), 'Afternoon Run');
});

test('parseAppleShortcutPayload handles batch, imperial units, and filters non-runs and tiny taps', () => {
  const runs = parseAppleShortcutPayload({
    workouts: [
      {
        type: 'Outdoor Run',
        start: '2026-12-31T06:00:00Z',
        end: '2026-12-31T06:25:00Z',
        distance: 3.1,
        unit: 'mi',
        duration: '25:00',
        average_heartrate: 158,
      },
      {
        type: 'Outdoor Run',
        start: '2026-12-31T10:23:26Z',
        distance_meters: 2.9,
        duration_seconds: 12,
      },
      {
        type: 'Cycling',
        start: '2026-12-31T08:00:00Z',
        distance: 20,
        unit: 'km',
        duration_seconds: 3600,
      },
    ],
  });

  assert.equal(runs.length, 1);
  assert.equal(runs[0].source, 'ios_shortcut');
  assert.ok(Math.abs(runs[0].distance - 4988.966) < 1);
  assert.equal(runs[0].moving_time, 1500);
  assert.equal(runs[0].average_heartrate, 158);
});

test('parseAppleShortcutPayload supports Health Auto Export route array with splits, elevation, and polyline', () => {
  const runs = parseAppleShortcutPayload({
    data: {
      workouts: [
        {
          name: 'Outdoor Run',
          start: '2026-12-30T23:00:00Z',
          duration: { qty: 600, units: 'sec' },
          distance: { qty: 2.0, units: 'km' },
          elevationUp: { qty: 18, units: 'm' },
          route: [
            { lat: -6.2, lon: 106.8, altitude: 10, timestamp: '2026-12-30T23:00:00Z', hr: 145 },
            { lat: -6.209, lon: 106.8, altitude: 18, timestamp: '2026-12-30T23:05:00Z', hr: 155 },
            { lat: -6.218, lon: 106.8, altitude: 28, timestamp: '2026-12-30T23:10:00Z', hr: 162 },
          ],
        },
      ],
    },
  });

  assert.equal(runs.length, 1);
  assert.equal(runs[0].name, 'Morning Run');
  assert.equal(runs[0].total_elevation_gain, 18);
  assert.ok(runs[0].map_summary_polyline && runs[0].map_summary_polyline.length > 4);
  assert.ok(runs[0].splits.length >= 2);
});

test('parseGpxXml extracts distance, elevation gain, HR, polyline, and 1km splits', () => {
  const run = parseGpxXml(SAMPLE_GPX);
  assert.ok(run);
  assert.equal(run.name, 'Park Loop');
  assert.ok(run.distance > 1900 && run.distance < 2100);
  assert.equal(run.moving_time, 600);
  assert.ok(run.total_elevation_gain && run.total_elevation_gain >= 10);
  assert.ok(run.average_heartrate && run.average_heartrate >= 150);
  assert.ok(run.map_summary_polyline && run.map_summary_polyline.length > 4);
  assert.ok(run.splits.length >= 2);
});

test('parseTcxXml extracts splits and heart rate from Running activity', () => {
  const run = parseTcxXml(SAMPLE_TCX, 'TCX Morning Run');
  assert.ok(run);
  assert.equal(run.distance, 2000);
  assert.equal(run.moving_time, 600);
  assert.equal(run.splits.length, 2);
  assert.equal(run.max_heartrate, 160);
});

test('parseStravaCsv parses quoted rows and skips rides', () => {
  const csv = [
    'Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Moving Time,Distance,Elevation Gain,Filename',
    '12345,"Dec 30, 2026, 6:00:00 AM","Morning, Easy Run",Run,"Felt great",1520,1500,5.0,32,activities/12345.gpx',
    '67890,"Dec 29, 2026, 7:00:00 AM",Bike Ride,Ride,"",2400,2300,15.0,100,',
  ].join('\n');

  const runs = parseStravaCsv(csv);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].source_activity_id, 12345);
  assert.equal(runs[0].name, 'Morning, Easy Run');
  assert.equal(runs[0].distance, 5000);
  assert.equal(runs[0].filename, 'activities/12345.gpx');
});

test('parseStravaArchiveZip merges activities.csv metadata with GPX splits and polyline', async () => {
  const csv = [
    'Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Moving Time,Distance,Elevation Gain,Filename',
    '12345,"Dec 30, 2026, 6:00:00 AM",Archive Run,Run,600,600,2.0,14,activities/12345.gpx',
  ].join('\n');

  const zipped = zipSync({
    'activities.csv': strToU8(csv),
    'activities/12345.gpx': strToU8(SAMPLE_GPX),
  });

  const runs = await parseStravaArchiveZip(zipped);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].name, 'Archive Run');
  assert.equal(runs[0].source_activity_id, 12345);
  assert.ok(runs[0].splits.length >= 2);
  assert.ok(runs[0].map_summary_polyline);
});
