import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, auth, makeJourney, makeUser } from './helpers.js';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { ensureRoadRoute, thin } from '../src/lib/roadroute.js';

afterEach(() => { vi.unstubAllGlobals(); (config as any).ORS_API_KEY = undefined; });

describe('road route for map lines', () => {
  it('thins a long line but keeps both ends', () => {
    const line = Array.from({ length: 5000 }, (_, i) => [-114 + i / 1000, 51 + i / 5000] as [number, number]);
    const t = thin(line, 300);
    expect(t.length).toBeLessThanOrEqual(310); expect(t[0]).toEqual([-114, 51]); expect(t[t.length - 1][0]).toBeCloseTo(-109.001, 2);
  });

  it('does nothing without a key, and saves the road line once with one', async () => {
    const u = await makeUser('road', 'Toronto'); const j = await makeJourney(u); const id = j.body?.id ?? j.id;
    const spy = vi.fn(async () => ({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [[-79.38, 43.65], [-100.1, 50.2], [-114.07, 51.04]] } }] }) }));
    vi.stubGlobal('fetch', spy);
    await ensureRoadRoute('journeys', id); expect(spy).not.toHaveBeenCalled();           // no key configured
    (config as any).ORS_API_KEY = 'test-key';
    await ensureRoadRoute('journeys', id); expect(spy).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((spy.mock.calls[0] as any)[1].body); expect(sent.coordinates.length).toBeGreaterThanOrEqual(2);   // city points only
    const got = await api().get(`/api/transport/journeys/${id}`).set(auth(u)); expect(got.body.road_route).toHaveLength(3);
    await ensureRoadRoute('journeys', id); expect(spy).toHaveBeenCalledTimes(1);          // saved, never asked again
  });

  it('a failing service leaves the straight line and is not retried', async () => {
    const u = await makeUser('road2', 'Toronto'); const j = await makeJourney(u); const id = j.body?.id ?? j.id;
    (config as any).ORS_API_KEY = 'test-key'; const spy = vi.fn(async () => ({ ok: false })); vi.stubGlobal('fetch', spy);
    await ensureRoadRoute('journeys', id); await ensureRoadRoute('journeys', id);
    expect(spy).toHaveBeenCalledTimes(1);
    expect((await pool.query(`SELECT road_route FROM journeys WHERE id=$1`, [id])).rows[0].road_route).toBeNull();
    expect((await api().get(`/api/transport/journeys/${id}`).set(auth(u))).body.road_route).toBeNull();
  });
});
