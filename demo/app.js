import {
  buildCloudRequest,
  extractProviderText,
  maskApiKey,
  parseKeywordsFromText
} from './cloud-provider-adapter.js';

const STORAGE_KEY = 'design-recorder-demo-v2';
const CARD_W = 220;
const CARD_H = 165;
const COL_GAP = 34;
const ROW_GAP = 78;
const CARDS_PER_ROW = 4;
const SECTION_GAP_Y = 410;
const TIMELINE_SNAP_PX = 18;

const SCALE_MIN = 0.45;
const SCALE_MAX = 2.8;
const SCALE_STEP = 0.12;
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

const PROFILE_PRESETS = {
  anthropic: {
    label: 'Anthropic',
    urlPlaceholder: 'https://api.anthropic.com/v1/messages',
    modelPlaceholder: 'claude-3-7-sonnet-20250219'
  },
  'openai-compatible': {
    label: 'OpenAI-compatible',
    urlPlaceholder: 'https://api.openai.com/v1/chat/completions',
    modelPlaceholder: 'gpt-4o-mini'
  }
};

function createEmptyProfileDraft() {
  return {
    id: null,
    name: '',
    provider: 'anthropic',
    baseUrl: '',
    model: '',
    apiKey: ''
  };
}

const state = {
  assets: [],
  offsetX: 120,
  offsetY: 90,
  scale: 1,
  activeAssetId: null,
  searchQuery: '',
  drag: null,
  timelineDrag: false,
  activeTimelineDate: null,
  analysisMode: 'local',
  apiProfiles: [],
  activeProfileId: null,
  profileDraft: createEmptyProfileDraft(),
  draftVerifiedSignature: '',
  profileTestState: {
    status: 'neutral',
    message: '未测试。通过测试后才能保存。'
  }
};

const elements = {
  fileInput: document.querySelector('#fileInput'),
  centerBtn: document.querySelector('#centerBtn'),
  zoomOutBtn: document.querySelector('#zoomOutBtn'),
  zoomResetBtn: document.querySelector('#zoomResetBtn'),
  zoomInBtn: document.querySelector('#zoomInBtn'),
  analysisMode: document.querySelector('#analysisMode'),
  activeProfileSelect: document.querySelector('#activeProfileSelect'),
  openApiSettingsBtn: document.querySelector('#openApiSettingsBtn'),
  searchInput: document.querySelector('#searchInput'),
  timelineRail: document.querySelector('#timelineRail'),
  timelineMarks: document.querySelector('#timelineMarks'),
  timelineHandle: document.querySelector('#timelineHandle'),
  timelineLabel: document.querySelector('#timelineLabel'),
  canvasViewport: document.querySelector('#canvasViewport'),
  canvasSurface: document.querySelector('#canvasSurface'),
  apiSettingsModal: document.querySelector('#apiSettingsModal'),
  closeApiSettingsBtn: document.querySelector('#closeApiSettingsBtn'),
  newProfileBtn: document.querySelector('#newProfileBtn'),
  profileList: document.querySelector('#profileList'),
  profileNameInput: document.querySelector('#profileNameInput'),
  profileProviderInput: document.querySelector('#profileProviderInput'),
  profileUrlInput: document.querySelector('#profileUrlInput'),
  profileModelInput: document.querySelector('#profileModelInput'),
  profileApiKeyInput: document.querySelector('#profileApiKeyInput'),
  testProfileBtn: document.querySelector('#testProfileBtn'),
  saveProfileBtn: document.querySelector('#saveProfileBtn'),
  deleteProfileBtn: document.querySelector('#deleteProfileBtn'),
  profileTestStatus: document.querySelector('#profileTestStatus'),
  focusOverlay: document.querySelector('#focusOverlay'),
  closeFocusBtn: document.querySelector('#closeFocusBtn'),
  focusImage: document.querySelector('#focusImage'),
  focusTags: document.querySelector('#focusTags'),
  focusTitle: document.querySelector('#focusTitle'),
  focusMeta: document.querySelector('#focusMeta'),
  focusCommentList: document.querySelector('#focusCommentList'),
  focusCommentInput: document.querySelector('#focusCommentInput'),
  focusAddComment: document.querySelector('#focusAddComment'),
  toastContainer: document.querySelector('#toastContainer')
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function createId(prefix = 'asset') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function dateLabel(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function providerLabel(provider) {
  return PROFILE_PRESETS[provider]?.label ?? provider;
}

function normalizeProfileDraft(draftLike) {
  return {
    id: draftLike?.id ?? null,
    name: String(draftLike?.name ?? '').trim(),
    provider: draftLike?.provider === 'openai-compatible' ? 'openai-compatible' : 'anthropic',
    baseUrl: String(draftLike?.baseUrl ?? '').trim(),
    model: String(draftLike?.model ?? '').trim(),
    apiKey: String(draftLike?.apiKey ?? '').trim()
  };
}

function profileSignature(draftLike) {
  const draft = normalizeProfileDraft(draftLike);
  return [
    draft.name,
    draft.provider,
    draft.baseUrl,
    draft.model,
    draft.apiKey
  ].join('|');
}

function isDraftComplete(draftLike) {
  const draft = normalizeProfileDraft(draftLike);
  return Boolean(draft.name && draft.provider && draft.baseUrl && draft.model && draft.apiKey);
}

function activeProfile() {
  return state.apiProfiles.find((profile) => profile.id === state.activeProfileId) ?? null;
}

function toast(message) {
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = message;
  elements.toastContainer.appendChild(div);
  setTimeout(() => {
    div.remove();
  }, 2600);
}

function ensureActiveProfileIntegrity() {
  if (state.apiProfiles.length === 0) {
    state.activeProfileId = null;
    if (state.analysisMode === 'cloud') {
      state.analysisMode = 'local';
    }
    return;
  }

  const exists = state.apiProfiles.some((profile) => profile.id === state.activeProfileId);
  if (!exists) {
    state.activeProfileId = state.apiProfiles[0].id;
  }
}

function saveState() {
  const payload = {
    assets: state.assets,
    settings: {
      analysisMode: state.analysisMode,
      apiProfiles: state.apiProfiles,
      activeProfileId: state.activeProfileId
    }
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed.assets)) {
      state.assets = parsed.assets;
    }

    const rawMode = parsed.settings?.analysisMode;
    if (rawMode === 'local' || rawMode === 'cloud') {
      state.analysisMode = rawMode;
    } else if (rawMode === 'api') {
      state.analysisMode = 'cloud';
    }

    if (Array.isArray(parsed.settings?.apiProfiles)) {
      state.apiProfiles = parsed.settings.apiProfiles
        .map((profile) => {
          const provider = profile?.provider === 'openai-compatible' ? 'openai-compatible' : 'anthropic';
          const name = String(profile?.name ?? '').trim();
          const baseUrl = String(profile?.baseUrl ?? '').trim();
          const model = String(profile?.model ?? '').trim();
          const apiKeyCipher = String(profile?.apiKeyCipher ?? profile?.apiKey ?? '').trim();
          if (!name || !baseUrl || !model || !apiKeyCipher) return null;
          return {
            id: String(profile?.id ?? createId('profile')),
            name,
            provider,
            baseUrl,
            model,
            apiKeyCipher,
            apiKeyMasked: String(profile?.apiKeyMasked ?? maskApiKey(apiKeyCipher)),
            verifiedAt: String(profile?.verifiedAt ?? nowIso()),
            lastUsedAt: String(profile?.lastUsedAt ?? profile?.verifiedAt ?? nowIso())
          };
        })
        .filter(Boolean);
    }

    if (typeof parsed.settings?.activeProfileId === 'string') {
      state.activeProfileId = parsed.settings.activeProfileId;
    }

    ensureActiveProfileIntegrity();
  } catch {
    toast('恢复历史数据失败，已忽略。');
  }
}

function getSortedDates() {
  const unique = [...new Set(state.assets.map((asset) => asset.archivedDate || today()))];
  unique.sort((a, b) => b.localeCompare(a));
  return unique;
}

function layoutAssets() {
  const dates = getSortedDates();
  const groups = new Map(dates.map((date) => [date, []]));

  state.assets
    .sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1))
    .forEach((asset) => {
      const date = asset.archivedDate || today();
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(asset);
    });

  dates.forEach((date, dateIndex) => {
    const group = groups.get(date) || [];
    const sectionY = dateIndex * SECTION_GAP_Y;
    group.forEach((asset, index) => {
      const col = index % CARDS_PER_ROW;
      const row = Math.floor(index / CARDS_PER_ROW);
      asset.x = 160 + col * (CARD_W + COL_GAP);
      asset.y = sectionY + 58 + row * (CARD_H + ROW_GAP);
    });
  });
}

function activeAsset() {
  return state.assets.find((asset) => asset.id === state.activeAssetId) ?? null;
}

function updateZoomLabel() {
  elements.zoomResetBtn.textContent = `${Math.round(state.scale * 100)}%`;
}

function viewToWorld(clientX, clientY) {
  const rect = elements.canvasViewport.getBoundingClientRect();
  const viewX = clientX - rect.left;
  const viewY = clientY - rect.top;
  const worldX = (viewX - state.offsetX) / state.scale;
  const worldY = (viewY - state.offsetY) / state.scale;
  return { viewX, viewY, worldX, worldY };
}

function setScaleAtPoint(nextScale, clientX, clientY) {
  const newScale = clamp(nextScale, SCALE_MIN, SCALE_MAX);
  if (Math.abs(newScale - state.scale) < 0.0001) return;

  const { viewX, viewY, worldX, worldY } = viewToWorld(clientX, clientY);
  state.scale = newScale;
  state.offsetX = viewX - worldX * newScale;
  state.offsetY = viewY - worldY * newScale;
  render();
}

function centerOnWorldPoint(worldX, worldY) {
  const viewW = elements.canvasViewport.clientWidth;
  const viewH = elements.canvasViewport.clientHeight;
  state.offsetX = viewW / 2 - worldX * state.scale;
  state.offsetY = viewH / 2 - worldY * state.scale;
}

function jumpToDate(date) {
  const dates = getSortedDates();
  const index = dates.indexOf(date);
  if (index < 0) return;
  state.activeTimelineDate = date;
  const targetY = index * SECTION_GAP_Y + 120;
  centerOnWorldPoint(380, targetY);
  render();
}

function timelinePositions() {
  const dates = getSortedDates();
  const railRect = elements.timelineRail.getBoundingClientRect();
  const vertical = railRect.height > railRect.width;
  const padding = 18;

  if (dates.length === 0) return { dates, points: [], vertical };

  const span = vertical ? railRect.height - padding * 2 : railRect.width - padding * 2;
  const points = dates.map((date, index) => {
    const ratio = dates.length === 1 ? 0.5 : index / (dates.length - 1);
    return { date, pos: padding + ratio * span };
  });

  return { dates, points, vertical };
}

function closestTimelinePointFromClient(event) {
  const { points, vertical } = timelinePositions();
  if (points.length === 0) return null;

  const railRect = elements.timelineRail.getBoundingClientRect();
  const value = vertical ? event.clientY - railRect.top : event.clientX - railRect.left;

  let best = points[0];
  let bestDistance = Math.abs(best.pos - value);
  for (const point of points) {
    const distance = Math.abs(point.pos - value);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = point;
    }
  }

  return {
    ...best,
    distance: bestDistance,
    vertical
  };
}

function renderTimeline() {
  const { points, vertical } = timelinePositions();
  elements.timelineMarks.innerHTML = '';

  if (points.length === 0) {
    elements.timelineHandle.style.display = 'none';
    elements.timelineLabel.textContent = '暂无日期';
    return;
  }

  if (!state.activeTimelineDate || !points.some((point) => point.date === state.activeTimelineDate)) {
    state.activeTimelineDate = points[0].date;
  }

  elements.timelineHandle.style.display = 'block';

  points.forEach((point) => {
    const mark = document.createElement('button');
    mark.type = 'button';
    mark.className = `timeline-mark${point.date === state.activeTimelineDate ? ' active' : ''}`;
    if (vertical) {
      mark.style.top = `${point.pos}px`;
      mark.style.left = '50%';
    } else {
      mark.style.left = `${point.pos}px`;
      mark.style.top = '50%';
    }
    mark.addEventListener('click', () => {
      state.activeTimelineDate = point.date;
      jumpToDate(point.date);
    });
    elements.timelineMarks.appendChild(mark);
  });

  const active = points.find((point) => point.date === state.activeTimelineDate) || points[0];
  if (vertical) {
    elements.timelineHandle.style.top = `${active.pos}px`;
    elements.timelineHandle.style.left = '50%';
  } else {
    elements.timelineHandle.style.left = `${active.pos}px`;
    elements.timelineHandle.style.top = '50%';
  }

  elements.timelineLabel.textContent = `当前：${dateLabel(active.date)}`;
}

function matchAsset(asset, query) {
  if (!query) return true;
  const text = [
    asset.name,
    asset.archivedDate,
    ...(asset.keywords || []),
    ...(asset.comments || []).map((comment) => comment.content)
  ]
    .join(' ')
    .toLowerCase();
  return text.includes(query.toLowerCase());
}

function createCard(asset, x, y) {
  const card = document.createElement('article');
  card.className = 'asset-card';
  card.style.left = `${x}px`;
  card.style.top = `${y}px`;

  const tags = (asset.keywords || []).slice(0, 3).map((keyword) => `<span class="tag">${keyword}</span>`).join('');
  const statusLabel = asset.status === 'analyzing'
    ? '分析中...'
    : asset.status === 'failed'
      ? asset.error || '分析失败'
      : asset.status === 'analyzed'
        ? '已分析'
        : '待分析';

  card.innerHTML = `
    <img src="${asset.dataUrl}" alt="${asset.name}" draggable="false" />
    <div class="meta">
      <strong title="${asset.name}">${asset.name}</strong>
      <span class="status ${asset.status === 'failed' ? 'failed' : ''}">${statusLabel}</span>
      <div class="tags">${tags}</div>
      ${asset.status === 'failed' ? '<button class="inline-btn" data-action="retry">Retry</button>' : ''}
    </div>
  `;

  card.addEventListener('click', (event) => {
    const retryButton = event.target.closest('[data-action="retry"]');
    if (retryButton) {
      event.stopPropagation();
      beginAnalysis(asset);
      return;
    }

    state.activeAssetId = asset.id;
    renderFocusOverlay();
  });

  return card;
}

function renderCanvas() {
  layoutAssets();
  renderTimeline();

  const surface = elements.canvasSurface;
  surface.innerHTML = '';

  const query = state.searchQuery.trim();
  const dates = getSortedDates();
  const filtered = state.assets.filter((asset) => matchAsset(asset, query));

  if (!query) {
    dates.forEach((date, index) => {
      const label = document.createElement('div');
      label.className = 'date-section';
      label.style.top = `${index * SECTION_GAP_Y + 18}px`;
      label.textContent = dateLabel(date);
      surface.appendChild(label);
    });
  }

  const assetsToRender = query ? filtered : state.assets;
  assetsToRender.forEach((asset, index) => {
    let x = asset.x;
    let y = asset.y;

    if (query) {
      const col = index % CARDS_PER_ROW;
      const row = Math.floor(index / CARDS_PER_ROW);
      x = 160 + col * (CARD_W + COL_GAP);
      y = 72 + row * (CARD_H + ROW_GAP);
    }

    surface.appendChild(createCard(asset, x, y));
  });

  surface.style.transform = `translate(${state.offsetX}px, ${state.offsetY}px) scale(${state.scale})`;
  updateZoomLabel();
}

function analysisSourceLabel(asset) {
  const meta = asset.analysisMeta;
  if (!meta) {
    return state.analysisMode === 'cloud' ? '云端 API（当前配置）' : '本地词池';
  }

  if (meta.mode !== 'cloud') {
    return '本地词池';
  }

  const sourceName = meta.profileName || providerLabel(meta.provider);
  const model = meta.model ? ` · ${meta.model}` : '';
  return `${sourceName}${model}`;
}

function renderFocusOverlay() {
  const asset = activeAsset();
  if (!asset) {
    elements.focusOverlay.classList.add('hidden');
    elements.focusOverlay.setAttribute('aria-hidden', 'true');
    return;
  }

  elements.focusOverlay.classList.remove('hidden');
  elements.focusOverlay.setAttribute('aria-hidden', 'false');

  elements.focusImage.src = asset.dataUrl;
  elements.focusImage.alt = asset.name;
  elements.focusTitle.textContent = asset.name;

  elements.focusMeta.innerHTML = `
    <span>状态：${asset.status}</span>
    <span>日期：${asset.archivedDate}</span>
    <span>分析来源：${analysisSourceLabel(asset)}</span>
    ${asset.status === 'failed' ? '<button id="focusRetryBtn" class="btn">重试分析</button>' : ''}
  `;

  elements.focusTags.innerHTML = (asset.keywords || [])
    .map((keyword) => `<span class="tag">${keyword}</span>`)
    .join('');

  const commentsHtml = (asset.comments || [])
    .slice()
    .reverse()
    .map(
      (comment) => `
        <div class="comment-item">
          <div>${comment.content}</div>
          <small>${new Date(comment.updatedAt).toLocaleString()}</small>
        </div>
      `
    )
    .join('');

  elements.focusCommentList.innerHTML = commentsHtml || '<span>暂无评论</span>';

  const retryBtn = elements.focusMeta.querySelector('#focusRetryBtn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => beginAnalysis(asset));
  }
}

function closeFocusOverlay() {
  state.activeAssetId = null;
  renderFocusOverlay();
}

async function sha256HexFromBuffer(buffer) {
  if (!window.crypto?.subtle) {
    let hash = 0;
    const view = new Uint8Array(buffer);
    for (const byte of view) hash = (hash * 31 + byte) >>> 0;
    return hash.toString(16).padStart(8, '0');
  }
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function makeLocalKeywords(hash, name) {
  const pools = [
    ['玻璃质感', '拟物图标', '高对比', '柔和阴影', '极简排版', '层级清晰', '高留白', '品牌蓝', '暖灰背景', '科技感'],
    ['#1E88E5→#43A047', '#F06292→#FFB74D', '#00ACC1→#7E57C2', '#FB8C00→#8D6E63', '#3949AB→#26A69A'],
    ['卡片式布局', '轻拟态', '几何构图', '杂志感', '质感渐变', '模块化信息']
  ];
  const seed = parseInt(hash.slice(0, 8), 16);
  const pick = (array, i) => array[(seed + i * 17) % array.length];
  return [
    pick(pools[1], 0),
    pick(pools[0], 1),
    pick(pools[2], 2),
    pick(pools[0], 3),
    name.replace(/\.[a-zA-Z0-9]+$/, '') || '视觉灵感'
  ];
}

function normalizeKeywords(keywords) {
  if (!Array.isArray(keywords)) return [];
  const seen = new Set();
  return keywords
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .filter((item) => {
      const key = item.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}

function extractErrorMessage(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.error === 'string') return payload.error;
  if (typeof payload.message === 'string') return payload.message;
  if (typeof payload.error?.message === 'string') return payload.error.message;
  return '';
}

async function requestModelText({ profile, prompt, imageDataUrl = '' }) {
  const request = buildCloudRequest({
    profile: {
      provider: profile.provider,
      baseUrl: profile.baseUrl,
      model: profile.model,
      apiKey: profile.apiKey ?? profile.apiKeyCipher
    },
    prompt,
    imageDataUrl,
    maxTokens: imageDataUrl ? 280 : 48,
    temperature: imageDataUrl ? 0.2 : 0
  });

  let response;
  try {
    response = await fetch('/api/cloud-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });
  } catch (error) {
    throw new Error(`网络请求失败：${error.message || '请检查本地代理与网络'}`);
  }

  const rawText = await response.text();
  let payload = null;
  try {
    payload = rawText ? JSON.parse(rawText) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail = extractErrorMessage(payload) || rawText.slice(0, 180) || '无错误详情';
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }

  const text = extractProviderText(profile.provider, payload || {});
  if (!text) {
    throw new Error('响应成功但未解析到文本内容');
  }
  return text;
}

async function analyzeWithCloud(asset, profile) {
  const prompt = [
    '你是设计素材分析助手。',
    '请基于图片内容输出 5-8 个中文设计关键词。',
    '必须只返回 JSON 数组字符串，例如 ["关键词1","关键词2","关键词3","关键词4","关键词5"]。',
    '不要返回额外解释。'
  ].join('\n');

  const text = await requestModelText({
    profile,
    prompt,
    imageDataUrl: asset.dataUrl
  });

  const parsed = parseKeywordsFromText(text);
  const normalized = normalizeKeywords(parsed);
  if (normalized.length < 5) {
    throw new Error('模型返回关键词不足 5 个，请更换模型或重试');
  }
  return normalized;
}

async function analyzeLocally(asset, firstAttempt) {
  await new Promise((resolve) => setTimeout(resolve, 700 + Math.floor(Math.random() * 900)));
  const shouldFail = firstAttempt && parseInt(asset.hash.slice(-1), 16) % 5 === 0;
  if (shouldFail) {
    throw new Error('分析超时，请重试');
  }
  return makeLocalKeywords(asset.hash, asset.name);
}

function markFailed(asset, reason) {
  asset.status = 'failed';
  asset.error = reason || '分析失败';
}

async function beginAnalysis(asset) {
  asset.status = 'analyzing';
  asset.error = null;
  const firstAttempt = asset.analysisAttempts === 0;
  asset.analysisAttempts += 1;
  render();

  try {
    let keywords = [];
    if (state.analysisMode === 'cloud') {
      const profile = activeProfile();
      if (!profile) {
        throw new Error('云端模式未选择可用配置，请先到 API 设置中新增并测试配置');
      }
      keywords = await analyzeWithCloud(asset, profile);
      profile.lastUsedAt = nowIso();
      asset.analysisMeta = {
        mode: 'cloud',
        provider: profile.provider,
        profileName: profile.name,
        model: profile.model,
        at: nowIso()
      };
    } else {
      keywords = await analyzeLocally(asset, firstAttempt);
      asset.analysisMeta = {
        mode: 'local',
        provider: 'local',
        profileName: '本地词池',
        model: 'local-pool',
        at: nowIso()
      };
    }

    asset.status = 'analyzed';
    asset.keywords = keywords;
  } catch (error) {
    markFailed(asset, error.message);
  }

  saveState();
  renderSettingsControls();
  render();
}

async function addImageFile(file) {
  if (!file.type.startsWith('image/')) {
    toast('仅支持图片文件。');
    return;
  }
  if (file.size > MAX_IMPORT_BYTES) {
    toast('单张图片不能超过 20MB。');
    return;
  }

  const buffer = await file.arrayBuffer();
  const hash = await sha256HexFromBuffer(buffer);
  const duplicated = state.assets.find((asset) => asset.hash === hash);
  if (duplicated) {
    toast('该素材已存在，已拒绝重复导入。');
    return;
  }

  const dataUrl = await readAsDataURL(file);
  const asset = {
    id: createId(),
    hash,
    name: file.name,
    createdAt: nowIso(),
    archivedDate: today(),
    status: 'pending',
    error: null,
    comments: [],
    keywords: [],
    analysisAttempts: 0,
    dataUrl,
    x: 0,
    y: 0
  };

  state.assets.push(asset);
  layoutAssets();
  saveState();
  render();
  beginAnalysis(asset);
}

function render() {
  renderCanvas();
  renderFocusOverlay();
}

function renderProfileSelect() {
  const select = elements.activeProfileSelect;
  const current = state.activeProfileId;
  select.innerHTML = '';

  if (state.apiProfiles.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '暂无云端配置';
    select.appendChild(option);
    select.value = '';
    return;
  }

  state.apiProfiles.forEach((profile) => {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = `${profile.name} · ${providerLabel(profile.provider)} · ${profile.model}`;
    select.appendChild(option);
  });

  const activeExists = state.apiProfiles.some((profile) => profile.id === current);
  if (!activeExists) {
    state.activeProfileId = state.apiProfiles[0].id;
  }
  select.value = state.activeProfileId || '';
}

function renderSettingsControls() {
  ensureActiveProfileIntegrity();
  elements.analysisMode.value = state.analysisMode;
  renderProfileSelect();

  const hasProfiles = state.apiProfiles.length > 0;
  const cloudEnabled = state.analysisMode === 'cloud';
  elements.activeProfileSelect.disabled = !cloudEnabled || !hasProfiles;

  if (hasProfiles) {
    elements.openApiSettingsBtn.textContent = 'API 设置';
    elements.openApiSettingsBtn.classList.remove('btn-primary');
  } else {
    elements.openApiSettingsBtn.textContent = 'API 设置（未配置）';
    elements.openApiSettingsBtn.classList.add('btn-primary');
  }
}

function setProfileTestState(status, message) {
  state.profileTestState = { status, message };
  elements.profileTestStatus.className = `profile-test-status ${status}`;
  elements.profileTestStatus.textContent = message;
}

function draftFromProfile(profile) {
  return {
    id: profile.id,
    name: profile.name,
    provider: profile.provider,
    baseUrl: profile.baseUrl,
    model: profile.model,
    apiKey: profile.apiKeyCipher
  };
}

function syncProfileFormFromDraft() {
  const draft = normalizeProfileDraft(state.profileDraft);
  elements.profileNameInput.value = draft.name;
  elements.profileProviderInput.value = draft.provider;
  elements.profileUrlInput.value = draft.baseUrl;
  elements.profileModelInput.value = draft.model;
  elements.profileApiKeyInput.value = draft.apiKey;

  const preset = PROFILE_PRESETS[draft.provider];
  elements.profileUrlInput.placeholder = preset.urlPlaceholder;
  elements.profileModelInput.placeholder = preset.modelPlaceholder;
}

function readProfileDraftFromForm() {
  return normalizeProfileDraft({
    id: state.profileDraft.id,
    name: elements.profileNameInput.value,
    provider: elements.profileProviderInput.value,
    baseUrl: elements.profileUrlInput.value,
    model: elements.profileModelInput.value,
    apiKey: elements.profileApiKeyInput.value
  });
}

function canSaveCurrentDraft() {
  const draft = normalizeProfileDraft(state.profileDraft);
  if (!isDraftComplete(draft)) return false;
  return profileSignature(draft) === state.draftVerifiedSignature;
}

function updateProfileActionState() {
  elements.saveProfileBtn.disabled = !canSaveCurrentDraft();
  elements.deleteProfileBtn.disabled = !state.profileDraft.id;
}

function renderProfileList() {
  elements.profileList.innerHTML = '';
  if (state.apiProfiles.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'profile-empty';
    empty.textContent = '还没有已验证配置。点击“新建”，填写后先测试连接再保存。';
    elements.profileList.appendChild(empty);
    return;
  }

  state.apiProfiles.forEach((profile) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `profile-item${profile.id === state.profileDraft.id ? ' active' : ''}`;
    item.innerHTML = `
      <strong>${profile.name}</strong>
      <small>${providerLabel(profile.provider)} · ${profile.model}</small>
      <small>${profile.baseUrl}</small>
      <small>Key: ${profile.apiKeyMasked || maskApiKey(profile.apiKeyCipher)}</small>
    `;
    item.addEventListener('click', () => {
      state.profileDraft = draftFromProfile(profile);
      state.draftVerifiedSignature = profileSignature(state.profileDraft);
      setProfileTestState('success', `已载入已验证配置：${profile.name}`);
      renderApiSettingsModal();
    });
    elements.profileList.appendChild(item);
  });
}

function renderApiSettingsModal() {
  renderProfileList();
  syncProfileFormFromDraft();
  setProfileTestState(state.profileTestState.status, state.profileTestState.message);
  updateProfileActionState();
}

function openApiSettingsModal() {
  if (state.profileDraft.id) {
    const exists = state.apiProfiles.some((profile) => profile.id === state.profileDraft.id);
    if (!exists) {
      state.profileDraft = createEmptyProfileDraft();
      state.draftVerifiedSignature = '';
      setProfileTestState('neutral', '未测试。通过测试后才能保存。');
    }
  } else {
    const profile = activeProfile();
    if (profile) {
      state.profileDraft = draftFromProfile(profile);
      state.draftVerifiedSignature = profileSignature(state.profileDraft);
      setProfileTestState('success', `已载入当前配置：${profile.name}`);
    }
  }

  elements.apiSettingsModal.classList.remove('hidden');
  elements.apiSettingsModal.setAttribute('aria-hidden', 'false');
  renderApiSettingsModal();
}

function closeApiSettingsModal() {
  elements.apiSettingsModal.classList.add('hidden');
  elements.apiSettingsModal.setAttribute('aria-hidden', 'true');
}

function markDraftDirty() {
  state.draftVerifiedSignature = '';
  setProfileTestState('neutral', '参数已变更，请重新测试连接。');
  updateProfileActionState();
}

async function testProfileDraftConnection() {
  state.profileDraft = readProfileDraftFromForm();
  if (!isDraftComplete(state.profileDraft)) {
    setProfileTestState('error', '请先填写完整的名称、Provider、URL、Model 和 API Key。');
    updateProfileActionState();
    return;
  }

  setProfileTestState('neutral', '连接测试中，请稍候...');
  elements.testProfileBtn.disabled = true;

  try {
    const text = await requestModelText({
      profile: state.profileDraft,
      prompt: 'Reply with exactly OK.',
      imageDataUrl: ''
    });
    if (!text.trim()) {
      throw new Error('响应为空');
    }
    state.draftVerifiedSignature = profileSignature(state.profileDraft);
    setProfileTestState('success', `连接成功：${text.trim().slice(0, 80)}`);
  } catch (error) {
    state.draftVerifiedSignature = '';
    setProfileTestState('error', `连接失败：${error.message || '未知错误'}`);
  } finally {
    elements.testProfileBtn.disabled = false;
    updateProfileActionState();
  }
}

function saveProfileDraft() {
  state.profileDraft = readProfileDraftFromForm();
  if (!canSaveCurrentDraft()) {
    toast('请先测试连接并通过，再保存。');
    updateProfileActionState();
    return;
  }

  const draft = normalizeProfileDraft(state.profileDraft);
  const now = nowIso();
  const profileId = draft.id || createId('profile');
  const existing = state.apiProfiles.find((profile) => profile.id === profileId);
  const nextProfile = {
    id: profileId,
    name: draft.name,
    provider: draft.provider,
    baseUrl: draft.baseUrl,
    model: draft.model,
    apiKeyCipher: draft.apiKey,
    apiKeyMasked: maskApiKey(draft.apiKey),
    verifiedAt: existing?.verifiedAt || now,
    lastUsedAt: now
  };

  if (existing) {
    const index = state.apiProfiles.findIndex((profile) => profile.id === profileId);
    state.apiProfiles[index] = nextProfile;
  } else {
    state.apiProfiles.push(nextProfile);
  }

  state.activeProfileId = profileId;
  state.analysisMode = 'cloud';
  state.profileDraft = draftFromProfile(nextProfile);
  state.draftVerifiedSignature = profileSignature(state.profileDraft);
  setProfileTestState('success', `已保存并激活配置：${nextProfile.name}`);

  saveState();
  renderSettingsControls();
  renderApiSettingsModal();
  renderFocusOverlay();
  toast('配置保存成功，已切换到云端 API 模式。');
}

function deleteProfileDraft() {
  const targetId = state.profileDraft.id;
  if (!targetId) return;

  const target = state.apiProfiles.find((profile) => profile.id === targetId);
  state.apiProfiles = state.apiProfiles.filter((profile) => profile.id !== targetId);

  if (state.activeProfileId === targetId) {
    state.activeProfileId = state.apiProfiles[0]?.id ?? null;
    if (!state.activeProfileId) {
      state.analysisMode = 'local';
      toast('当前配置已删除，已自动切回本地词池模式。');
    } else {
      toast('当前配置已删除，已切换到其他可用配置。');
    }
  }

  if (state.apiProfiles.length > 0) {
    const next = state.apiProfiles[0];
    state.profileDraft = draftFromProfile(next);
    state.draftVerifiedSignature = profileSignature(state.profileDraft);
    setProfileTestState('success', `已载入配置：${next.name}`);
  } else {
    state.profileDraft = createEmptyProfileDraft();
    state.draftVerifiedSignature = '';
    setProfileTestState('neutral', '未测试。通过测试后才能保存。');
  }

  saveState();
  renderSettingsControls();
  renderApiSettingsModal();
  renderFocusOverlay();
  if (target) {
    toast(`已删除配置：${target.name}`);
  }
}

function onCanvasPointerDown(event) {
  if (event.target.closest('.asset-card')) return;
  state.drag = {
    x: event.clientX,
    y: event.clientY,
    offsetX: state.offsetX,
    offsetY: state.offsetY
  };
  elements.canvasViewport.style.cursor = 'grabbing';
}

function onWindowPointerMove(event) {
  if (state.drag) {
    const dx = event.clientX - state.drag.x;
    const dy = event.clientY - state.drag.y;
    state.offsetX = state.drag.offsetX + dx;
    state.offsetY = state.drag.offsetY + dy;
    render();
    return;
  }

  if (state.timelineDrag) {
    const point = closestTimelinePointFromClient(event);
    if (!point) return;
    if (point.date !== state.activeTimelineDate && point.distance <= TIMELINE_SNAP_PX) {
      state.activeTimelineDate = point.date;
      jumpToDate(point.date);
    }
  }
}

function onWindowPointerUp() {
  state.drag = null;
  state.timelineDrag = false;
  elements.canvasViewport.style.cursor = 'grab';
  elements.timelineHandle.style.cursor = 'grab';
}

function onCanvasWheel(event) {
  event.preventDefault();
  const factor = event.deltaY < 0 ? 1 + SCALE_STEP : 1 - SCALE_STEP;
  setScaleAtPoint(state.scale * factor, event.clientX, event.clientY);
}

async function onFilesSelected(fileList) {
  const files = [...fileList];
  for (const file of files) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await addImageFile(file);
    } catch (error) {
      toast(`导入失败：${error.message || '未知错误'}`);
    }
  }
}

function setupEvents() {
  elements.fileInput.addEventListener('change', (event) => {
    onFilesSelected(event.target.files);
    event.target.value = '';
  });

  elements.searchInput.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    render();
  });

  elements.analysisMode.addEventListener('change', (event) => {
    const nextMode = event.target.value === 'cloud' ? 'cloud' : 'local';
    state.analysisMode = nextMode;
    if (nextMode === 'cloud' && state.apiProfiles.length === 0) {
      toast('请先在 API 设置中新增并测试可用配置。');
    }
    saveState();
    renderSettingsControls();
    renderFocusOverlay();
  });

  elements.activeProfileSelect.addEventListener('change', (event) => {
    const nextProfileId = event.target.value;
    if (!nextProfileId) {
      state.activeProfileId = null;
      saveState();
      renderSettingsControls();
      return;
    }

    const profile = state.apiProfiles.find((item) => item.id === nextProfileId);
    if (!profile) return;
    state.activeProfileId = profile.id;
    profile.lastUsedAt = nowIso();
    saveState();
    renderSettingsControls();
    renderFocusOverlay();
    toast(`已切换到配置：${profile.name}`);
  });

  elements.openApiSettingsBtn.addEventListener('click', openApiSettingsModal);
  elements.closeApiSettingsBtn.addEventListener('click', closeApiSettingsModal);
  elements.apiSettingsModal.addEventListener('click', (event) => {
    if (event.target instanceof HTMLElement && event.target.dataset.closeModal === '1') {
      closeApiSettingsModal();
    }
  });

  elements.newProfileBtn.addEventListener('click', () => {
    state.profileDraft = createEmptyProfileDraft();
    state.draftVerifiedSignature = '';
    setProfileTestState('neutral', '未测试。通过测试后才能保存。');
    renderApiSettingsModal();
  });

  elements.profileNameInput.addEventListener('input', () => {
    state.profileDraft = readProfileDraftFromForm();
    markDraftDirty();
  });
  elements.profileProviderInput.addEventListener('change', () => {
    state.profileDraft = readProfileDraftFromForm();
    const preset = PROFILE_PRESETS[state.profileDraft.provider];
    if (!elements.profileUrlInput.value.trim()) {
      elements.profileUrlInput.placeholder = preset.urlPlaceholder;
    }
    if (!elements.profileModelInput.value.trim()) {
      elements.profileModelInput.placeholder = preset.modelPlaceholder;
    }
    markDraftDirty();
  });
  elements.profileUrlInput.addEventListener('input', () => {
    state.profileDraft = readProfileDraftFromForm();
    markDraftDirty();
  });
  elements.profileModelInput.addEventListener('input', () => {
    state.profileDraft = readProfileDraftFromForm();
    markDraftDirty();
  });
  elements.profileApiKeyInput.addEventListener('input', () => {
    state.profileDraft = readProfileDraftFromForm();
    markDraftDirty();
  });

  elements.testProfileBtn.addEventListener('click', testProfileDraftConnection);
  elements.saveProfileBtn.addEventListener('click', saveProfileDraft);
  elements.deleteProfileBtn.addEventListener('click', deleteProfileDraft);

  elements.centerBtn.addEventListener('click', () => {
    state.offsetX = 120;
    state.offsetY = 90;
    state.scale = 1;
    render();
  });

  elements.zoomInBtn.addEventListener('click', () => {
    const rect = elements.canvasViewport.getBoundingClientRect();
    setScaleAtPoint(state.scale * (1 + SCALE_STEP), rect.left + rect.width / 2, rect.top + rect.height / 2);
  });

  elements.zoomOutBtn.addEventListener('click', () => {
    const rect = elements.canvasViewport.getBoundingClientRect();
    setScaleAtPoint(state.scale * (1 - SCALE_STEP), rect.left + rect.width / 2, rect.top + rect.height / 2);
  });

  elements.zoomResetBtn.addEventListener('click', () => {
    const rect = elements.canvasViewport.getBoundingClientRect();
    setScaleAtPoint(1, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });

  elements.canvasViewport.addEventListener('pointerdown', onCanvasPointerDown);
  elements.canvasViewport.addEventListener('wheel', onCanvasWheel, { passive: false });
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);

  elements.timelineHandle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    state.timelineDrag = true;
    elements.timelineHandle.style.cursor = 'grabbing';
  });

  elements.timelineRail.addEventListener('pointerdown', (event) => {
    const point = closestTimelinePointFromClient(event);
    if (!point) return;
    state.timelineDrag = true;
    state.activeTimelineDate = point.date;
    jumpToDate(point.date);
  });

  elements.canvasViewport.addEventListener('dragover', (event) => {
    event.preventDefault();
  });

  elements.canvasViewport.addEventListener('drop', (event) => {
    event.preventDefault();
    onFilesSelected(event.dataTransfer.files);
  });

  document.addEventListener('paste', (event) => {
    const files = [];
    for (const item of event.clipboardData.items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      onFilesSelected(files);
    }
  });

  document.addEventListener('keydown', (event) => {
    const isCommandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
    if (isCommandK) {
      event.preventDefault();
      elements.searchInput.focus();
      elements.searchInput.select();
      return;
    }

    if (event.key === 'Escape') {
      closeApiSettingsModal();
      closeFocusOverlay();
    }
  });

  elements.closeFocusBtn.addEventListener('click', closeFocusOverlay);
  elements.focusOverlay.addEventListener('click', (event) => {
    if (event.target instanceof HTMLElement && event.target.dataset.close === '1') {
      closeFocusOverlay();
    }
  });

  elements.focusAddComment.addEventListener('click', () => {
    const asset = activeAsset();
    if (!asset) return;
    const content = elements.focusCommentInput.value.trim();
    if (!content) return;

    asset.comments.push({
      id: createId('comment'),
      content,
      updatedAt: nowIso()
    });
    elements.focusCommentInput.value = '';
    saveState();
    renderFocusOverlay();
  });
}

function bootstrap() {
  loadState();

  setupEvents();
  renderSettingsControls();
  render();
  elements.canvasViewport.style.cursor = 'grab';

  if (state.assets.length > 0) {
    const dates = getSortedDates();
    state.activeTimelineDate = dates[0] ?? null;
  }

  if (state.apiProfiles.length > 0) {
    const profile = activeProfile() || state.apiProfiles[0];
    state.profileDraft = draftFromProfile(profile);
    state.draftVerifiedSignature = profileSignature(state.profileDraft);
  } else {
    state.profileDraft = createEmptyProfileDraft();
  }

  render();
  saveState();

  toast('画布已就绪：拖拽平移、滚轮缩放、流线时间线与多 API 配置切换可用。');
}

bootstrap();
