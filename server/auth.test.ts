import { once } from 'node:events';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApiApp, registerErrorHandler } from './createApp.ts';

async function startTestServer(): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const { app, stopBackgroundRefresh } = createApiApp();
  registerErrorHandler(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind to a TCP port.');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      stopBackgroundRefresh();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

describe('Mongo-backed authentication routes', () => {
  it('reports setup status and rejects account access without a session', async () => {
    const previousMongoUri = process.env.MONGODB_URI;
    const previousSessionSecret = process.env.SESSION_SECRET;
    process.env.MONGODB_URI = '';
    process.env.SESSION_SECRET = '';
    const server = await startTestServer();

    try {
      const status = await fetch(`${server.baseUrl}/api/auth/status`);
      assert.deepEqual(await status.json(), { configured: false, googleConfigured: false });

      const account = await fetch(`${server.baseUrl}/api/account/data`);
      assert.equal(account.status, 401);
    } finally {
      await server.close();
      if (previousMongoUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = previousMongoUri;
      if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = previousSessionSecret;
    }
  });

  it('rejects short passwords before attempting a MongoDB connection', async () => {
    const server = await startTestServer();
    try {
      const response = await fetch(`${server.baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'person@example.com', password: 'short7' }),
      });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /8–128 characters/);
    } finally {
      await server.close();
    }
  });
});
