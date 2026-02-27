import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudRequest,
  extractProviderText,
  parseKeywordsFromText
} from '../../demo/cloud-provider-adapter.js';

test('buildCloudRequest builds anthropic headers and image payload', () => {
  const request = buildCloudRequest({
    profile: {
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1/messages',
      model: 'claude-3-7-sonnet-20250219',
      apiKey: 'sk-ant-test'
    },
    prompt: 'describe image',
    imageDataUrl: 'data:image/png;base64,QUJDRA==',
    maxTokens: 64
  });

  assert.equal(request.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers['x-api-key'], 'sk-ant-test');
  assert.equal(request.init.headers.Authorization, 'Bearer sk-ant-test');
  assert.equal(request.init.headers['anthropic-version'], '2023-06-01');
  assert.equal(request.init.headers['anthropic-dangerous-direct-browser-access'], 'true');

  const payload = JSON.parse(request.init.body);
  assert.equal(payload.model, 'claude-3-7-sonnet-20250219');
  assert.equal(payload.messages[0].content[1].type, 'image');
  assert.equal(payload.messages[0].content[1].source.media_type, 'image/png');
});

test('buildCloudRequest appends anthropic messages path when only base url provided', () => {
  const request = buildCloudRequest({
    profile: {
      provider: 'anthropic',
      baseUrl: 'https://api.minimaxi.com/anthropic',
      model: 'MiniMax-M2.5',
      apiKey: 'sk-ant-test'
    },
    prompt: 'Reply with exactly OK.',
    imageDataUrl: '',
    maxTokens: 32
  });

  assert.equal(request.url, 'https://api.minimaxi.com/anthropic/v1/messages');
});

test('buildCloudRequest normalizes key copied with bearer prefix and quotes', () => {
  const request = buildCloudRequest({
    profile: {
      provider: 'anthropic',
      baseUrl: 'https://api.minimaxi.com/anthropic',
      model: 'MiniMax-M2.5',
      apiKey: '  "Bearer sk-ant-test"  '
    },
    prompt: 'Reply with exactly OK.',
    imageDataUrl: '',
    maxTokens: 32
  });

  assert.equal(request.init.headers['x-api-key'], 'sk-ant-test');
  assert.equal(request.init.headers.Authorization, 'Bearer sk-ant-test');
});

test('buildCloudRequest throws clear error for non-ASCII key', () => {
  assert.throws(
    () =>
      buildCloudRequest({
        profile: {
          provider: 'anthropic',
          baseUrl: 'https://api.minimaxi.com/anthropic',
          model: 'MiniMax-M2.5',
          apiKey: 'sk-ant-测试'
        },
        prompt: 'Reply with exactly OK.',
        imageDataUrl: '',
        maxTokens: 32
      }),
    /API Key 包含非 ASCII 字符/
  );
});

test('buildCloudRequest builds openai-compatible auth and content payload', () => {
  const request = buildCloudRequest({
    profile: {
      provider: 'openai-compatible',
      baseUrl: 'https://example.com/v1/chat/completions',
      model: 'gpt-4o-mini',
      apiKey: 'sk-openai-test'
    },
    prompt: 'describe image',
    imageDataUrl: 'data:image/webp;base64,QUJDRA==',
    maxTokens: 128
  });

  assert.equal(request.url, 'https://example.com/v1/chat/completions');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.headers.Authorization, 'Bearer sk-openai-test');

  const payload = JSON.parse(request.init.body);
  assert.equal(payload.model, 'gpt-4o-mini');
  assert.equal(payload.messages[1].content[1].type, 'image_url');
  assert.equal(payload.messages[1].content[1].image_url.url, 'data:image/webp;base64,QUJDRA==');
});

test('buildCloudRequest uses string content for openai-compatible when no image provided', () => {
  const request = buildCloudRequest({
    profile: {
      provider: 'openai-compatible',
      baseUrl: 'https://example.com/v1/chat/completions',
      model: 'gpt-4o-mini',
      apiKey: 'sk-openai-test'
    },
    prompt: 'Reply with exactly OK.',
    imageDataUrl: '',
    maxTokens: 32
  });

  const payload = JSON.parse(request.init.body);
  assert.equal(typeof payload.messages[1].content, 'string');
  assert.equal(payload.messages[1].content, 'Reply with exactly OK.');
});

test('extractProviderText supports anthropic and openai-compatible response shape', () => {
  const anthroText = extractProviderText('anthropic', {
    content: [{ type: 'text', text: '["A","B","C","D","E"]' }]
  });
  assert.equal(anthroText, '["A","B","C","D","E"]');

  const openaiText = extractProviderText('openai-compatible', {
    choices: [{ message: { content: '["K1","K2","K3","K4","K5"]' } }]
  });
  assert.equal(openaiText, '["K1","K2","K3","K4","K5"]');
});

test('parseKeywordsFromText parses json fences and fallback separators', () => {
  const fromJsonFence = parseKeywordsFromText('```json\n["卡片布局","留白","蓝绿渐变","品牌感","科技感"]\n```');
  assert.deepEqual(fromJsonFence, ['卡片布局', '留白', '蓝绿渐变', '品牌感', '科技感']);

  const fromPlainText = parseKeywordsFromText('1. 玻璃拟态\n2. 高留白, 3. 模块化信息，4. 暖灰背景；5. 轻科技');
  assert.deepEqual(fromPlainText, ['玻璃拟态', '高留白', '模块化信息', '暖灰背景', '轻科技']);
});
