import { config } from '../config.js';
import { pool } from '../db/pool.js';
import { log } from './logger.js';

type Tbl = 'journeys' | 'transport_requests';
const inflight = new Set<string>();

/** Keep at most `n` points (always the first and last) and round to ~10 m: plenty for a small map, small enough to store with the trip. */
export function thin(coords: [number, number][], n = 300): [number, number][] {
  const out = coords.length <= n ? coords : coords.filter((_, i) => i === coords.length - 1 || i % Math.ceil(coords.length / n) === 0);
  return out.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4] as [number, number]);
}

/**
 * Fetch the road line for a trip or request once and save it. Only city-level points leave twiqo (never addresses or people).
 * Fails quietly: the map simply keeps its straight line. Each row is tried once so a down service is not hammered.
 */
export async function ensureRoadRoute(table: Tbl, id: string): Promise<void> {
  const key = config.ORS_API_KEY; if (!key) return;
  const tag = `${table}:${id}`; if (inflight.has(tag)) return; inflight.add(tag);
  try {
    const claim = await pool.query(`UPDATE ${table} SET road_tried_at = now() WHERE id=$1 AND road_route IS NULL AND (road_tried_at IS NULL OR road_tried_at < now() - interval '6 hours') RETURNING id`, [id]);
    if (!claim.rowCount) return;
    const pts = table === 'journeys'
      ? (await pool.query(`SELECT ST_X(origin::geometry) AS ox, ST_Y(origin::geometry) AS oy, ST_X(dest::geometry) AS dx, ST_Y(dest::geometry) AS dy, waypoints FROM journeys WHERE id=$1`, [id])).rows[0]
      : (await pool.query(`SELECT ST_X(origin::geometry) AS ox, ST_Y(origin::geometry) AS oy, ST_X(dest::geometry) AS dx, ST_Y(dest::geometry) AS dy, '[]'::jsonb AS waypoints FROM transport_requests WHERE id=$1`, [id])).rows[0];
    if (!pts) return;
    const wps = (Array.isArray(pts.waypoints) ? pts.waypoints : []).filter((w: any) => typeof w?.lng === 'number' && typeof w?.lat === 'number').map((w: any) => [w.lng, w.lat]);
    const coordinates = [[pts.ox, pts.oy], ...wps, [pts.dx, pts.dy]];
    const r = await fetch('https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson', {
      method: 'POST', headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify({ coordinates, radiuses: coordinates.map(() => -1) }), signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) { log('warn', 'road route failed', { table, id, status: r.status, body: (await r.text().catch(() => '')).slice(0, 300) }); return; }
    const j: any = await r.json(); const line = j?.features?.[0]?.geometry?.coordinates;
    if (!Array.isArray(line) || line.length < 2) return;
    await pool.query(`UPDATE ${table} SET road_route=$2 WHERE id=$1`, [id, JSON.stringify(thin(line))]);
  } catch (e) { log('warn', 'road route error', { table, id, error: String((e as Error)?.message ?? e) }); } finally { inflight.delete(tag); }
}
