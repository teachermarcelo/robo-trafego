// Vercel Serverless Function: /api/traffic
// Handles /api/traffic/* and /api/t/:code on Vercel deployments using process.env secrets
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';
const TMP_STORE_PATH = path.resolve('/tmp', 'autoviral-traffic-hub.json');
const ALLOWED_META_OBJECTIVES = new Set([
  'OUTCOME_LEADS',
  'OUTCOME_TRAFFIC',
  'OUTCOME_SALES',
  'OUTCOME_AWARENESS',
  'OUTCOME_ENGAGEMENT',
]);
const ALLOWED_CAPI_EVENTS = new Set(['ViewContent', 'Lead', 'InitiateCheckout', 'Purchase']);
const ALLOWED_CHANNELS = new Set([
  'meta_organic',
  'meta_ads',
  'instagram_reels',
  'google_ads',
  'youtube_shorts',
  'google_seo',
  'external_app',
]);

function sanitizeNumericId(raw) {
  const cleaned = String(raw || '').trim().replace(/^act_/i, '');
  return /^\d{4,32}$/.test(cleaned) ? cleaned : '';
}

function sanitizeShortCode(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    const mappedV4 = lower.slice(7);
    if (net.isIPv4(mappedV4)) return isPrivateIpv4(mappedV4);
  }
  return false;
}

function isPrivateOrLocalHostname(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !h ||
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIPv4(h)) return isPrivateIpv4(h);
  if (net.isIPv6(h)) return isPrivateIpv6(h);
  return false;
}

function sanitizeSafeHttpUrl(raw) {
  try {
    const str = String(raw || '').trim();
    if (!str || str.length > 2048) return null;
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function validatePublicWebhookUrl(raw) {
  const str = String(raw || '').trim();
  if (!str || str.length > 1024) {
    return { ok: false, error: 'Informe uma URL HTTPS válida para o webhook do seu app externo.' };
  }
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    return { ok: false, error: 'Formato de URL inválido.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Por segurança, webhooks externos devem usar protocolo HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Não inclua usuário/senha diretamente na URL do webhook.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(hostname)) {
    return { ok: false, error: 'Endereços locais ou redes privadas não são permitidos para envio externo.' };
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, error: 'Domínio do webhook não pôde ser resolvido.' };
    }
    for (const rec of records) {
      if ((rec.family === 4 && isPrivateIpv4(rec.address)) || (rec.family === 6 && isPrivateIpv6(rec.address))) {
        return { ok: false, error: 'O domínio resolve para um endereço privado/restrito.' };
      }
    }
  } catch {
    return { ok: false, error: 'Não foi possível validar o domínio do webhook via DNS.' };
  }
  return { ok: true, url: parsed.toString() };
}

function sha256Normalized(value) {
  return crypto.createHash('sha256').update(String(value || '').trim().toLowerCase()).digest('hex');
}

function maskEmail(email) {
  const trimmed = String(email || '').trim();
  const at = trimmed.indexOf('@');
  if (at <= 1) return '***';
  return `${trimmed.slice(0, 2)}***${trimmed.slice(at)}`;
}

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 2)}****${digits.slice(-4)}`;
}

function constantTimeTokenMatch(provided, expected) {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getDefaultStore() {
  return {
    settings: {
      adAccountId: sanitizeNumericId(process.env.META_AD_ACCOUNT_ID || ''),
      pixelId: sanitizeNumericId(process.env.META_PIXEL_ID || ''),
      pageId: sanitizeNumericId(process.env.META_PAGE_ID || ''),
      igBusinessId: sanitizeNumericId(process.env.META_IG_BUSINESS_ID || ''),
      googleTagId: '',
      googleConversionLabel: '',
      outboundWebhookUrl: '',
      testEventCode: '',
      autoFireCapiOnClick: true,
    },
    links: [],
    clicks: [],
    leads: [],
    campaigns: [],
    queue: [],
    bridgeLogs: [],
  };
}

function loadStore() {
  try {
    if (fs.existsSync(TMP_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TMP_STORE_PATH, 'utf-8'));
      const defaults = getDefaultStore();
      return {
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        links: Array.isArray(parsed.links) ? parsed.links : [],
        clicks: Array.isArray(parsed.clicks) ? parsed.clicks : [],
        leads: Array.isArray(parsed.leads) ? parsed.leads : [],
        campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        bridgeLogs: Array.isArray(parsed.bridgeLogs) ? parsed.bridgeLogs : [],
      };
    }
  } catch {
    // Fallback to clean store
  }
  return getDefaultStore();
}

let store = loadStore();

function saveStore() {
  try {
    fs.writeFileSync(TMP_STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Ignore read-only errors
  }
}

function getMetaAccessToken() {
  return (process.env.META_ACCESS_TOKEN || '').trim();
}

function getMetaCapiToken() {
  return (process.env.META_CAPI_TOKEN || process.env.META_ACCESS_TOKEN || '').trim();
}

function getBaseOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function isBridgeRequestAuthorized(req) {
  const secret = (process.env.AUTOMATION_WEBHOOK_SECRET || '').trim();
  if (!secret) return true;
  const headerToken = String(req.headers['x-bridge-token'] || '').trim();
  if (headerToken && constantTimeTokenMatch(headerToken, secret)) return true;
  const auth = String(req.headers.authorization || '').trim();
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer && constantTimeTokenMatch(bearer, secret)) return true;
  }
  const origin = String(req.headers.origin || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (origin && host) {
    try {
      if (new URL(origin).host.toLowerCase() === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function appendUtmsToUrl(baseUrl, link) {
  try {
    const u = new URL(baseUrl);
    if (link.utmSource) u.searchParams.set('utm_source', link.utmSource);
    if (link.utmMedium) u.searchParams.set('utm_medium', link.utmMedium);
    if (link.utmCampaign) u.searchParams.set('utm_campaign', link.utmCampaign);
    if (link.utmContent) u.searchParams.set('utm_content', link.utmContent);
    if (link.utmTerm) u.searchParams.set('utm_term', link.utmTerm);
    return u.toString();
  } catch {
    return baseUrl;
  }
}

async function dispatchMetaCapiEvent(params) {
  const capiToken = getMetaCapiToken();
  if (!capiToken || !params.pixelId) {
    return {
      ok: false,
      status: 'not_configured',
      detail: 'Configure META_ACCESS_TOKEN nos Environment Variables e informe o Pixel ID.',
    };
  }
  const userData = {};
  if (params.email) userData.em = [sha256Normalized(params.email)];
  if (params.phone) {
    const cleanPhone = String(params.phone).replace(/\D/g, '');
    if (cleanPhone.length >= 8) userData.ph = [sha256Normalized(cleanPhone)];
  }
  if (params.firstName) userData.fn = [sha256Normalized(params.firstName)];
  if (params.clientIp) userData.client_ip_address = params.clientIp;
  if (params.clientUserAgent) userData.client_user_agent = params.clientUserAgent;

  const payload = {
    data: [
      {
        event_name: params.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        action_source: 'website',
        event_source_url: params.eventSourceUrl,
        user_data: userData,
        custom_data: {
          currency: params.currency || 'BRL',
          value: typeof params.value === 'number' && params.value >= 0 ? params.value : 0,
          content_name: params.contentName || 'Oferta Digital',
        },
      },
    ],
  };
  if (params.testEventCode) {
    payload.test_event_code = String(params.testEventCode).trim().slice(0, 64);
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.pixelId)}/events?access_token=${encodeURIComponent(capiToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    const json = await resp.json();
    if (!resp.ok || json.error) {
      return { ok: false, status: 'failed', detail: json?.error?.message || `HTTP ${resp.status}` };
    }
    return { ok: true, status: 'sent', detail: `events_received: ${json.events_received ?? 1}` };
  } catch (err) {
    return { ok: false, status: 'failed', detail: err?.message || 'Erro ao enviar evento CAPI.' };
  }
}

export default async function handler(req, res) {
  store = loadStore();
  const method = String(req.method || 'GET').toUpperCase();
  const origin = getBaseOrigin(req);
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});

  // 1. Short Link Redirect: /api/t/:code -> /api/traffic?redirectCode=:code
  const redirectCode = req.query?.redirectCode ? sanitizeShortCode(req.query.redirectCode) : '';
  if (redirectCode && method === 'GET') {
    const link = store.links.find((l) => l.code === redirectCode);
    if (!link) return res.status(404).send('Link de campanha não encontrado.');
    const safeDest = sanitizeSafeHttpUrl(link.destinationUrl);
    if (!safeDest) return res.status(400).send('Destino inválido.');

    const ua = String(req.headers['user-agent'] || '');
    const isMobile = /iPhone|iPad|iPod|Android|Mobile/i.test(ua);
    const clientIp = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const dayKey = new Date().toISOString().slice(0, 10);
    const fp = sha256Normalized(`${clientIp}|${ua.slice(0, 120)}|${dayKey}`).slice(0, 20);
    const uniqueHashes = Array.isArray(link.uniqueHashes) ? link.uniqueHashes : [];
    const isUnique = !uniqueHashes.includes(fp);

    link.clicks = (link.clicks || 0) + 1;
    link.lastClickAt = new Date().toISOString();
    if (isUnique) {
      link.uniqueVisitors = (link.uniqueVisitors || 0) + 1;
      uniqueHashes.push(fp);
      link.uniqueHashes = uniqueHashes.slice(-500);
    }

    let referrerHost = 'direto';
    try {
      const ref = String(req.headers.referer || '');
      if (ref) referrerHost = new URL(ref).hostname;
    } catch {
      referrerHost = 'direto';
    }

    const finalTargetUrl = appendUtmsToUrl(safeDest, link);
    let capiDispatched = false;
    let capiStatus;
    const pixelId = store.settings.pixelId || sanitizeNumericId(process.env.META_PIXEL_ID);
    if (store.settings.autoFireCapiOnClick && link.capiEventName !== 'None' && pixelId && getMetaCapiToken()) {
      const capiRes = await dispatchMetaCapiEvent({
        pixelId,
        eventName: link.capiEventName,
        eventSourceUrl: finalTargetUrl,
        eventId: `clk_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        clientIp: clientIp || undefined,
        clientUserAgent: ua || undefined,
        contentName: link.campaignName,
        testEventCode: store.settings.testEventCode || undefined,
      });
      capiDispatched = capiRes.ok;
      capiStatus = capiRes.ok ? 'CAPI OK' : capiRes.detail;
    }

    store.clicks.unshift({
      id: `tclk-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      linkId: link.id,
      code: link.code,
      label: link.label,
      channel: link.channel,
      campaignName: link.campaignName,
      utmSource: link.utmSource,
      utmMedium: link.utmMedium,
      utmCampaign: link.utmCampaign,
      utmContent: link.utmContent,
      device: isMobile ? 'mobile' : 'desktop',
      referrerHost,
      isUnique,
      capiDispatched,
      capiStatus,
      timestamp: new Date().toISOString(),
    });
    store.clicks = store.clicks.slice(0, 1000);
    saveStore();
    return res.redirect(302, finalTargetUrl);
  }

  // Extract sub-route from ?route=... or req.url
  const rawRoute = Array.isArray(req.query?.route)
    ? req.query.route.join('/')
    : String(req.query?.route || '').replace(/^\/+|\/+$/g, '');
  const route = rawRoute || String(req.url || '').split('?')[0].replace(/^\/api\/traffic\/?/, '').replace(/\/+$/, '');

  // GET /api/traffic/state
  if (route === 'state' && method === 'GET') {
    return res.json({
      success: true,
      baseOrigin: origin,
      metaEnvStatus: {
        hasMetaAccessToken: Boolean(getMetaAccessToken()),
        hasCapiToken: Boolean(getMetaCapiToken()),
        hasWebhookSecret: Boolean((process.env.AUTOMATION_WEBHOOK_SECRET || '').trim()),
        envDefaults: {
          adAccountId: sanitizeNumericId(process.env.META_AD_ACCOUNT_ID),
          pixelId: sanitizeNumericId(process.env.META_PIXEL_ID),
          pageId: sanitizeNumericId(process.env.META_PAGE_ID),
          igBusinessId: sanitizeNumericId(process.env.META_IG_BUSINESS_ID),
        },
      },
      settings: store.settings,
      links: store.links.map(({ uniqueHashes: _h, ...rest }) => ({
        ...rest,
        shortUrl: `${origin}/api/t/${rest.code}`,
      })),
      clicks: store.clicks.slice(0, 120),
      leads: store.leads.slice(0, 100),
      campaigns: store.campaigns.slice(0, 80),
      queue: store.queue.slice(0, 100),
      bridgeLogs: store.bridgeLogs.slice(0, 60),
    });
  }

  // PUT /api/traffic/settings
  if (route === 'settings' && method === 'PUT') {
    const nextWebhook = String(body.outboundWebhookUrl || '').trim();
    if (nextWebhook) {
      const check = await validatePublicWebhookUrl(nextWebhook);
      if (!check.ok) return res.status(400).json({ success: false, error: check.error });
    }
    const rawTag = String(body.googleTagId || '').trim().toUpperCase();
    const validGoogleTag = !rawTag || /^(AW|G|GT)-[A-Z0-9-]{4,24}$/.test(rawTag) ? rawTag : store.settings.googleTagId;
    store.settings = {
      adAccountId: body.adAccountId !== undefined ? sanitizeNumericId(body.adAccountId) : store.settings.adAccountId,
      pixelId: body.pixelId !== undefined ? sanitizeNumericId(body.pixelId) : store.settings.pixelId,
      pageId: body.pageId !== undefined ? sanitizeNumericId(body.pageId) : store.settings.pageId,
      igBusinessId: body.igBusinessId !== undefined ? sanitizeNumericId(body.igBusinessId) : store.settings.igBusinessId,
      googleTagId: validGoogleTag,
      googleConversionLabel: String(body.googleConversionLabel || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
      outboundWebhookUrl: nextWebhook,
      testEventCode: String(body.testEventCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
      autoFireCapiOnClick:
        typeof body.autoFireCapiOnClick === 'boolean' ? body.autoFireCapiOnClick : store.settings.autoFireCapiOnClick,
    };
    saveStore();
    return res.json({ success: true, settings: store.settings });
  }

  // POST /api/traffic/meta/verify
  if (route === 'meta/verify' && method === 'POST') {
    const token = getMetaAccessToken();
    if (!token) {
      return res.json({
        success: false,
        connected: false,
        needsEnvSecret: true,
        error: 'META_ACCESS_TOKEN ainda não está ativo neste deploy. Adicione nas Environment Variables da Vercel e faça Redeploy.',
      });
    }
    const adAccountId = sanitizeNumericId(body.adAccountId) || store.settings.adAccountId || sanitizeNumericId(process.env.META_AD_ACCOUNT_ID);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const meResp = await fetch(`${META_GRAPH_BASE}/me?fields=id,name&access_token=${encodeURIComponent(token)}`, { signal: controller.signal });
      const meJson = await meResp.json();
      if (!meResp.ok || meJson.error) {
        clearTimeout(timer);
        return res.json({ success: false, connected: false, error: meJson?.error?.message || 'Token recusado pela Meta.' });
      }
      let pages = [];
      try {
        const pagesResp = await fetch(
          `${META_GRAPH_BASE}/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=20&access_token=${encodeURIComponent(token)}`,
          { signal: controller.signal }
        );
        const pagesJson = await pagesResp.json();
        if (Array.isArray(pagesJson.data)) {
          pages = pagesJson.data.map((p) => ({
            id: String(p.id),
            name: String(p.name || 'Página'),
            igBusinessId: p.instagram_business_account?.id ? String(p.instagram_business_account.id) : undefined,
          }));
        }
      } catch {
        // Optional
      }
      let adAccount = null;
      if (adAccountId) {
        try {
          const accResp = await fetch(
            `${META_GRAPH_BASE}/act_${adAccountId}?fields=id,name,account_status,currency,amount_spent&access_token=${encodeURIComponent(token)}`,
            { signal: controller.signal }
          );
          const accJson = await accResp.json();
          if (!accJson.error) {
            adAccount = {
              id: accJson.id,
              name: accJson.name,
              status: accJson.account_status === 1 ? 'ACTIVE' : `STATUS_${accJson.account_status}`,
              currency: accJson.currency || 'BRL',
              amountSpent: accJson.amount_spent ? Number(accJson.amount_spent) / 100 : 0,
            };
          }
        } catch {
          // Optional
        }
      }
      clearTimeout(timer);
      return res.json({ success: true, connected: true, user: { id: meJson.id, name: meJson.name }, pages, adAccount });
    } catch (err) {
      clearTimeout(timer);
      return res.status(502).json({ success: false, connected: false, error: err?.message || 'Erro de rede na Meta API.' });
    }
  }

  async function resolvePageAccessToken(pageId, token, signal) {
    try {
      const r = await fetch(
        `${META_GRAPH_BASE}/${pageId}?fields=access_token&access_token=${encodeURIComponent(token)}`,
        signal ? { signal } : undefined
      );
      const j = await r.json();
      if (j && typeof j.access_token === 'string' && j.access_token.trim().length > 20) {
        return j.access_token.trim();
      }
    } catch {
      // Fallback
    }
    return token;
  }

  // POST /api/traffic/meta/live-monitor
  if (route === 'meta/live-monitor' && method === 'POST') {
    const token = getMetaAccessToken();
    if (!token) return res.json({ success: false, error: 'META_ACCESS_TOKEN não configurado neste servidor.' });
    const adAccountId = sanitizeNumericId(body.adAccountId) || store.settings.adAccountId || sanitizeNumericId(process.env.META_AD_ACCOUNT_ID);
    const pageId = sanitizeNumericId(body.pageId) || store.settings.pageId || sanitizeNumericId(process.env.META_PAGE_ID);
    const igBusinessId = sanitizeNumericId(body.igBusinessId) || store.settings.igBusinessId || sanitizeNumericId(process.env.META_IG_BUSINESS_ID);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    try {
      const fetchJson = async (url) => {
        const r = await fetch(url, { signal: controller.signal });
        return r.json();
      };
      const pageToken = pageId ? await resolvePageAccessToken(pageId, token, controller.signal) : token;

      const [campRes, fbRes, fbSchedRes, igRes] = await Promise.allSettled([
        adAccountId
          ? fetchJson(`${META_GRAPH_BASE}/act_${adAccountId}/campaigns?fields=id,name,status,effective_status,objective,created_time,insights.date_preset(last_7d){impressions,reach,clicks,spend}&limit=12&access_token=${encodeURIComponent(token)}`)
          : Promise.resolve({ data: [] }),
        pageId
          ? fetchJson(`${META_GRAPH_BASE}/${pageId}/posts?fields=id,message,full_picture,permalink_url,created_time&limit=6&access_token=${encodeURIComponent(pageToken)}`)
          : Promise.resolve({ data: [] }),
        pageId
          ? fetchJson(`${META_GRAPH_BASE}/${pageId}/scheduled_posts?fields=id,message,full_picture,scheduled_publish_time,created_time&limit=8&access_token=${encodeURIComponent(pageToken)}`)
          : Promise.resolve({ data: [] }),
        igBusinessId
          ? fetchJson(`${META_GRAPH_BASE}/${igBusinessId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=${encodeURIComponent(token)}`)
          : Promise.resolve({ data: [] }),
      ]);
      clearTimeout(timer);

      const warnings = {};
      if (campRes.status === 'fulfilled' && campRes.value?.error?.message) warnings.ads = String(campRes.value.error.message).slice(0, 200);
      if (fbRes.status === 'fulfilled' && fbRes.value?.error?.message) warnings.facebook = String(fbRes.value.error.message).slice(0, 200);
      if (igRes.status === 'fulfilled' && igRes.value?.error?.message) warnings.instagram = String(igRes.value.error.message).slice(0, 200);

      const liveCampaigns =
        campRes.status === 'fulfilled' && Array.isArray(campRes.value?.data)
          ? campRes.value.data.map((c) => {
              const ins = Array.isArray(c.insights?.data) && c.insights.data[0] ? c.insights.data[0] : null;
              return {
                id: String(c.id),
                name: String(c.name || 'Campanha'),
                status: String(c.status || 'UNKNOWN'),
                effectiveStatus: String(c.effective_status || c.status || 'UNKNOWN'),
                objective: String(c.objective || ''),
                impressions: Number(ins?.impressions || 0),
                reach: Number(ins?.reach || 0),
                clicks: Number(ins?.clicks || 0),
                spend: Number(ins?.spend || 0),
                createdTime: String(c.created_time || ''),
              };
            })
          : [];

      const facebookPosts =
        fbRes.status === 'fulfilled' && Array.isArray(fbRes.value?.data)
          ? fbRes.value.data.map((p) => ({
              id: String(p.id),
              message: String(p.message || '').slice(0, 500),
              imageUrl: sanitizeSafeHttpUrl(p.full_picture) || undefined,
              permalink: sanitizeSafeHttpUrl(p.permalink_url) || undefined,
              createdTime: String(p.created_time || ''),
            }))
          : [];

      const scheduledFacebookPosts =
        fbSchedRes.status === 'fulfilled' && Array.isArray(fbSchedRes.value?.data)
          ? fbSchedRes.value.data.map((p) => ({
              id: String(p.id),
              message: String(p.message || '').slice(0, 500),
              imageUrl: sanitizeSafeHttpUrl(p.full_picture) || undefined,
              scheduledTime: p.scheduled_publish_time
                ? new Date(Number(p.scheduled_publish_time) * 1000).toISOString()
                : String(p.created_time || ''),
            }))
          : [];

      const instagramPosts =
        igRes.status === 'fulfilled' && Array.isArray(igRes.value?.data)
          ? igRes.value.data.map((m) => ({
              id: String(m.id),
              caption: String(m.caption || '').slice(0, 500),
              mediaType: String(m.media_type || 'IMAGE'),
              imageUrl: sanitizeSafeHttpUrl(m.thumbnail_url || m.media_url) || undefined,
              permalink: sanitizeSafeHttpUrl(m.permalink) || undefined,
              timestamp: String(m.timestamp || ''),
            }))
          : [];

      return res.json({
        success: true,
        adAccountId,
        adsManagerUrl: adAccountId ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${adAccountId}` : undefined,
        liveCampaigns,
        facebookPosts,
        scheduledFacebookPosts,
        instagramPosts,
        warnings,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      clearTimeout(timer);
      return res.status(502).json({ success: false, error: err?.message || 'Erro ao consultar Meta ao vivo.' });
    }
  }

  // POST /api/traffic/meta/campaigns
  if (route === 'meta/campaigns' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 140);
    if (!name) return res.status(400).json({ success: false, error: 'Informe o nome da campanha.' });
    const platform = body.platform === 'google_ads' || body.platform === 'organic_multi' ? body.platform : 'meta_api';
    const objective = ALLOWED_META_OBJECTIVES.has(String(body.objective)) ? String(body.objective) : 'OUTCOME_LEADS';
    const destinationUrl = sanitizeSafeHttpUrl(body.destinationUrl);
    if (!destinationUrl) return res.status(400).json({ success: false, error: 'Informe uma URL de destino/presell válida (https://...).' });

    const countryCodes = Array.isArray(body.countryCodes)
      ? body.countryCodes.map((c) => String(c || '').trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 15)
      : ['BR'];
    if (countryCodes.length === 0) countryCodes.push('BR');
    const ageMin = Math.min(65, Math.max(18, Number(body.ageMin) || 24));
    const ageMax = Math.min(65, Math.max(ageMin, Number(body.ageMax) || 54));
    const dailyBudgetBrl = Math.min(50000, Math.max(6, Number(body.dailyBudgetBrl) || 20));
    const interests = Array.isArray(body.interests) ? body.interests.map((x) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 20) : [];

    let metaCampaignId;
    let metaAdSetId;
    let metaWarning;
    let status = platform === 'google_ads' ? 'exported_google' : platform === 'organic_multi' ? 'published_organic' : 'draft';

    if (body.publishToMeta === true && platform === 'meta_api') {
      const token = getMetaAccessToken();
      const adAccountId = sanitizeNumericId(body.adAccountId) || store.settings.adAccountId || sanitizeNumericId(process.env.META_AD_ACCOUNT_ID);
      if (!token || !adAccountId) {
        metaWarning = 'Salva localmente. Configure META_ACCESS_TOKEN e informe o Ad Account ID para criar na Meta Marketing API.';
      } else {
        const campParams = new URLSearchParams({
          name,
          objective,
          status: 'PAUSED',
          special_ad_categories: JSON.stringify([]),
          access_token: token,
        });
        const campResp = await fetch(`${META_GRAPH_BASE}/act_${adAccountId}/campaigns`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: campParams.toString(),
        });
        const campJson = await campResp.json();
        if (!campResp.ok || campJson.error) {
          metaWarning = `Salva localmente, mas a Meta API retornou: ${campJson?.error?.message || `HTTP ${campResp.status}`}`;
        } else {
          metaCampaignId = String(campJson.id);
          status = 'paused_in_meta';
          const optimizationGoal =
            objective === 'OUTCOME_TRAFFIC' ? 'LANDING_PAGE_VIEWS' : objective === 'OUTCOME_AWARENESS' ? 'REACH' : 'OFFSITE_CONVERSIONS';
          const adSetParams = new URLSearchParams({
            name: `${name} - Conjunto Principal`,
            campaign_id: metaCampaignId,
            daily_budget: String(Math.round(dailyBudgetBrl * 100)),
            billing_event: 'IMPRESSIONS',
            optimization_goal: optimizationGoal,
            bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
            targeting: JSON.stringify({ geo_locations: { countries: countryCodes }, age_min: ageMin, age_max: ageMax }),
            status: 'PAUSED',
            access_token: token,
          });
          const activePixel = sanitizeNumericId(body.pixelId) || store.settings.pixelId || sanitizeNumericId(process.env.META_PIXEL_ID);
          if (activePixel && optimizationGoal === 'OFFSITE_CONVERSIONS') {
            adSetParams.set('promoted_object', JSON.stringify({ pixel_id: activePixel, custom_event_type: objective === 'OUTCOME_SALES' ? 'PURCHASE' : 'LEAD' }));
          }
          const adSetResp = await fetch(`${META_GRAPH_BASE}/act_${adAccountId}/adsets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: adSetParams.toString(),
          });
          const adSetJson = await adSetResp.json();
          if (!adSetResp.ok || adSetJson.error) {
            metaWarning = `Campanha criada (ID ${metaCampaignId}), mas o Conjunto precisou de ajuste: ${adSetJson?.error?.message || `HTTP ${adSetResp.status}`}`;
          } else {
            metaAdSetId = String(adSetJson.id);
          }
        }
      }
    }

    const newCampaign = {
      id: `tcamp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      platform,
      objective,
      countryCodes,
      ageMin,
      ageMax,
      dailyBudgetBrl,
      interests,
      headline: String(body.headline || '').trim().slice(0, 160),
      primaryText: String(body.primaryText || '').trim().slice(0, 2200),
      callToAction: String(body.callToAction || 'LEARN_MORE').trim().slice(0, 40),
      destinationUrl,
      trackedShortUrl: sanitizeSafeHttpUrl(body.trackedShortUrl) || undefined,
      metaCampaignId,
      metaAdSetId,
      status,
      createdAt: new Date().toISOString(),
    };
    store.campaigns.unshift(newCampaign);
    store.campaigns = store.campaigns.slice(0, 100);
    saveStore();
    return res.json({ success: true, campaign: newCampaign, metaWarning });
  }

  // DELETE /api/traffic/meta/campaigns/:id
  if (route.startsWith('meta/campaigns/') && method === 'DELETE') {
    const id = route.slice('meta/campaigns/'.length);
    store.campaigns = store.campaigns.filter((c) => c.id !== id);
    saveStore();
    return res.json({ success: true });
  }

  // POST /api/traffic/meta/publish-organic
  if (route === 'meta/publish-organic' && method === 'POST') {
    const token = getMetaAccessToken();
    if (!token) return res.status(400).json({ success: false, error: 'META_ACCESS_TOKEN não configurado neste servidor.' });
    const target = body.target === 'instagram_business' ? 'instagram_business' : 'facebook_page';
    const message = String(body.message || '').trim().slice(0, 2200);
    const linkUrl = sanitizeSafeHttpUrl(body.linkUrl);
    const imageUrl = sanitizeSafeHttpUrl(body.imageUrl);
    const rawSchedule = body.scheduledPublishTime;
    if (!message) return res.status(400).json({ success: false, error: 'Escreva o texto da publicação.' });

    if (target === 'facebook_page') {
      const pageId = sanitizeNumericId(body.pageId) || store.settings.pageId || sanitizeNumericId(process.env.META_PAGE_ID);
      if (!pageId) return res.status(400).json({ success: false, error: 'Informe o Facebook Page ID.' });
      const pageToken = await resolvePageAccessToken(pageId, token);

      let scheduledUnix = null;
      if (rawSchedule) {
        const parsedMs = typeof rawSchedule === 'number' ? rawSchedule * 1000 : Date.parse(String(rawSchedule));
        if (!Number.isFinite(parsedMs)) return res.status(400).json({ success: false, error: 'Data/hora de agendamento inválida.' });
        const nowSec = Math.floor(Date.now() / 1000);
        const targetSec = Math.floor(parsedMs / 1000);
        if (targetSec < nowSec + 660) return res.status(400).json({ success: false, error: 'A Meta exige agendar pelo menos 11 minutos no futuro.' });
        if (targetSec > nowSec + 29 * 86400) return res.status(400).json({ success: false, error: 'O agendamento gratuito na Meta aceita até 29 dias no futuro.' });
        scheduledUnix = targetSec;
      }

      let endpoint = `${META_GRAPH_BASE}/${pageId}/feed`;
      const params = new URLSearchParams({ access_token: pageToken });
      if (imageUrl) {
        endpoint = `${META_GRAPH_BASE}/${pageId}/photos`;
        const captionWithLink = linkUrl && !message.includes(linkUrl) ? `${message}\n\n👉 Acesse aqui: ${linkUrl}` : message;
        params.set('url', imageUrl);
        params.set('caption', captionWithLink.slice(0, 2200));
      } else {
        params.set('message', message);
        if (linkUrl) params.set('link', linkUrl);
      }
      if (scheduledUnix) {
        params.set('published', 'false');
        params.set('scheduled_publish_time', String(scheduledUnix));
      }

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) return res.status(400).json({ success: false, error: json?.error?.message || `HTTP ${resp.status}` });
      const createdId = String(json.post_id || json.id || '');
      const permalink = !scheduledUnix && createdId.includes('_') ? `https://www.facebook.com/${createdId}` : `https://www.facebook.com/${pageId}`;
      return res.json({
        success: true,
        target,
        postId: createdId,
        withPhoto: Boolean(imageUrl),
        scheduled: Boolean(scheduledUnix),
        scheduledFor: scheduledUnix ? new Date(scheduledUnix * 1000).toISOString() : undefined,
        permalink,
      });
    } else {
      const igId = sanitizeNumericId(body.igBusinessId) || store.settings.igBusinessId || sanitizeNumericId(process.env.META_IG_BUSINESS_ID);
      if (!igId) return res.status(400).json({ success: false, error: 'Informe o Instagram Business ID.' });
      if (!imageUrl) return res.status(400).json({ success: false, error: 'A API do Instagram exige uma URL pública HTTPS da imagem.' });
      const captionFinal = linkUrl && !message.includes(linkUrl) ? `${message}\n\n🔗 Link: ${linkUrl}` : message;
      const cResp = await fetch(`${META_GRAPH_BASE}/${igId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ image_url: imageUrl, caption: captionFinal.slice(0, 2200), access_token: token }).toString(),
      });
      const cJson = await cResp.json();
      if (!cResp.ok || cJson.error || !cJson.id) return res.status(400).json({ success: false, error: cJson?.error?.message || 'Erro ao criar mídia IG.' });
      const pResp = await fetch(`${META_GRAPH_BASE}/${igId}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: String(cJson.id), access_token: token }).toString(),
      });
      const pJson = await pResp.json();
      if (!pResp.ok || pJson.error) return res.status(400).json({ success: false, error: pJson?.error?.message || 'Erro ao publicar IG.' });
      return res.json({ success: true, target, postId: pJson.id, withPhoto: true, scheduled: false });
    }
  }

  // POST /api/traffic/links
  if (route === 'links' && method === 'POST') {
    const destinationUrl = sanitizeSafeHttpUrl(body.destinationUrl);
    if (!destinationUrl) return res.status(400).json({ success: false, error: 'Informe uma URL pública válida (https://...).' });
    const label = String(body.label || body.campaignName || 'Link Rastreado').trim().slice(0, 100);
    const campaignName = String(body.campaignName || label).trim().slice(0, 120);
    const channel = ALLOWED_CHANNELS.has(String(body.channel)) ? String(body.channel) : 'meta_organic';
    let code = sanitizeShortCode(body.customCode);
    if (!code || code.length < 2) code = `${sanitizeShortCode(campaignName).slice(0, 12) || 'go'}-${crypto.randomBytes(3).toString('hex')}`;
    if (store.links.some((l) => l.code === code)) code = `${code.slice(0, 38)}-${crypto.randomBytes(2).toString('hex')}`;
    const capiRaw = String(body.capiEventName || 'ViewContent');
    const capiEventName = capiRaw === 'None' || ALLOWED_CAPI_EVENTS.has(capiRaw) ? capiRaw : 'ViewContent';

    const newLink = {
      id: `tlink-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      code,
      label,
      destinationUrl,
      channel,
      campaignName,
      utmSource: String(body.utmSource || channel).trim().slice(0, 64),
      utmMedium: String(body.utmMedium || (channel.includes('ads') ? 'cpc' : 'organic')).trim().slice(0, 64),
      utmCampaign: sanitizeShortCode(body.utmCampaign || campaignName) || 'campanha',
      utmContent: sanitizeShortCode(body.utmContent || label) || 'criativo-01',
      utmTerm: String(body.utmTerm || '').trim().slice(0, 64),
      capiEventName,
      clicks: 0,
      uniqueVisitors: 0,
      uniqueHashes: [],
      createdAt: new Date().toISOString(),
    };
    store.links.unshift(newLink);
    store.links = store.links.slice(0, 300);
    saveStore();
    const { uniqueHashes: _h, ...publicLink } = newLink;
    return res.json({ success: true, link: { ...publicLink, shortUrl: `${origin}/api/t/${newLink.code}` } });
  }

  // DELETE /api/traffic/links/:id
  if (route.startsWith('links/') && method === 'DELETE') {
    const id = route.slice('links/'.length);
    store.links = store.links.filter((l) => l.id !== id);
    saveStore();
    return res.json({ success: true });
  }

  // POST /api/traffic/capi/event
  if (route === 'capi/event' && method === 'POST') {
    const eventName = ALLOWED_CAPI_EVENTS.has(String(body.eventName)) ? String(body.eventName) : 'Lead';
    const name = String(body.name || 'Lead Capturado').trim().slice(0, 120);
    const email = String(body.email || '').trim().slice(0, 160);
    const phone = String(body.phone || '').trim().slice(0, 40);
    const campaignName = String(body.campaignName || 'Campanha Principal').trim().slice(0, 120);
    const sourceChannel = String(body.sourceChannel || 'meta_organic').trim().slice(0, 60);
    const value = Math.max(0, Number(body.value) || 0);
    const currency = /^[A-Z]{3}$/.test(String(body.currency || 'BRL').toUpperCase()) ? String(body.currency || 'BRL').toUpperCase() : 'BRL';
    const eventSourceUrl = sanitizeSafeHttpUrl(body.eventSourceUrl) || origin;
    const eventId = `av_${eventName.toLowerCase()}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const pixelId = sanitizeNumericId(body.pixelId) || store.settings.pixelId || sanitizeNumericId(process.env.META_PIXEL_ID);

    const capiResult = await dispatchMetaCapiEvent({
      pixelId,
      eventName,
      eventSourceUrl,
      eventId,
      email: email || undefined,
      phone: phone || undefined,
      firstName: name.split(' ')[0] || undefined,
      value,
      currency,
      contentName: campaignName,
      testEventCode: String(body.testEventCode || store.settings.testEventCode || '').trim() || undefined,
    });

    const leadRecord = {
      id: `tlead-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      emailMasked: email ? maskEmail(email) : undefined,
      phoneMasked: phone ? maskPhone(phone) : undefined,
      sourceChannel,
      campaignName,
      eventName,
      value,
      currency,
      capiStatus: capiResult.status,
      capiEventId: eventId,
      capiError: capiResult.ok ? undefined : capiResult.detail,
      createdAt: new Date().toISOString(),
    };
    store.leads.unshift(leadRecord);
    store.leads = store.leads.slice(0, 200);
    saveStore();
    return res.json({ success: true, lead: leadRecord, capi: capiResult });
  }

  // POST /api/traffic/organic-pack
  if (route === 'organic-pack' && method === 'POST') {
    const productName = String(body.productName || 'Material Digital').trim().slice(0, 140);
    const niche = String(body.niche || 'Produtos Digitais').trim().slice(0, 100);
    const audience = String(body.audience || 'Público interessado').trim().slice(0, 140);
    const priceText = String(body.priceText || 'R$ 19,90').trim().slice(0, 40);
    const language = ['pt', 'en', 'es'].includes(String(body.language)) ? String(body.language) : 'pt';
    const trackedUrl = sanitizeSafeHttpUrl(body.trackedUrl) || 'https://seusite.com/presell';

    const pack =
      language === 'en'
        ? {
            reelsHook: `Save hours every week with ${productName} — see what is inside in 15 seconds`,
            reelsCaption: `Built for ${audience} in ${niche}. Ready to use immediately (${priceText}). Full preview: ${trackedUrl}`,
            facebookDiscoveryPost: `Practical resource for ${audience}:\n\nWe organized ${productName} for ${niche} (${priceText}).\n\nSee the full preview here: ${trackedUrl}`,
            youtubeShortsTitle: `${productName} — Guide for ${niche}`.slice(0, 70),
            youtubeShortsDescription: `Discover ${productName} for ${audience}.\nFull preview: ${trackedUrl}`,
            googleSeoTitle: `${productName} | Instant Digital Download`.slice(0, 60),
            googleSeoSnippet: `Ready-to-use ${niche} resource for ${audience}. Instant access (${priceText}).`,
            hashtags: ['#digitalproducts', '#printables', '#productivity', '#learningresources', '#instantdownload'],
            googleAdsKeywords: [`${productName.toLowerCase()}`, `${niche.toLowerCase()} pdf`, `${niche.toLowerCase()} templates`, `printable ${niche.toLowerCase()}`, `best ${niche.toLowerCase()} pack`],
            googleAdsHeadlines: [`${productName}`.slice(0, 30), 'Ready-to-Use Digital Pack', 'Instant PDF Access Today', `Built for ${audience}`.slice(0, 30), 'Save Hours Every Week', `Only ${priceText} Today`.slice(0, 30)],
            googleAdsDescriptions: [`Get ${productName} with instant download. Practical ${niche} material ready to use.`.slice(0, 90), `Designed for ${audience}. Organized digital material starting at ${priceText}.`.slice(0, 90), 'See full preview before ordering. Fast checkout and immediate delivery via link.'],
          }
        : language === 'es'
        ? {
            reelsHook: `Ahorra horas cada semana con ${productName} — mira lo que incluye en 15 segundos`,
            reelsCaption: `Creado para ${audience} en ${niche}. Listo para usar (${priceText}). Ver vista previa: ${trackedUrl}`,
            facebookDiscoveryPost: `Recurso práctico para ${audience}:\n\nReunimos ${productName} para ${niche} (${priceText}).\n\nVer detalles aquí: ${trackedUrl}`,
            youtubeShortsTitle: `${productName} — Material de ${niche}`.slice(0, 70),
            youtubeShortsDescription: `Conoce ${productName} para ${audience}.\nAcceso aquí: ${trackedUrl}`,
            googleSeoTitle: `${productName} | Descarga Digital Inmediata`.slice(0, 60),
            googleSeoSnippet: `Material práctico de ${niche} para ${audience}. Descarga inmediata (${priceText}).`,
            hashtags: ['#recursosdigitales', '#imprimibles', '#productividad', '#materialpractico', '#descargainmediata'],
            googleAdsKeywords: [`${productName.toLowerCase()}`, `${niche.toLowerCase()} pdf`, `plantillas ${niche.toLowerCase()}`, `material ${niche.toLowerCase()}`, `kit ${niche.toLowerCase()}`],
            googleAdsHeadlines: [`${productName}`.slice(0, 30), 'Pack Digital Listo en PDF', 'Acceso Inmediato Hoy', `Ideal para ${audience}`.slice(0, 30), 'Ahorra Horas de Trabajo', `Solo ${priceText} Hoy`.slice(0, 30)],
            googleAdsDescriptions: [`Obtén ${productName} con descarga inmediata. Material práctico de ${niche}.`.slice(0, 90), `Pensado para ${audience}. Archivos organizados listos desde ${priceText}.`.slice(0, 90), 'Mira la vista previa completa y accede al instante desde celular o computadora.'],
          }
        : {
            reelsHook: `Economize horas toda semana com ${productName} — veja por dentro em 15 segundos`,
            reelsCaption: `Material prático pensado para ${audience} em ${niche}. Pronto para baixar e usar na hora (${priceText}).\n\nVeja a prévia completa: ${trackedUrl}`,
            facebookDiscoveryPost: `Recurso pronto para quem atua em ${niche}:\n\nOrganizamos ${productName} para ${audience} economizar tempo e aplicar no mesmo dia (${priceText}).\n\nVeja a prévia aqui: ${trackedUrl}`,
            youtubeShortsTitle: `${productName} — Material Pronto de ${niche}`.slice(0, 70),
            youtubeShortsDescription: `Veja por dentro o ${productName}, feito para ${audience}.\nAcesse a prévia: ${trackedUrl}`,
            googleSeoTitle: `${productName} | Download Digital Imediato`.slice(0, 60),
            googleSeoSnippet: `Conheça ${productName}: material digital completo de ${niche} para ${audience} (${priceText}).`,
            hashtags: ['#produtodigital', '#materialpronto', '#pdfparaimprimir', '#produtividade', '#acesseolink'],
            googleAdsKeywords: [`${productName.toLowerCase()}`, `${niche.toLowerCase()} pdf pronto`, `material ${niche.toLowerCase()}`, `kit ${niche.toLowerCase()}`, `${niche.toLowerCase()} download`],
            googleAdsHeadlines: [`${productName}`.slice(0, 30), 'Material Pronto em PDF', 'Acesso Imediato Agora', `Feito para ${audience}`.slice(0, 30), 'Economize Horas por Semana', `Apenas ${priceText} Hoje`.slice(0, 30)],
            googleAdsDescriptions: [`Baixe ${productName} com acesso imediato. Material prático de ${niche} pronto para uso.`.slice(0, 90), `Organizado para ${audience}. Economize tempo no dia a dia por apenas ${priceText}.`.slice(0, 90), 'Veja a prévia completa antes de adquirir. Entrega digital instantânea no celular ou PC.'],
          };
    return res.json({ success: true, generatedByAi: false, pack });
  }

  // Bridge queue GET / POST / DELETE
  if (route === 'bridge/queue' && method === 'GET') {
    if (!isBridgeRequestAuthorized(req)) return res.status(401).json({ success: false, error: 'Token X-Bridge-Token inválido.' });
    const statusFilter = String(req.query?.status || '').trim();
    const items = statusFilter ? store.queue.filter((q) => q.status === statusFilter) : store.queue;
    return res.json({ success: true, count: items.length, items });
  }

  if (route === 'bridge/queue' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 140);
    const caption = String(body.caption || '').trim().slice(0, 2200);
    const trackedUrl = sanitizeSafeHttpUrl(body.trackedUrl);
    if (!title || !caption) return res.status(400).json({ success: false, error: 'Informe título e legenda.' });
    if (!trackedUrl) return res.status(400).json({ success: false, error: 'Informe um link rastreado válido.' });
    const item = {
      id: `qitem-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      title,
      channel: String(body.channel || 'multi_channel'),
      hook: String(body.hook || '').trim().slice(0, 240),
      caption,
      hashtags: Array.isArray(body.hashtags) ? body.hashtags.map((h) => String(h || '').trim().slice(0, 40)).filter(Boolean).slice(0, 15) : [],
      trackedUrl,
      mediaUrl: sanitizeSafeHttpUrl(body.mediaUrl) || undefined,
      campaignName: String(body.campaignName || title).trim().slice(0, 120),
      status: 'queued',
      createdAt: new Date().toISOString(),
    };
    store.queue.unshift(item);
    store.queue = store.queue.slice(0, 150);
    saveStore();
    return res.json({ success: true, item });
  }

  if (route.startsWith('bridge/queue/') && method === 'DELETE') {
    const id = route.slice('bridge/queue/'.length);
    store.queue = store.queue.filter((q) => q.id !== id);
    saveStore();
    return res.json({ success: true });
  }

  // POST /api/traffic/bridge/send
  if (route === 'bridge/send' && method === 'POST') {
    const targetRaw = String(body.webhookUrl || store.settings.outboundWebhookUrl || '').trim();
    const validation = await validatePublicWebhookUrl(targetRaw);
    if (!validation.ok) return res.status(400).json({ success: false, error: validation.error });
    const isTest = body.isTest === true;
    const itemId = String(body.itemId || '').trim();
    let itemsToSend = [];
    if (!isTest) {
      if (itemId) {
        const found = store.queue.find((q) => q.id === itemId);
        if (!found) return res.status(404).json({ success: false, error: 'Item da fila não encontrado.' });
        itemsToSend = [found];
      } else {
        itemsToSend = store.queue.filter((q) => q.status === 'queued').slice(0, 10);
        if (itemsToSend.length === 0) return res.status(400).json({ success: false, error: 'Nenhum item pendente na fila.' });
      }
    }
    const payload = {
      event: isTest ? 'autoviral.bridge.test' : 'autoviral.content.dispatch',
      sentAt: new Date().toISOString(),
      inboundCallbackUrl: `${origin}/api/traffic/bridge/inbound`,
      items: isTest
        ? [{ id: 'test-ping', title: 'Teste de Conexão AutoViral -> App Externo', channel: 'multi_channel', caption: 'Conexão validada.', trackedUrl: `${origin}/api/traffic/state` }]
        : itemsToSend,
    };
    const bodyJson = JSON.stringify(payload);
    const headers = { 'Content-Type': 'application/json', 'User-Agent': 'AutoViral-TrafficHub-Bridge/1.0' };
    const secret = (process.env.AUTOMATION_WEBHOOK_SECRET || '').trim();
    if (secret) headers['X-AutoViral-Signature'] = `sha256=${crypto.createHmac('sha256', secret).update(bodyJson).digest('hex')}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let httpStatus = 0;
    let ok = false;
    let summary = '';
    try {
      const resp = await fetch(validation.url, { method: 'POST', headers, body: bodyJson, redirect: 'error', signal: controller.signal });
      httpStatus = resp.status;
      ok = resp.ok;
      summary = ok ? `${isTest ? 'Teste' : `${itemsToSend.length} item(ns)`} enviado(s) com HTTP ${resp.status}.` : `Webhook retornou HTTP ${resp.status}.`;
    } catch (err) {
      summary = err?.message || 'Falha de conexão com webhook externo.';
    } finally {
      clearTimeout(timer);
    }

    if (!isTest) {
      const now = new Date().toISOString();
      for (const sent of itemsToSend) {
        const targetItem = store.queue.find((q) => q.id === sent.id);
        if (targetItem) {
          targetItem.status = ok ? 'dispatched' : 'failed';
          targetItem.dispatchedAt = now;
        }
      }
    }
    store.bridgeLogs.unshift({
      id: `blog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      direction: 'outbound',
      endpoint: new URL(validation.url).hostname,
      status: ok ? 'success' : 'error',
      httpStatus: httpStatus || undefined,
      summary,
      timestamp: new Date().toISOString(),
    });
    store.bridgeLogs = store.bridgeLogs.slice(0, 80);
    saveStore();
    return res.status(ok ? 200 : 502).json({ success: ok, httpStatus, summary });
  }

  // POST /api/traffic/bridge/inbound
  if (route === 'bridge/inbound' && method === 'POST') {
    if (!isBridgeRequestAuthorized(req)) return res.status(401).json({ success: false, error: 'Token X-Bridge-Token inválido.' });
    const eventType = String(body.event || 'post_published').trim().slice(0, 60);
    const queueItemId = String(body.queueItemId || '').trim();
    const externalPostUrl = sanitizeSafeHttpUrl(body.postUrl) || undefined;
    if (queueItemId) {
      const item = store.queue.find((q) => q.id === queueItemId);
      if (item) {
        item.status = 'published';
        if (externalPostUrl) item.externalPostUrl = externalPostUrl;
      }
    }
    store.bridgeLogs.unshift({
      id: `blog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      direction: 'inbound',
      endpoint: '/api/traffic/bridge/inbound',
      status: 'success',
      httpStatus: 200,
      summary: `Evento "${eventType}" recebido.`,
      timestamp: new Date().toISOString(),
    });
    store.bridgeLogs = store.bridgeLogs.slice(0, 80);
    saveStore();
    return res.json({ success: true, received: true });
  }

  return res.status(404).json({ success: false, error: `Rota /api/traffic/${route} não encontrada.` });
}
