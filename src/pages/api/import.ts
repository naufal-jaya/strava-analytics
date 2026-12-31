import type { APIRoute } from 'astro';
import { gunzipSync, strFromU8 } from 'fflate';
import { upsertNormalizedRuns } from '../../lib/ingest';
import {
  parseFitBuffer,
  parseGpxXml,
  parseStravaArchiveZip,
  parseStravaCsv,
  parseTcxXml,
  type NormalizedRunInput,
} from '../../lib/parsers';

export const POST: APIRoute = async ({ request }) => {
  try {
    const formData = await request.formData();
    const runs: NormalizedRunInput[] = [];

    for (const value of formData.values()) {
      if (!(value instanceof File)) continue;
      const lower = value.name.toLowerCase();
      const clean = lower.replace(/\.gz$/, '');
      const rawBytes = new Uint8Array(await value.arrayBuffer());
      const bytes = lower.endsWith('.gz') ? gunzipSync(rawBytes) : rawBytes;

      if (lower.endsWith('.zip')) {
        runs.push(...(await parseStravaArchiveZip(bytes)));
      } else if (clean.endsWith('.fit')) {
        const parsed = await parseFitBuffer(bytes, value.name.replace(/\.fit(\.gz)?$/i, ''));
        if (parsed) runs.push(parsed);
      } else {
        const text = strFromU8(bytes);

        if (clean.endsWith('.csv')) {
          runs.push(...parseStravaCsv(text));
        } else if (clean.endsWith('.gpx')) {
          const parsed = parseGpxXml(text, value.name.replace(/\.gpx(\.gz)?$/i, ''));
          if (parsed) runs.push(parsed);
        } else if (clean.endsWith('.tcx')) {
          const parsed = parseTcxXml(text, value.name.replace(/\.tcx(\.gz)?$/i, ''));
          if (parsed) runs.push(parsed);
        }
      }
    }

    if (runs.length === 0) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'No valid running activities found in uploaded file(s).',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const summary = await upsertNormalizedRuns(runs);
    return new Response(
      JSON.stringify({ ok: true, received: runs.length, ...summary }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Import failed',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
};
