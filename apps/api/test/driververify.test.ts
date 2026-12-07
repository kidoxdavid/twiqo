import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, auth, makeJourney, makeStaff, makeUser } from './helpers.js';
import { pool } from '../src/db/pool.js';

beforeAll(async () => { await pool.query(`UPDATE platform_settings SET value='true' WHERE key IN ('transport.require_verified_driver','transport.require_payout_account')`); await pool.query(`UPDATE platform_settings SET value='["drivers_licence","vehicle_registration","insurance"]' WHERE key='transport.required_documents'`); });
afterAll(async () => { await pool.query(`UPDATE platform_settings SET value='false' WHERE key IN ('transport.require_verified_driver','transport.require_payout_account')`); await pool.query(`UPDATE platform_settings SET value='["drivers_licence"]' WHERE key='transport.required_documents'`); });

async function verifyAllButPayout(uid: string) {
  await pool.query(`UPDATE user_profiles SET verification_level='identity', identity_verified_at=now() WHERE user_id=$1`, [uid]);
  for (const k of ['drivers_licence', 'vehicle_registration', 'insurance']) await pool.query(`INSERT INTO driver_documents(user_id,kind,file_key,mime,expires_on,status) VALUES ($1,$2,'x','image/png',current_date + 200,'approved')`, [uid, k]);
}

describe('driver verification before a trip goes live', () => {
  it('saves an unverified driver’s trip as awaiting verification, hidden from others, and publishes it when the last step is done', async () => {
    const d = await makeUser('drv'), other = await makeUser('oth');
    const j = await makeJourney(d);
    expect(j.awaiting_verification).toBe(true); expect(j.status).toBe('awaiting_verification');
    expect((await api().get(`/api/transport/journeys/${j.id}`).set(auth(other))).status).toBe(404);
    expect((await api().get(`/api/transport/journeys/${j.id}`).set(auth(d))).status).toBe(200);
    const r = (await api().get('/api/me/driver-readiness').set(auth(d))).body;
    expect(r.awaiting_trips).toBe(1); expect(r.steps.map((s: any) => s.key)).toContain('payout_account'); expect(r.goes_live).toBe(false);

    await verifyAllButPayout(d.id);
    // payout account is the last step
    expect((await api().post('/api/payments/account/onboarding').set(auth(d))).status).toBe(200);
    expect((await api().post('/api/payments/fake/onboarding/complete').set(auth(d))).status).toBe(200);
    const after = await api().get(`/api/transport/journeys/${j.id}`).set(auth(other));
    expect(after.status).toBe(200); expect(after.body.status).toBe('open'); expect(after.body.driver.driver_verified).toBe(true);
  });

  it('a fully verified driver posts straight to live', async () => {
    const d = await makeUser('drv2'); await verifyAllButPayout(d.id);
    await api().post('/api/payments/account/onboarding').set(auth(d)); await api().post('/api/payments/fake/onboarding/complete').set(auth(d));
    const j = await makeJourney(d);
    expect(j.status).toBe('open'); expect(j.awaiting_verification).toBe(false); expect(j.driver.driver_verified).toBe(true);
  });

  it('an expired document removes the badge', async () => {
    const d = await makeUser('drv3'); await verifyAllButPayout(d.id);
    await api().post('/api/payments/account/onboarding').set(auth(d)); await api().post('/api/payments/fake/onboarding/complete').set(auth(d));
    const j = await makeJourney(d);
    await pool.query(`UPDATE driver_documents SET expires_on = current_date - 1 WHERE user_id=$1 AND kind='insurance'`, [d.id]);
    expect((await api().get(`/api/transport/journeys/${j.id}`).set(auth(d))).body.driver.driver_verified).toBe(false);
  });

  it('staff approving the last document publishes the trip', async () => {
    const d = await makeUser('drv4'), admin = await makeStaff('admin');
    await pool.query(`UPDATE user_profiles SET verification_level='identity', identity_verified_at=now() WHERE user_id=$1`, [d.id]);
    await api().post('/api/payments/account/onboarding').set(auth(d)); await api().post('/api/payments/fake/onboarding/complete').set(auth(d));
    for (const k of ['drivers_licence', 'vehicle_registration']) await pool.query(`INSERT INTO driver_documents(user_id,kind,file_key,mime,expires_on,status) VALUES ($1,$2,'x','image/png',current_date + 200,'approved')`, [d.id, k]);
    const doc = (await pool.query(`INSERT INTO driver_documents(user_id,kind,file_key,mime,expires_on) VALUES ($1,'insurance','x','image/png',current_date + 200) RETURNING id`, [d.id])).rows[0];
    const j = await makeJourney(d); expect(j.status).toBe('awaiting_verification');
    expect((await api().post(`/api/admin/driver-documents/${doc.id}/review`).set(auth(admin)).send({ decision: 'approve' })).status).toBe(204);
    expect((await api().get(`/api/transport/journeys/${j.id}`).set(auth(d))).body.status).toBe('open');
  });
});
