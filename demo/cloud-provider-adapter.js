const CLAUDE_VERSION = '2023-06-01';

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const matched = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!matched) return null;
  return {
    mimeType: matched[1],
    base64: matched[2]
  };
}

function profileApiKey(profile) {
  return profile.apiKey ?? profile.apiKeyCipher ?? '';
}

function sanitizeApiKey(input) {
  let value = String(input ?? '');
  value = value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();

  // Strip wrapping quotes commonly introduced by copy-paste.
  const wrappedMatch = value.match(/^["'“”‘’](.*)["'“”‘’]$/);
  if (wrappedMatch) {
    value = wrappedMatch[1].trim();
  }

  // Allow users to paste full Authorization value.
  value = value.replace(/^Bearer\s+/i, '').trim();
  return value;
}

function assertHeaderSafeApiKey(apiKey) {
  if (!apiKey) {
    throw new Error('API Key 不能为空');
  }
  if (/[^\x20-\x7E]/.test(apiKey)) {
    throw new Error('API Key 包含非 ASCII 字符，请重新粘贴纯文本 key');
  }
  if (/[\r\n]/.test(apiKey)) {
    throw new Error('API Key 包含换行符，请检查复制内容');
  }
}

function normalizeAnthropicUrl(url) {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) return trimmed;
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  if (/\/v1\/messages$/i.test(withoutTrailingSlash)) {
    return withoutTrailingSlash;
  }
  if (/\/v1$/i.test(withoutTrailingSlash)) {
    return `${withoutTrailingSlash}/messages`;
  }
  return `${withoutTrailingSlash}/v1/messages`;
}

export function maskApiKey(apiKey) {
  const value = String(apiKey ?? '').trim();
  if (!value) return '';
  if (value.length <= 6) return `${value.slice(0, 1)}***${value.slice(-1)}`;
  return `${value.slice(0, 3)}***${value.slice(-3)}`;
}

export function buildCloudRequest({
  profile,
  prompt,
  imageDataUrl = '',
  maxTokens = 320,
  temperature = 0.2
}) {
  const provider = profile?.provider;
  const url = String(profile?.baseUrl ?? '').trim();
  const model = String(profile?.model ?? '').trim();
  const apiKey = sanitizeApiKey(profileApiKey(profile));

  if (!provider || !url || !model || !apiKey) {
    throw new Error('配置不完整，请补全 provider、URL、model、apiKey');
  }
  assertHeaderSafeApiKey(apiKey);

  const parsedImage = parseDataUrl(imageDataUrl);

  if (provider === 'anthropic') {
    const requestUrl = normalizeAnthropicUrl(url);
    const content = [{ type: 'text', text: prompt }];
    if (parsedImage) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: parsedImage.mimeType,
          data: parsedImage.base64
        }
      });
    }

    const body = {
      model,
      max_tokens: maxTokens,
      temperature,
      messages: [{ role: 'user', content }]
    };

    return {
      url: requestUrl,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
          'anthropic-version': CLAUDE_VERSION,
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(body)
      }
    };
  }

  if (provider === 'openai-compatible') {
    const userContent = parsedImage
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageDataUrl } }
        ]
      : prompt;

    const body = {
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        {
          role: 'system',
          content: 'You are a concise design assistant.'
        },
        {
          role: 'user',
          content: userContent
        }
      ]
    };

    return {
      url,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
      }
    };
  }

  throw new Error(`暂不支持 provider: ${provider}`);
}

function extractTextFromArrayLikeContent(content) {
  if (!Array.isArray(content)) return '';
  return content
    .map((item) => {
      if (!item) return '';
      if (typeof item === 'string') return item;
      if (typeof item.text === 'string') return item.text;
      return '';
    })
    .filter(Boolean)
    .join('\n')
    .trim();
}

export function extractProviderText(provider, responseData) {
  if (provider === 'anthropic') {
    const fromBlocks = extractTextFromArrayLikeContent(responseData?.content);
    if (fromBlocks) return fromBlocks;
    if (typeof responseData?.completion === 'string') return responseData.completion;
    return '';
  }

  if (provider === 'openai-compatible') {
    const choice = responseData?.choices?.[0];
    const messageContent = choice?.message?.content;
    if (typeof messageContent === 'string') return messageContent.trim();
    const fromArray = extractTextFromArrayLikeContent(messageContent);
    if (fromArray) return fromArray;
    if (typeof choice?.text === 'string') return choice.text.trim();
    if (typeof responseData?.output_text === 'string') return responseData.output_text.trim();
    return '';
  }

  return '';
}

function unwrapCodeFence(text) {
  const matched = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (!matched) return text;
  return matched[1].trim();
}

function normalizeKeyword(candidate) {
  const raw = String(candidate ?? '').trim();
  if (!raw) return '';
  return raw
    .replace(/^\d+[\.\)\-]\s*/, '')
    .replace(/^[-*]\s*/, '')
    .replace(/^["'`[\(]+/, '')
    .replace(/["'`\]\)]+$/, '')
    .trim();
}

function dedupeKeywords(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const normalized = normalizeKeyword(item);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
  }
  return result;
}

export function parseKeywordsFromText(text) {
  const cleaned = unwrapCodeFence(String(text ?? '').trim());
  if (!cleaned) return [];

  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      return dedupeKeywords(parsed).slice(0, 12);
    }
  } catch {
    // ignore, try next strategy
  }

  const left = cleaned.indexOf('[');
  const right = cleaned.lastIndexOf(']');
  if (left >= 0 && right > left) {
    const snippet = cleaned.slice(left, right + 1);
    try {
      const parsed = JSON.parse(snippet);
      if (Array.isArray(parsed)) {
        return dedupeKeywords(parsed).slice(0, 12);
      }
    } catch {
      // ignore, fallback to splitting
    }
  }

  const fallback = cleaned
    .split(/[\n,，、;；]/)
    .map((item) => normalizeKeyword(item))
    .filter(Boolean);
  return dedupeKeywords(fallback).slice(0, 12);
}
