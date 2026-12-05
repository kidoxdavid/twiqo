import { describe, expect, it } from 'vitest';
import { api, auth, makeJourney, makeRequest, makeUser, ymd } from './helpers.js';
import { parseRequest } from '../src/lib/parseRequest.js';

const places = [{ city: 'Calgary', province: 'AB' }, { city: 'Edmonton', province: 'AB' }, { city: 'Toronto', province: 'ON' }, { city: 'Red Deer', province: 'AB' }];
const wed = new Date('2026-12-02T12:00:00Z'); // a Wednesday

describe('parseRequest (sentence to draft)', () => {
  it('reads item, route, quantity and handling, and labels estimates', () => {
    const r = parseRequest('A 3-seater sofa from Calgary to Edmonton this week, needs help on the stairs', places, { today: wed });
    expect(r.draft.item_category).toBe('furniture');
    expect(r.draft.origin_city).toBe('Calgary'); expect(r.draft.dest_city).toBe('Edmonton');
    expect(r.draft.needs_loading_help).toBe(true); expect(r.draft.special_handling).toMatch(/stairs/i);
    expect(r.draft.pickup_from).toBe('2026-12-02'); expect(r.draft.pickup_to).toBe('2026-12-06');
    expect(r.estimates).toContain('weight'); expect(r.missing).toEqual([]);
    expect(r.understood.find((u) => u.field === 'size')?.estimated).toBe(true);
  });
  it('prefers their own numbers over estimates and finds budget and quantity', () => {
    const r = parseRequest('Move 4 tires, 36 kg total, Toronto to Calgary tomorrow, budget $120', places, { today: wed });
    expect(r.draft.quantity).toBe(4); expect(r.draft.item_category).toBe('tires');
    expect(r.draft.weight_kg * r.draft.quantity).toBeCloseTo(36, 0); expect(r.estimates).not.toContain('weight');
    expect(r.draft.budget_cents).toBe(12000); expect(r.draft.pickup_from).toBe('2026-12-03');
  });
  it('understands "to X" with only one city by using the home city, and says what is missing', () => {
    const home = parseRequest('a fridge to Edmonton', places, { today: wed, home: { city: 'Calgary', province: 'AB' } });
    expect(home.draft.origin_city).toBe('Calgary'); expect(home.draft.dest_city).toBe('Edmonton');
    const none = parseRequest('a fridge to Edmonton', places, { today: wed });
    expect(none.missing).toEqual(['origin']);
    const nothing = parseRequest('some stuff', places, { today: wed });
    expect(nothing.missing).toEqual(['origin', 'destination']); expect(nothing.draft.item_category).toBe('other');
  });
  it('handles reversed wording and does not mistake substrings for cities', () => {
    expect(parseRequest('to Edmonton from Calgary: two boxes', places, { today: wed }).draft.origin_city).toBe('Calgary');
    expect(parseRequest('boxes Calgary to Red Deer', places, { today: wed }).draft.dest_city).toBe('Red Deer');
  });
  it('falls back to a labelled "any day in the next week" window', () => {
    const r = parseRequest('a desk Calgary to Edmonton', places, { today: wed });
    expect(r.understood.find((u) => u.field === 'dates')?.estimated).toBe(true);
  });
});

describe('POST /assist/parse-request', () => {
  it('needs sign-in and text, and returns a draft the request API accepts', async () => {
    expect((await api().post('/api/assist/parse-request').send({ text: 'a sofa' })).status).toBe(401);
    const u = await makeUser('parse', 'Calgary');
    expect((await api().post('/api/assist/parse-request').set(auth(u)).send({ text: '' })).status).toBe(400);
    const r = await api().post('/api/assist/parse-request').set(auth(u)).send({ text: 'A sofa from Calgary to Edmonton this week', home_city: 'Calgary' });
    expect(r.status).toBe(200); expect(r.body.missing).toEqual([]);
    const d = r.body.draft;
    const post = await api().post('/api/transport/requests').set(auth(u)).send({ title: d.title, item_category: d.item_category, quantity: d.quantity, weight_kg: d.weight_kg, length_cm: d.length_cm, width_cm: d.width_cm, height_cm: d.height_cm, origin_city: d.origin_city, dest_city: d.dest_city, pickup_from: d.pickup_from, pickup_to: d.pickup_to });
    expect(post.status).toBe(201);
  });
});

describe('GET /browse/requests', () => {
  it('lists open requests with offer counts, hides your own, and supports tabs', async () => {
    const a = await makeUser('brw'); const b = await makeUser('brw2');
    const r = await makeRequest(a, { origin_city: 'Regina', dest_city: 'Saskatoon', title: 'Browse test sofa' });
    await makeRequest(a, { origin_city: 'Regina', dest_city: 'Regina', title: 'Same city thing' });
    const mine = await api().get('/api/browse/requests').set(auth(a)).query({ limit: 50 });
    expect(mine.body.items.find((x: any) => x.id === r.id)).toBeUndefined();   // not shown to its own poster
    const all = await api().get('/api/browse/requests').set(auth(b)).query({ limit: 50 });
    const hit = all.body.items.find((x: any) => x.id === r.id);
    expect(hit).toBeTruthy(); expect(hit.offer_count).toBe(0); expect(typeof hit.soon).toBe('boolean');
    const inter = await api().get('/api/browse/requests').set(auth(b)).query({ tab: 'intercity', limit: 50 });
    expect(inter.body.items.find((x: any) => x.title === 'Same city thing')).toBeUndefined();
    expect(inter.body.items.find((x: any) => x.id === r.id)).toBeTruthy();
    const near = await api().get('/api/browse/requests').set(auth(b)).query({ tab: 'near', city: 'Regina', radius_km: 30, limit: 50 });
    expect(near.body.showing).toMatch(/Regina/); expect(near.body.items.find((x: any) => x.id === r.id)).toBeTruthy();
    const far = await api().get('/api/browse/requests').set(auth(b)).query({ tab: 'near', city: 'Halifax', radius_km: 30, limit: 50 });
    expect(far.body.items.find((x: any) => x.id === r.id)).toBeUndefined();
    expect((await api().get('/api/browse/requests').query({ tab: 'bogus' })).status).toBe(400);
    await api().get('/api/browse/requests'); // works signed out too
  });
});

describe('GET /drivers', () => {
  it('lists drivers with a coming trip using only public facts', async () => {
    const d = await makeUser('drvr'); const j = await makeJourney(d, { origin_city: 'Halifax', dest_city: 'Moncton', waypoints: [], departure_at: new Date(Date.now() + 3 * 864e5).toISOString() });
    const r = await api().get('/api/drivers').query({ from: 'Halifax', to: 'Moncton' });
    expect(r.status).toBe(200);
    const hit = r.body.items.find((x: any) => x.id === d.id);
    expect(hit.next_trip.id).toBe(j.id); expect(hit.trust).toEqual({ identity: false, licence: false, registration: false, insurance: false });
    expect(JSON.stringify(hit)).not.toMatch(/email|file_key/);
    const verified = await api().get('/api/drivers').query({ from: 'Halifax', verified: '1' });
    expect(verified.body.items.find((x: any) => x.id === d.id)).toBeUndefined();
    expect((await api().get('/api/drivers').query({ from: 'Nowhereville' })).status).toBe(400);
  });
});

describe('GET /me/driver-readiness', () => {
  it('shows the go-live checklist, and updates once a trip exists', async () => {
    expect((await api().get('/api/me/driver-readiness')).status).toBe(401);
    const d = await makeUser('ready');
    const a = await api().get('/api/me/driver-readiness').set(auth(d));
    expect(a.status).toBe(200); expect(a.body.steps[0]).toMatchObject({ key: 'identity', state: 'todo' });
    expect(a.body.steps.at(-1)).toMatchObject({ key: 'trip', state: 'todo' }); expect(a.body.ready).toBe(false);
    await makeJourney(d, { origin_city: 'Halifax', dest_city: 'Moncton', waypoints: [], departure_at: new Date(Date.now() + 5 * 864e5).toISOString() });
    const b = await api().get('/api/me/driver-readiness').set(auth(d));
    expect(b.body.steps.at(-1).state).toBe('done'); expect(b.body.done).toBe(1); void ymd;
  });
});

describe('GET /transport/journeys filters and proof', () => {
  it('filters by price, ID check and insurance, and reports real route facts', async () => {
    const d = await makeUser('flt'); const v = await makeUser('fltv');
    const j = await makeJourney(d, { origin_city: 'Halifax', dest_city: 'Moncton', waypoints: [], price_cents: 9000, departure_at: new Date(Date.now() + 4 * 864e5).toISOString() });
    const list = async (query: any) => (await api().get('/api/transport/journeys').set(auth(v)).query({ from: 'Halifax', to: 'Moncton', limit: 50, ...query })).body.items;
    const base = await list({});
    const hit = base.find((x: any) => x.id === j.id);
    expect(hit.proof).toMatchObject({ insured: false, you_follow: false }); expect(typeof hit.proof.route_completed).toBe('number');
    expect((await list({ max_price_cents: 5000 })).find((x: any) => x.id === j.id)).toBeUndefined();
    expect((await list({ max_price_cents: 9000 })).find((x: any) => x.id === j.id)).toBeTruthy();
    expect((await list({ verified: '1' })).find((x: any) => x.id === j.id)).toBeUndefined();
    expect((await list({ insured: '1' })).find((x: any) => x.id === j.id)).toBeUndefined();
    expect((await api().get('/api/transport/journeys').query({ max_price_cents: 'abc' })).status).toBe(400);
  });
});
