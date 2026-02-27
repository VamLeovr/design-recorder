import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyCloudRequest } from '../../scripts/demo-server-lib.js';

test('proxyCloudRequest forwards provider request and returns raw response envelope', async () => {
  let captured = null;
  const result = await proxyCloudRequest(
    {
      url: 'https://api.example.com/v1/messages',
      init: {
        method: 'POST',
        headers: { Authorization: 'Bearer test-token' },
        body: '{"foo":"bar"}'
      }
    },
    async (url, init) => {
      captured = { url, init };
      return new Response('{"keywords":["a","b","c","d","e"]}', {
        status: 201,
        headers: { 'content-type': 'application/json; charset=utf-8' }
      });
    }
  );

  assert.equal(result.status, 201);
  assert.equal(result.contentType, 'application/json; charset=utf-8');
  assert.equal(result.body, '{"keywords":["a","b","c","d","e"]}');
  assert.equal(captured.url, 'https://api.example.com/v1/messages');
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers.Authorization, 'Bearer test-token');
  assert.equal(captured.init.body, '{"foo":"bar"}');
});

test('proxyCloudRequest rejects non-http target url', async () => {
  await assert.rejects(
    () =>
      proxyCloudRequest(
        {
          url: 'file:///etc/passwd',
          init: { method: 'POST', headers: {}, body: '{}' }
        },
        async () => new Response('{}', { status: 200 })
      ),
    /invalid target url/
  );
});
