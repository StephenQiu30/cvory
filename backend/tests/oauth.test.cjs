const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { OAuthService } = require('../dist/modules/auth/oauth.service');
for (const provider of ['google', 'github']) {
  test(
    provider + ' verifies PKCE and primary email with simulated provider HTTP',
    async (t) => {
      const store = new Map();
      const oauth = new OAuthService({
        eval: async () => 1,
        set: async (k, v) => store.set(k, v),
        getdel: async (k) => {
          const v = store.get(k);
          store.delete(k);
          return v;
        },
      });
      const prefix = provider.toUpperCase();
      process.env[prefix + '_CLIENT_ID'] = 'client';
      process.env[prefix + '_CLIENT_SECRET'] = 'fixture-secret';
      let verified = true;
      let challenge;
      t.mock.method(globalThis, 'fetch', async (url, init) => {
        if (init.method === 'POST') {
          assert.equal(
            url,
            provider === 'google'
              ? 'https://oauth2.googleapis.com/token'
              : 'https://github.com/login/oauth/access_token'
          );
          const hash = createHash('sha256')
            .update(init.body.get('code_verifier'))
            .digest('base64url');
          assert.equal(hash, challenge);
          assert.equal(init.body.get('client_secret'), 'fixture-secret');
          return Response.json({ access_token: 'token' });
        }
        assert.equal(init.headers.Authorization, 'Bearer token');
        const email = 'Test@example.org';
        if (url === 'https://api.github.com/user')
          return Response.json({ id: 123 });
        if (url === 'https://api.github.com/user/emails')
          return Response.json([
            { primary: false, verified: true, email: 'other@example.org' },
            { primary: true, verified, email },
          ]);
        assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo');
        return Response.json({ sub: '123', email, email_verified: verified });
      });
      async function login() {
        const { state, url, proof } = await oauth.start(provider, '127.0.0.1');
        assert(!url.includes('fixture-secret'));
        challenge = new URL(url).searchParams.get('code_challenge');
        return oauth.exchange({ state, proof, code: 'fake' });
      }
      assert.deepEqual(await login(), {
        identity: provider + ':123',
        email: 'test@example.org',
      });
      verified = false;
      await assert.rejects(login(), (e) => e.status === 400);
    }
  );
}

test('OAuth pins the registered callback while preserving the initiating loopback host', async (t) => {
  const previous = process.env.FRONTEND_ORIGIN;
  t.after(() => {
    if (previous === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = previous;
  });
  const hosts = ['http://localhost:4399', 'http://127.0.0.1:4399'];
  const oauth = new OAuthService({ eval: async () => 1, set: async () => {} });
  for (const registered of hosts) {
    process.env.FRONTEND_ORIGIN = registered;
    for (const provider of ['github', 'google']) {
      process.env[provider.toUpperCase() + '_CLIENT_ID'] = 'fixture';
      process.env[provider.toUpperCase() + '_CLIENT_SECRET'] = 'fixture';
      for (const origin of hosts) {
        const { url, state } = await oauth.start(provider, '127.0.0.1', origin);
        const params = new URL(url).searchParams;
        assert.equal(params.get('redirect_uri'), registered + '/auth/callback');
        assert.equal(params.get('state'), state);
        assert.equal(state.length, 43);
        assert.equal(state[0], origin === hosts[0] ? 'L' : 'I');
      }
      await assert.rejects(
        oauth.start(provider, '127.0.0.1', 'http://localhost:4401'),
        { status: 400 }
      );
    }
  }
});

test('verified Google email conflict points back to GitHub without linking accounts', async () => {
  const { AuthService } = require('../dist/modules/auth/auth.service');
  const email = 'existing@example.org';
  const auth = new AuthService(
    {
      $transaction: async () => {
        throw Object.assign(new Error('unique'), { code: 'P2002' });
      },
      user: {
        findUnique: async ({ where }) => {
          assert.deepEqual(where, { email });
          return { identity: 'github:123' };
        },
      },
    },
    {},
    { exchange: async () => ({ identity: 'google:456', email }) },
    {}
  );
  await assert.rejects(
    auth.login({}),
    (error) =>
      error.getStatus() === 400 &&
      error.getResponse().detail === '该邮箱已绑定 GitHub'
  );
});
