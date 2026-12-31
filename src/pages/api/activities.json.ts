import type { APIRoute } from 'astro';
import { queryActivities } from '../../lib/data';
import type { SortKey } from '../../lib/types';

export const GET: APIRoute = async ({ url }) => {
  const q = url.searchParams.get('q') ?? undefined;
  const sport = url.searchParams.get('sport') ?? undefined;
  const from = url.searchParams.get('from') ?? undefined;
  const to = url.searchParams.get('to') ?? undefined;

  const minKmRaw = url.searchParams.get('minKm');
  const maxKmRaw = url.searchParams.get('maxKm');
  const minKm = minKmRaw !== null && minKmRaw !== '' ? Number(minKmRaw) : undefined;
  const maxKm = maxKmRaw !== null && maxKmRaw !== '' ? Number(maxKmRaw) : undefined;

  const sortRaw = url.searchParams.get('sort') ?? 'date_desc';
  const validSorts = new Set<SortKey>([
    'date_desc',
    'date_asc',
    'distance_desc',
    'pace_asc',
    'elevation_desc',
  ]);
  const sort: SortKey = validSorts.has(sortRaw as SortKey)
    ? (sortRaw as SortKey)
    : 'date_desc';

  const page = Number(url.searchParams.get('page') ?? '1') || 1;
  const pageSize = Number(url.searchParams.get('pageSize') ?? '20') || 20;

  const result = await queryActivities({
    q,
    sport,
    from,
    to,
    minKm: minKm !== undefined && Number.isFinite(minKm) ? minKm : undefined,
    maxKm: maxKm !== undefined && Number.isFinite(maxKm) ? maxKm : undefined,
    sort,
    page,
    pageSize,
  });

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
