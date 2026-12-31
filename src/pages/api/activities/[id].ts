import type { APIRoute } from 'astro';
import { getOwnerId, supabase } from '../../../lib/supabase';

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing activity id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: unknown;
    description?: unknown;
    total_elevation_gain?: unknown;
    sport_type?: unknown;
  };

  const updatePayload: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim().length > 0) {
    updatePayload.name = body.name.trim();
  }
  if (typeof body.description === 'string') {
    updatePayload.description = body.description.trim() || null;
  } else if (body.description === null) {
    updatePayload.description = null;
  }
  if (typeof body.sport_type === 'string' && body.sport_type.trim().length > 0) {
    updatePayload.sport_type = body.sport_type.trim();
  }
  if (body.total_elevation_gain === null || body.total_elevation_gain === '') {
    updatePayload.total_elevation_gain = null;
  } else if (
    body.total_elevation_gain !== undefined &&
    Number.isFinite(Number(body.total_elevation_gain)) &&
    Number(body.total_elevation_gain) >= 0
  ) {
    updatePayload.total_elevation_gain = Number(body.total_elevation_gain);
  }

  if (Object.keys(updatePayload).length === 0) {
    return new Response(JSON.stringify({ error: 'No valid fields to update' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let query = supabase.from('activities').update(updatePayload).eq('id', id);
  const ownerId = getOwnerId();
  if (ownerId) query = query.eq('owner_id', ownerId);

  const { data, error } = await query.select('*').maybeSingle();
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!data) {
    return new Response(JSON.stringify({ error: 'Activity not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, activity: data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing activity id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const ownerId = getOwnerId();
  let verifyQuery = supabase.from('activities').select('id').eq('id', id);
  if (ownerId) verifyQuery = verifyQuery.eq('owner_id', ownerId);
  const { data: existing } = await verifyQuery.maybeSingle();

  if (!existing) {
    return new Response(JSON.stringify({ error: 'Activity not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await supabase.from('activity_splits').delete().eq('activity_id', id);

  let delQuery = supabase.from('activities').delete().eq('id', id);
  if (ownerId) delQuery = delQuery.eq('owner_id', ownerId);
  const { error } = await delQuery;

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
