import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { api } from './helpers.js';

const run = (env: Record<string, string>) => spawnSync('npx', ['tsx', 'src/db/create-admin.ts'], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60_000 });

describe('create-admin (the first staff account on a real deployment)', () => {
  it('creates a super administrator who can sign in and has staff permissions, and refuses weak or duplicate input', async () => {
    const tag = crypto.randomBytes(3).toString('hex'); const email = `op${tag}@twiqo.test`, username = `op${tag}`, password = `a long passphrase ${tag}`;
    const weak = run({ ADMIN_EMAIL: email, ADMIN_USERNAME: username, ADMIN_PASSWORD: 'short' }); expect(weak.status).toBe(1); expect(weak.stderr).toMatch(/at least 12/);
    const bad = run({ ADMIN_EMAIL: 'not-an-email', ADMIN_USERNAME: username, ADMIN_PASSWORD: password }); expect(bad.status).toBe(1);
    const ok = run({ ADMIN_EMAIL: email, ADMIN_USERNAME: username, ADMIN_PASSWORD: password }); expect(ok.status, ok.stderr).toBe(0); expect(ok.stdout).toMatch(/Created super administrator/);
    expect(ok.stdout).not.toContain(password);   // the password is never echoed
    const login = await api().post('/api/auth/login').send({ identifier: username, password }); expect(login.status).toBe(200);
    const me = (await api().get('/api/me').set({ Authorization: `Bearer ${login.body.access_token}` })).body.user;
    expect(me.roles).toContain('super_admin'); expect(me.permissions.length).toBeGreaterThan(5);
    const dupe = run({ ADMIN_EMAIL: email, ADMIN_USERNAME: username, ADMIN_PASSWORD: password }); expect(dupe.status).toBe(1); expect(dupe.stderr).toMatch(/already exists/);
  });
});
