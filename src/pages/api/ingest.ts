import type { APIRoute } from 'astro';
import { gunzipSync, strFromU8 } from 'fflate';
import { verifyIngestToken } from '../../lib/auth';
import { upsertNormalizedRuns } from '../../lib/ingest';
import {
  parseAppleShortcutPayload,
  parseFitBuffer,
  parseGpxXml,
  parseStravaArchiveZip,
  parseStravaCsv,
  parseTcxXml,
  type NormalizedRunInput,
} from '../../lib/parsers';

async function parseUploadedFile(file: File): Promise<NormalizedRunInput[]> {
  const name = file.name.toLowerCase();
  const cleanName = name.replace(/\.gz$/, '');
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const bytes = name.endsWith('.gz') ? gunzipSync(rawBytes) : rawBytes;

  if (name.endsWith('.zip')) {
    return await parseStravaArchiveZip(bytes);
  }
  if (cleanName.endsWith('.fit')) {
    const parsed = await parseFitBuffer(bytes, file.name.replace(/\.fit(\.gz)?$/i, ''));
    return parsed ? [parsed] : [];
  }

  const text = strFromU8(bytes);

  if (cleanName.endsWith('.csv')) {
    return parseStravaCsv(text);
  }
  if (cleanName.endsWith('.gpx')) {
    const parsed = parseGpxXml(text, file.name.replace(/\.(gpx)(\.gz)?$/i, ''));
    return parsed ? [parsed] : [];
  }
  if (cleanName.endsWith('.tcx')) {
    const parsed = parseTcxXml(text, file.name.replace(/\.(tcx)(\.gz)?$/i, ''));
    return parsed ? [parsed] : [];
  }
  if (cleanName.endsWith('.json')) {
    return parseAppleShortcutPayload(JSON.parse(text));
  }

  return [];
}

export const POST: APIRoute = async ({ request }) => {
  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('x-ingest-token');

  if (!verifyIngestToken(authHeader)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
    const runs: NormalizedRunInput[] = [];

    if (contentType.includes('application/json')) {
      const body = await request.json();
      runs.push(...parseAppleShortcutPayload(body));
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      for (const value of formData.values()) {
        if (value instanceof File) {
          runs.push(...(await parseUploadedFile(value)));
        } else if (typeof value === 'string' && value.trim().startsWith('{')) {
          runs.push(...parseAppleShortcutPayload(JSON.parse(value)));
        }
      }
    } else if (
      contentType.includes('xml') ||
      contentType.includes('gpx') ||
      contentType.includes('text/plain')
    ) {
      const xml = await request.text();
      if (xml.includes('<gpx')) {
        const parsed = parseGpxXml(xml);
        if (parsed) runs.push(parsed);
      } else if (xml.includes('<TrainingCenterDatabase')) {
        const parsed = parseTcxXml(xml);
        if (parsed) runs.push(parsed);
      }
    } else if (contentType.includes('application/octet-stream')) {
      const bytes = new Uint8Array(await request.arrayBuffer());
      const parsed = await parseFitBuffer(bytes);
      if (parsed) runs.push(parsed);
    } else {
      return new Response(
        JSON.stringify({
          error: 'Unsupported Content-Type. Use JSON, multipart/form-data, GPX/TCX XML, or binary FIT.',
        }),
        { status: 415, headers: { 'Content-Type': 'application/json' } },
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
        error: err instanceof Error ? err.message : 'Failed to ingest workout data',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
};
