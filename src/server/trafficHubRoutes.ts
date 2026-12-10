import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';

export interface TrafficHubSettings {
  adAccountId: string;
  pixelId: string;
  pageId: string;
  igBusinessId: string;
  googleTagId: string;
  googleConversionLabel: string;
  outboundWebhookUrl: string;
  testEventCode: string;
  autoFireCapiOnClick: boolean;
}

export interface TrackedCampaignLink {
  id: string;
  code: string;
  label: string;
  destinationUrl: string;
  channel:
    | 'meta_organic'
    | 'meta_ads'
    | 'instagram_reels'
    | 'google_ads'
    | 'youtube_shorts'
    | 'google_seo'
    | 'external_app';
  campaignName: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
  capiEventName: 'ViewContent' | 'Lead' | 'InitiateCheckout' | 'None';
  clicks: number;
  uniqueVisitors: number;
  uniqueHashes: string[];
  createdAt: string;
  lastClickAt?: string;
}

export interface TrackedClickRecord {
  id: string;
  linkId: string;
  code: string;
  label: string;
  channel: string;
  campaignName: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  device: 'mobile' | 'desktop';
  referrerHost: string;
  isUnique: boolean;
  capiDispatched: boolean;
  capiStatus?: string;
  timestamp: string;
}

export interface CapturedTrafficLead {
  id: string;
  name: string;
  emailMasked?: string;
  phoneMasked?: string;
  sourceChannel: string;
  campaignName: string;
  eventName: 'Lead' | 'InitiateCheckout' | 'Purchase' | 'ViewContent';
  value: number;
  currency: string;
  capiStatus: 'sent' | 'not_configured' | 'failed';
  capiEventId: string;
  capiError?: string;
  createdAt: string;
}

export interface SavedTrafficCampaign {
  id: string;
  name: string;
  platform: 'meta_api' | 'google_ads' | 'organic_multi';
  objective: string;
  countryCodes: string[];
  ageMin: number;
  ageMax: number;
  dailyBudgetBrl: number;
  interests: string[];
  headline: string;
  primaryText: string;
  callToAction: string;
  destinationUrl: string;
  trackedShortUrl?: string;
  metaCampaignId?: string;
  metaAdSetId?: string;
  status: 'draft' | 'paused_in_meta' | 'published_organic' | 'exported_google';
  googleKeywords?: string[];
  googleHeadlines?: string[];
  googleDescriptions?: string[];
  createdAt: string;
}

export interface AutomationBridgeItem {
  id: string;
  title: string;
  channel: 'facebook_page' | 'instagram_reels' | 'youtube_shorts' | 'google_business' | 'multi_channel';
  hook: string;
  caption: string;
  hashtags: string[];
  trackedUrl: string;
  mediaUrl?: string;
  campaignName: string;
  status: 'queued' | 'dispatched' | 'published' | 'failed';
  externalPostUrl?: string;
  dispatchedAt?: string;
  createdAt: string;
}

export interface BridgeDispatchLog {
  id: string;
  direction: 'outbound' | 'inbound';
  endpoint: string;
  status: 'success' | 'error';
  httpStatus?: number;
  summary: string;
  timestamp: string;
}

interface TrafficHubStore {
  settings: TrafficHubSettings;
  links: TrackedCampaignLink[];
  clicks: TrackedClickRecord[];
  leads: CapturedTrafficLead[];
  campaigns: SavedTrafficCampaign[];
  queue: AutomationBridgeItem[];
  bridgeLogs: BridgeDispatchLog[];
}

export interface TrafficHubDeps {
  getGeminiClient: () => GoogleGenAI | null;
  onRecordMainTrackingEvent?: (evt: {
    campaignId: string;
    campaignTitle: string;
    niche: string;
    type: 'click' | 'checkout_click' | 'conversion';
    source:
      | 'instagram'
      | 'facebook_groups'
      | 'google_organic'
      | 'meta_ads'
      | 'youtube_comments'
      | 'whatsapp';
    device: 'mobile' | 'desktop';
    adCreativeName?: string;
    utmContent?: string;
    amount?: number;
  }) => void;
}

const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';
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

// Confined local store path inside workspace /data directory
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'traffic-hub.json');

function getDefaultStore(): TrafficHubStore {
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

function loadStore(): TrafficHubStore {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      return getDefaultStore();
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<TrafficHubStore>;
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
  } catch (err) {
    console.warn('[TrafficHub] Could not read persisted store, initializing fresh store:', err);
  }
  return getDefaultStore();
}

let store: TrafficHubStore = loadStore();

function saveStore(): void {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[TrafficHub] Failed to persist store:', err);
  }
}

function sanitizeNumericId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^act_/i, '');
  return /^\d{4,32}$/.test(cleaned) ? cleaned : '';
}

function sanitizeShortCode(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned;
}

function sanitizeSafeHttpUrl(raw: unknown): string | null {
  try {
    const str = String(raw || '').trim();
    if (!str || str.length > 2048) return null;
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLocalHostname(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // link-local
  }
  if (lower.startsWith('::ffff:')) {
    const mappedV4 = lower.slice(7);
    if (net.isIPv4(mappedV4)) return isPrivateIpv4(mappedV4);
  }
  return false;
}

function isPrivateOrLocalHostname(host: string): boolean {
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

async function validatePublicWebhookUrl(raw: unknown): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const str = String(raw || '').trim();
  if (!str || str.length > 1024) {
    return { ok: false, error: 'Informe uma URL HTTPS válida para o webhook do seu app externo.' };
  }
  let parsed: URL;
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

function sha256Normalized(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 1) return '***';
  return `${trimmed.slice(0, 2)}***${trimmed.slice(at)}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 2)}****${digits.slice(-4)}`;
}

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getBaseOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function getMetaAccessToken(): string {
  return (process.env.META_ACCESS_TOKEN || '').trim();
}

function getMetaCapiToken(): string {
  return (process.env.META_CAPI_TOKEN || process.env.META_ACCESS_TOKEN || '').trim();
}

function getActiveAdAccountId(bodyId?: unknown): string {
  return sanitizeNumericId(bodyId) || store.settings.adAccountId || sanitizeNumericId(process.env.META_AD_ACCOUNT_ID);
}

function getActivePixelId(bodyId?: unknown): string {
  return sanitizeNumericId(bodyId) || store.settings.pixelId || sanitizeNumericId(process.env.META_PIXEL_ID);
}

function getActivePageId(bodyId?: unknown): string {
  return sanitizeNumericId(bodyId) || store.settings.pageId || sanitizeNumericId(process.env.META_PAGE_ID);
}

function getActiveIgBusinessId(bodyId?: unknown): string {
  return sanitizeNumericId(bodyId) || store.settings.igBusinessId || sanitizeNumericId(process.env.META_IG_BUSINESS_ID);
}

async function dispatchMetaCapiEvent(params: {
  pixelId: string;
  eventName: 'ViewContent' | 'Lead' | 'InitiateCheckout' | 'Purchase';
  eventSourceUrl: string;
  eventId: string;
  clientIp?: string;
  clientUserAgent?: string;
  email?: string;
  phone?: string;
  firstName?: string;
  value?: number;
  currency?: string;
  contentName?: string;
  testEventCode?: string;
}): Promise<{ ok: boolean; status: 'sent' | 'not_configured' | 'failed'; detail?: string }> {
  const capiToken = getMetaCapiToken();
  if (!capiToken || !params.pixelId) {
    return {
      ok: false,
      status: 'not_configured',
      detail: 'Configure META_ACCESS_TOKEN (ou META_CAPI_TOKEN) nos Secrets e informe o Pixel ID.',
    };
  }

  const userData: Record<string, unknown> = {};
  if (params.email) userData.em = [sha256Normalized(params.email)];
  if (params.phone) {
    const cleanPhone = params.phone.replace(/\D/g, '');
    if (cleanPhone.length >= 8) userData.ph = [sha256Normalized(cleanPhone)];
  }
  if (params.firstName) userData.fn = [sha256Normalized(params.firstName)];
  if (params.clientIp) userData.client_ip_address = params.clientIp;
  if (params.clientUserAgent) userData.client_user_agent = params.clientUserAgent;

  const payload: Record<string, unknown> = {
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
    payload.test_event_code = params.testEventCode.trim().slice(0, 64);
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
    const json = (await resp.json()) as any;
    if (!resp.ok || json.error) {
      return {
        ok: false,
        status: 'failed',
        detail: json?.error?.message || `HTTP ${resp.status}`,
      };
    }
    return {
      ok: true,
      status: 'sent',
      detail: `events_received: ${json.events_received ?? 1}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 'failed',
      detail: err?.message || 'Erro de rede ao enviar evento CAPI para a Meta.',
    };
  }
}

function appendUtmsToUrl(baseUrl: string, link: TrackedCampaignLink): string {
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

function isBridgeRequestAuthorized(req: Request): boolean {
  const secret = (process.env.AUTOMATION_WEBHOOK_SECRET || '').trim();
  if (!secret) return true;
  const headerToken = String(req.headers['x-bridge-token'] || '').trim();
  if (headerToken && constantTimeTokenMatch(headerToken, secret)) {
    return true;
  }
  const auth = String(req.headers.authorization || '').trim();
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer && constantTimeTokenMatch(bearer, secret)) {
      return true;
    }
  }
  // Allow exact same-origin UI fetch inside the dashboard itself
  const origin = String(req.headers.origin || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host.toLowerCase() === host) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function registerTrafficHubRoutes(app: Express, deps: TrafficHubDeps): void {
  // 1. Hub State & Server Env Capability Flags (never returns secrets)
  app.get('/api/traffic/state', (req, res) => {
    const origin = getBaseOrigin(req);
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
  });

  // 2. Save Non-Secret Traffic Hub Settings (IDs, Google Tag, Outbound Webhook URL)
  app.put('/api/traffic/settings', async (req, res) => {
    try {
      const body = req.body || {};
      const nextWebhook = String(body.outboundWebhookUrl || '').trim();
      if (nextWebhook) {
        const check = await validatePublicWebhookUrl(nextWebhook);
        if (!check.ok) {
          return res.status(400).json({ success: false, error: check.error });
        }
      }

      const rawTag = String(body.googleTagId || '').trim().toUpperCase();
      const validGoogleTag = !rawTag || /^(AW|G|GT)-[A-Z0-9-]{4,24}$/.test(rawTag) ? rawTag : store.settings.googleTagId;

      store.settings = {
        adAccountId: body.adAccountId !== undefined ? sanitizeNumericId(body.adAccountId) : store.settings.adAccountId,
        pixelId: body.pixelId !== undefined ? sanitizeNumericId(body.pixelId) : store.settings.pixelId,
        pageId: body.pageId !== undefined ? sanitizeNumericId(body.pageId) : store.settings.pageId,
        igBusinessId: body.igBusinessId !== undefined ? sanitizeNumericId(body.igBusinessId) : store.settings.igBusinessId,
        googleTagId: validGoogleTag,
        googleConversionLabel: String(body.googleConversionLabel || '')
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64),
        outboundWebhookUrl: nextWebhook,
        testEventCode: String(body.testEventCode || '')
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64),
        autoFireCapiOnClick:
          typeof body.autoFireCapiOnClick === 'boolean' ? body.autoFireCapiOnClick : store.settings.autoFireCapiOnClick,
      };
      saveStore();
      return res.json({ success: true, settings: store.settings });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao salvar configurações.' });
    }
  });

  // 3. Verify Official Meta API v21.0 Credentials (Server-side token only)
  app.post('/api/traffic/meta/verify', async (req, res) => {
    const token = getMetaAccessToken();
    if (!token) {
      return res.json({
        success: false,
        connected: false,
        needsEnvSecret: true,
        error: 'META_ACCESS_TOKEN ainda não foi configurado nos Secrets do servidor.',
      });
    }

    const adAccountId = getActiveAdAccountId(req.body?.adAccountId);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const meResp = await fetch(
        `${META_GRAPH_BASE}/me?fields=id,name&access_token=${encodeURIComponent(token)}`,
        { signal: controller.signal }
      );
      const meJson = (await meResp.json()) as any;
      if (!meResp.ok || meJson.error) {
        clearTimeout(timer);
        return res.json({
          success: false,
          connected: false,
          error: meJson?.error?.message || 'Token da Meta recusado pela Graph API.',
        });
      }

      // Fetch connected Facebook Pages + Instagram Business Accounts
      let pages: Array<{ id: string; name: string; igBusinessId?: string }> = [];
      try {
        const pagesResp = await fetch(
          `${META_GRAPH_BASE}/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=20&access_token=${encodeURIComponent(token)}`,
          { signal: controller.signal }
        );
        const pagesJson = (await pagesResp.json()) as any;
        if (Array.isArray(pagesJson.data)) {
          pages = pagesJson.data.map((p: any) => ({
            id: String(p.id),
            name: String(p.name || 'Página'),
            igBusinessId: p.instagram_business_account?.id ? String(p.instagram_business_account.id) : undefined,
          }));
        }
      } catch {
        // Optional permission
      }

      // Fetch Ad Account details if ID provided
      let adAccount: any = null;
      if (adAccountId) {
        try {
          const accResp = await fetch(
            `${META_GRAPH_BASE}/act_${adAccountId}?fields=id,name,account_status,currency,amount_spent&access_token=${encodeURIComponent(token)}`,
            { signal: controller.signal }
          );
          const accJson = (await accResp.json()) as any;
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
      return res.json({
        success: true,
        connected: true,
        user: { id: meJson.id, name: meJson.name },
        pages,
        adAccount,
      });
    } catch (err: any) {
      clearTimeout(timer);
      return res.status(502).json({
        success: false,
        connected: false,
        error: err?.message || 'Falha ao comunicar com graph.facebook.com.',
      });
    }
  });

  // Helper: Resolve Facebook Page Access Token from System User / User token
  async function resolvePageAccessToken(pageId: string, token: string, signal?: AbortSignal): Promise<string> {
    try {
      const r = await fetch(
        `${META_GRAPH_BASE}/${pageId}?fields=access_token&access_token=${encodeURIComponent(token)}`,
        signal ? { signal } : undefined
      );
      const j = (await r.json()) as any;
      if (j && typeof j.access_token === 'string' && j.access_token.trim().length > 20) {
        return j.access_token.trim();
      }
    } catch {
      // Fallback to main token
    }
    return token;
  }

  // 3B. Live Monitor: Real Campaigns Delivery + Published & Scheduled Facebook Page & Instagram Posts
  app.post('/api/traffic/meta/live-monitor', async (req, res) => {
    const token = getMetaAccessToken();
    if (!token) {
      return res.json({
        success: false,
        error: 'META_ACCESS_TOKEN não configurado nos Secrets do servidor.',
      });
    }

    const adAccountId = getActiveAdAccountId(req.body?.adAccountId);
    const pageId = getActivePageId(req.body?.pageId);
    const igBusinessId = getActiveIgBusinessId(req.body?.igBusinessId);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);

    try {
      const fetchJson = async (url: string) => {
        const r = await fetch(url, { signal: controller.signal });
        return r.json() as Promise<any>;
      };

      const pageToken = pageId ? await resolvePageAccessToken(pageId, token, controller.signal) : token;

      const [campRes, fbRes, fbSchedRes, igRes] = await Promise.allSettled([
        adAccountId
          ? fetchJson(
              `${META_GRAPH_BASE}/act_${adAccountId}/campaigns?fields=id,name,status,effective_status,objective,created_time,insights.date_preset(last_7d){impressions,reach,clicks,spend}&limit=12&access_token=${encodeURIComponent(token)}`
            )
          : Promise.resolve({ data: [] }),
        pageId
          ? fetchJson(
              `${META_GRAPH_BASE}/${pageId}/posts?fields=id,message,full_picture,permalink_url,created_time&limit=6&access_token=${encodeURIComponent(pageToken)}`
            )
          : Promise.resolve({ data: [] }),
        pageId
          ? fetchJson(
              `${META_GRAPH_BASE}/${pageId}/scheduled_posts?fields=id,message,full_picture,scheduled_publish_time,created_time&limit=8&access_token=${encodeURIComponent(pageToken)}`
            )
          : Promise.resolve({ data: [] }),
        igBusinessId
          ? fetchJson(
              `${META_GRAPH_BASE}/${igBusinessId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=6&access_token=${encodeURIComponent(token)}`
            )
          : Promise.resolve({ data: [] }),
      ]);

      clearTimeout(timer);

      const warnings: { ads?: string; facebook?: string; instagram?: string } = {};
      if (campRes.status === 'fulfilled' && campRes.value?.error?.message) {
        warnings.ads = String(campRes.value.error.message).slice(0, 200);
      }
      if (fbRes.status === 'fulfilled' && fbRes.value?.error?.message) {
        warnings.facebook = String(fbRes.value.error.message).slice(0, 200);
      }
      if (igRes.status === 'fulfilled' && igRes.value?.error?.message) {
        warnings.instagram = String(igRes.value.error.message).slice(0, 200);
      }

      const liveCampaigns =
        campRes.status === 'fulfilled' && Array.isArray(campRes.value?.data)
          ? campRes.value.data.map((c: any) => {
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
          ? fbRes.value.data.map((p: any) => ({
              id: String(p.id),
              message: String(p.message || '').slice(0, 500),
              imageUrl: sanitizeSafeHttpUrl(p.full_picture) || undefined,
              permalink: sanitizeSafeHttpUrl(p.permalink_url) || undefined,
              createdTime: String(p.created_time || ''),
            }))
          : [];

      const scheduledFacebookPosts =
        fbSchedRes.status === 'fulfilled' && Array.isArray(fbSchedRes.value?.data)
          ? fbSchedRes.value.data.map((p: any) => ({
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
          ? igRes.value.data.map((m: any) => ({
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
    } catch (err: any) {
      clearTimeout(timer);
      return res.status(502).json({
        success: false,
        error: err?.message || 'Erro ao consultar publicações e campanhas na Meta API.',
      });
    }
  });

  // 4. Create Complete Campaign (Saves Blueprint + Optionally Creates Real PAUSED Campaign & AdSet in Meta Marketing API)
  app.post('/api/traffic/meta/campaigns', async (req, res) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim().slice(0, 140);
      if (!name) {
        return res.status(400).json({ success: false, error: 'Informe o nome da campanha.' });
      }
      const platform: SavedTrafficCampaign['platform'] =
        body.platform === 'google_ads' || body.platform === 'organic_multi' ? body.platform : 'meta_api';
      const objective = ALLOWED_META_OBJECTIVES.has(String(body.objective))
        ? String(body.objective)
        : 'OUTCOME_LEADS';
      const destinationUrl = sanitizeSafeHttpUrl(body.destinationUrl);
      if (!destinationUrl) {
        return res.status(400).json({
          success: false,
          error: 'Informe uma URL de destino/presell válida (https://...).',
        });
      }

      const rawCountries: string[] = Array.isArray(body.countryCodes)
        ? body.countryCodes
            .map((c: unknown) => String(c || '').trim().toUpperCase())
            .filter((c: string) => /^[A-Z]{2}$/.test(c))
        : ['BR'];
      const countryCodes = rawCountries.length > 0 ? rawCountries.slice(0, 15) : ['BR'];
      const ageMin = Math.min(65, Math.max(18, Number(body.ageMin) || 24));
      const ageMax = Math.min(65, Math.max(ageMin, Number(body.ageMax) || 54));
      const dailyBudgetBrl = Math.min(50000, Math.max(6, Number(body.dailyBudgetBrl) || 20));
      const interests: string[] = Array.isArray(body.interests)
        ? body.interests.map((x: unknown) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 20)
        : [];

      const headline = String(body.headline || '').trim().slice(0, 160);
      const primaryText = String(body.primaryText || '').trim().slice(0, 2200);
      const callToAction = String(body.callToAction || 'LEARN_MORE').trim().slice(0, 40);
      const trackedShortUrl = sanitizeSafeHttpUrl(body.trackedShortUrl) || undefined;

      let metaCampaignId: string | undefined;
      let metaAdSetId: string | undefined;
      let metaWarning: string | undefined;
      let status: SavedTrafficCampaign['status'] =
        platform === 'google_ads' ? 'exported_google' : platform === 'organic_multi' ? 'published_organic' : 'draft';

      if (body.publishToMeta === true && platform === 'meta_api') {
        const token = getMetaAccessToken();
        const adAccountId = getActiveAdAccountId(body.adAccountId);
        if (!token || !adAccountId) {
          metaWarning =
            'Campanha salva localmente como rascunho. Para criar direto na Meta Marketing API, configure META_ACCESS_TOKEN nos Secrets e informe o Ad Account ID.';
        } else {
          // Step A: Create official PAUSED Campaign in Meta Marketing API v21.0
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
          const campJson = (await campResp.json()) as any;
          if (!campResp.ok || campJson.error) {
            metaWarning = `Salva localmente, mas a Meta API retornou: ${campJson?.error?.message || `HTTP ${campResp.status}`}`;
          } else {
            metaCampaignId = String(campJson.id);
            status = 'paused_in_meta';

            // Step B: Create official PAUSED AdSet linked to that Campaign
            const optimizationGoal =
              objective === 'OUTCOME_TRAFFIC'
                ? 'LANDING_PAGE_VIEWS'
                : objective === 'OUTCOME_AWARENESS'
                ? 'REACH'
                : 'OFFSITE_CONVERSIONS';
            const targeting = {
              geo_locations: { countries: countryCodes },
              age_min: ageMin,
              age_max: ageMax,
            };
            const adSetParams = new URLSearchParams({
              name: `${name} - Conjunto Principal`,
              campaign_id: metaCampaignId,
              daily_budget: String(Math.round(dailyBudgetBrl * 100)),
              billing_event: 'IMPRESSIONS',
              optimization_goal: optimizationGoal,
              bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
              targeting: JSON.stringify(targeting),
              status: 'PAUSED',
              access_token: token,
            });
            const activePixel = getActivePixelId(body.pixelId);
            if (activePixel && optimizationGoal === 'OFFSITE_CONVERSIONS') {
              adSetParams.set(
                'promoted_object',
                JSON.stringify({
                  pixel_id: activePixel,
                  custom_event_type: objective === 'OUTCOME_SALES' ? 'PURCHASE' : 'LEAD',
                })
              );
            }
            const adSetResp = await fetch(`${META_GRAPH_BASE}/act_${adAccountId}/adsets`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: adSetParams.toString(),
            });
            const adSetJson = (await adSetResp.json()) as any;
            if (!adSetResp.ok || adSetJson.error) {
              metaWarning = `Campanha criada (ID ${metaCampaignId}), mas o Conjunto precisou de ajuste na Meta: ${adSetJson?.error?.message || `HTTP ${adSetResp.status}`}`;
            } else {
              metaAdSetId = String(adSetJson.id);
            }
          }
        }
      }

      const newCampaign: SavedTrafficCampaign = {
        id: `tcamp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        name,
        platform,
        objective,
        countryCodes,
        ageMin,
        ageMax,
        dailyBudgetBrl,
        interests,
        headline,
        primaryText,
        callToAction,
        destinationUrl,
        trackedShortUrl,
        metaCampaignId,
        metaAdSetId,
        status,
        googleKeywords: Array.isArray(body.googleKeywords)
          ? body.googleKeywords.map((x: unknown) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 30)
          : undefined,
        googleHeadlines: Array.isArray(body.googleHeadlines)
          ? body.googleHeadlines.map((x: unknown) => String(x || '').trim().slice(0, 30)).filter(Boolean).slice(0, 15)
          : undefined,
        googleDescriptions: Array.isArray(body.googleDescriptions)
          ? body.googleDescriptions.map((x: unknown) => String(x || '').trim().slice(0, 90)).filter(Boolean).slice(0, 4)
          : undefined,
        createdAt: new Date().toISOString(),
      };

      store.campaigns.unshift(newCampaign);
      if (store.campaigns.length > 100) store.campaigns = store.campaigns.slice(0, 100);
      saveStore();

      return res.json({
        success: true,
        campaign: newCampaign,
        metaWarning,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao criar campanha.' });
    }
  });

  app.delete('/api/traffic/meta/campaigns/:id', (req, res) => {
    const id = String(req.params.id || '');
    store.campaigns = store.campaigns.filter((c) => c.id !== id);
    saveStore();
    return res.json({ success: true });
  });

  // 5. Official Organic Publishing & Free Native Scheduling via Meta Graph API (Facebook Page / Instagram Business)
  app.post('/api/traffic/meta/publish-organic', async (req, res) => {
    try {
      const token = getMetaAccessToken();
      if (!token) {
        return res.status(400).json({
          success: false,
          error: 'Configure META_ACCESS_TOKEN nos Secrets do servidor para publicar diretamente via Graph API oficial.',
        });
      }
      const target = req.body?.target === 'instagram_business' ? 'instagram_business' : 'facebook_page';
      const message = String(req.body?.message || '').trim().slice(0, 2200);
      const linkUrl = sanitizeSafeHttpUrl(req.body?.linkUrl);
      const imageUrl = sanitizeSafeHttpUrl(req.body?.imageUrl);
      const rawSchedule = req.body?.scheduledPublishTime;

      if (!message) {
        return res.status(400).json({ success: false, error: 'Escreva o texto da publicação orgânica.' });
      }

      if (target === 'facebook_page') {
        const pageId = getActivePageId(req.body?.pageId);
        if (!pageId) {
          return res.status(400).json({ success: false, error: 'Informe o Facebook Page ID nas configurações.' });
        }
        const pageToken = await resolvePageAccessToken(pageId, token);

        let scheduledUnix: number | null = null;
        if (rawSchedule) {
          const parsedMs = typeof rawSchedule === 'number' ? rawSchedule * 1000 : Date.parse(String(rawSchedule));
          if (!Number.isFinite(parsedMs)) {
            return res.status(400).json({ success: false, error: 'Data/hora de agendamento inválida.' });
          }
          const nowSec = Math.floor(Date.now() / 1000);
          const targetSec = Math.floor(parsedMs / 1000);
          if (targetSec < nowSec + 660) {
            return res.status(400).json({
              success: false,
              error: 'A Meta exige agendar pelo menos 11 minutos no futuro.',
            });
          }
          if (targetSec > nowSec + 29 * 86400) {
            return res.status(400).json({
              success: false,
              error: 'O agendamento gratuito na Meta aceita até 29 dias no futuro.',
            });
          }
          scheduledUnix = targetSec;
        }

        let endpoint = `${META_GRAPH_BASE}/${pageId}/feed`;
        const params = new URLSearchParams({ access_token: pageToken });

        if (imageUrl) {
          endpoint = `${META_GRAPH_BASE}/${pageId}/photos`;
          const captionWithLink =
            linkUrl && !message.includes(linkUrl) ? `${message}\n\n👉 Acesse aqui: ${linkUrl}` : message;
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
        const json = (await resp.json()) as any;
        if (!resp.ok || json.error) {
          return res.status(400).json({
            success: false,
            error: json?.error?.message || `Meta Page API retornou HTTP ${resp.status}`,
          });
        }
        const createdId = String(json.post_id || json.id || '');
        const permalink =
          !scheduledUnix && createdId.includes('_')
            ? `https://www.facebook.com/${createdId}`
            : `https://www.facebook.com/${pageId}`;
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
        const igId = getActiveIgBusinessId(req.body?.igBusinessId);
        if (!igId) {
          return res.status(400).json({ success: false, error: 'Informe o Instagram Business ID nas configurações.' });
        }
        if (!imageUrl) {
          return res.status(400).json({
            success: false,
            error: 'A API oficial do Instagram exige uma URL pública HTTPS da imagem (image_url) para publicar no Feed.',
          });
        }
        const captionFinal =
          linkUrl && !message.includes(linkUrl) ? `${message}\n\n🔗 Link: ${linkUrl}` : message;
        const createParams = new URLSearchParams({
          image_url: imageUrl,
          caption: captionFinal.slice(0, 2200),
          access_token: token,
        });
        const containerResp = await fetch(`${META_GRAPH_BASE}/${igId}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: createParams.toString(),
        });
        const containerJson = (await containerResp.json()) as any;
        if (!containerResp.ok || containerJson.error || !containerJson.id) {
          return res.status(400).json({
            success: false,
            error: containerJson?.error?.message || 'Erro ao criar mídia no Instagram Business.',
          });
        }
        const publishParams = new URLSearchParams({
          creation_id: String(containerJson.id),
          access_token: token,
        });
        const pubResp = await fetch(`${META_GRAPH_BASE}/${igId}/media_publish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: publishParams.toString(),
        });
        const pubJson = (await pubResp.json()) as any;
        if (!pubResp.ok || pubJson.error) {
          return res.status(400).json({
            success: false,
            error: pubJson?.error?.message || 'Erro ao publicar mídia no Instagram Business.',
          });
        }
        return res.json({ success: true, target, postId: pubJson.id, withPhoto: true, scheduled: false });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Falha na publicação orgânica Meta.' });
    }
  });

  // 6. Tracked Presell / UTM Links CRUD
  app.post('/api/traffic/links', (req, res) => {
    try {
      const body = req.body || {};
      const destinationUrl = sanitizeSafeHttpUrl(body.destinationUrl);
      if (!destinationUrl) {
        return res.status(400).json({
          success: false,
          error: 'Informe uma URL de destino/presell pública válida (https://...).',
        });
      }

      const label = String(body.label || body.campaignName || 'Link Rastreado').trim().slice(0, 100);
      const campaignName = String(body.campaignName || label).trim().slice(0, 120);
      const channelRaw = String(body.channel || 'meta_organic');
      const channel = (ALLOWED_CHANNELS.has(channelRaw) ? channelRaw : 'meta_organic') as TrackedCampaignLink['channel'];

      let code = sanitizeShortCode(body.customCode);
      if (!code || code.length < 2) {
        code = `${sanitizeShortCode(campaignName).slice(0, 12) || 'go'}-${crypto.randomBytes(3).toString('hex')}`;
      }
      if (store.links.some((l) => l.code === code)) {
        code = `${code.slice(0, 38)}-${crypto.randomBytes(2).toString('hex')}`;
      }

      const capiRaw = String(body.capiEventName || 'ViewContent');
      const capiEventName = (
        capiRaw === 'None' || ALLOWED_CAPI_EVENTS.has(capiRaw) ? capiRaw : 'ViewContent'
      ) as TrackedCampaignLink['capiEventName'];

      const newLink: TrackedCampaignLink = {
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
      if (store.links.length > 300) store.links = store.links.slice(0, 300);
      saveStore();

      const origin = getBaseOrigin(req);
      const { uniqueHashes: _h, ...publicLink } = newLink;
      return res.json({
        success: true,
        link: {
          ...publicLink,
          shortUrl: `${origin}/api/t/${newLink.code}`,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao criar link rastreado.' });
    }
  });

  app.delete('/api/traffic/links/:id', (req, res) => {
    const id = String(req.params.id || '');
    store.links = store.links.filter((l) => l.id !== id);
    saveStore();
    return res.json({ success: true });
  });

  // 7. REAL Click Tracker Redirect Route: GET /api/t/:code
  app.get('/api/t/:code', async (req, res) => {
    const code = sanitizeShortCode(req.params.code);
    const link = store.links.find((l) => l.code === code);
    if (!link) {
      return res.status(404).send('Link de campanha não encontrado.');
    }

    const safeDest = sanitizeSafeHttpUrl(link.destinationUrl);
    if (!safeDest) {
      return res.status(400).send('Destino do link inválido.');
    }

    const ua = String(req.headers['user-agent'] || '');
    const isMobile = /iPhone|iPad|iPod|Android|Mobile/i.test(ua);
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const dayKey = new Date().toISOString().slice(0, 10);
    const visitorFingerprint = sha256Normalized(`${clientIp}|${ua.slice(0, 120)}|${dayKey}`).slice(0, 20);
    const isUnique = !link.uniqueHashes.includes(visitorFingerprint);

    link.clicks += 1;
    link.lastClickAt = new Date().toISOString();
    if (isUnique) {
      link.uniqueVisitors += 1;
      link.uniqueHashes.push(visitorFingerprint);
      if (link.uniqueHashes.length > 500) {
        link.uniqueHashes = link.uniqueHashes.slice(-500);
      }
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
    let capiStatus: string | undefined;

    // Fire Meta CAPI server-side signal when configured and enabled
    const activePixelId = getActivePixelId();
    if (store.settings.autoFireCapiOnClick && link.capiEventName !== 'None' && activePixelId && getMetaCapiToken()) {
      const capiRes = await dispatchMetaCapiEvent({
        pixelId: activePixelId,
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

    const clickRecord: TrackedClickRecord = {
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
    };

    store.clicks.unshift(clickRecord);
    if (store.clicks.length > 1000) store.clicks = store.clicks.slice(0, 1000);
    saveStore();

    // Mirror into main Radar de Rastreio
    if (deps.onRecordMainTrackingEvent) {
      const mappedSource =
        link.channel === 'meta_ads'
          ? 'meta_ads'
          : link.channel === 'google_ads' || link.channel === 'google_seo'
          ? 'google_organic'
          : link.channel === 'youtube_shorts'
          ? 'youtube_comments'
          : link.channel === 'instagram_reels'
          ? 'instagram'
          : 'facebook_groups';
      deps.onRecordMainTrackingEvent({
        campaignId: link.id,
        campaignTitle: link.campaignName,
        niche: link.utmSource,
        type: 'checkout_click',
        source: mappedSource,
        device: isMobile ? 'mobile' : 'desktop',
        adCreativeName: link.label,
        utmContent: link.utmContent,
      });
    }

    return res.redirect(302, finalTargetUrl);
  });

  // 8. Register Lead & Dispatch Official Meta Conversions API (CAPI) Signal
  app.post('/api/traffic/capi/event', async (req, res) => {
    try {
      const body = req.body || {};
      const eventNameRaw = String(body.eventName || 'Lead');
      const eventName = (
        ALLOWED_CAPI_EVENTS.has(eventNameRaw) ? eventNameRaw : 'Lead'
      ) as CapturedTrafficLead['eventName'];
      const name = String(body.name || 'Lead Capturado').trim().slice(0, 120);
      const email = String(body.email || '').trim().slice(0, 160);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const campaignName = String(body.campaignName || 'Campanha Principal').trim().slice(0, 120);
      const sourceChannel = String(body.sourceChannel || 'meta_organic').trim().slice(0, 60);
      const value = Math.max(0, Number(body.value) || 0);
      const currency = /^[A-Z]{3}$/.test(String(body.currency || 'BRL').toUpperCase())
        ? String(body.currency || 'BRL').toUpperCase()
        : 'BRL';
      const eventSourceUrl = sanitizeSafeHttpUrl(body.eventSourceUrl) || getBaseOrigin(req);
      const eventId = `av_${eventName.toLowerCase()}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const pixelId = getActivePixelId(body.pixelId);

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

      const leadRecord: CapturedTrafficLead = {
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
      if (store.leads.length > 200) store.leads = store.leads.slice(0, 200);
      saveStore();

      return res.json({
        success: true,
        lead: leadRecord,
        capi: capiResult,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao enviar evento de algoritmo.' });
    }
  });

  // 9. High-Reach Organic Discovery + Google Ads Pack Generator (No Likes/Comments spam — pure reach & intent)
  app.post('/api/traffic/organic-pack', async (req, res) => {
    try {
      const productName = String(req.body?.productName || 'Material Digital').trim().slice(0, 140);
      const niche = String(req.body?.niche || 'Produtos Digitais').trim().slice(0, 100);
      const audience = String(req.body?.audience || 'Público interessado').trim().slice(0, 140);
      const priceText = String(req.body?.priceText || 'R$ 19,90').trim().slice(0, 40);
      const language = ['pt', 'en', 'es'].includes(String(req.body?.language)) ? String(req.body.language) : 'pt';
      const trackedUrl = sanitizeSafeHttpUrl(req.body?.trackedUrl) || 'https://seusite.com/presell';

      const ai = deps.getGeminiClient();
      if (ai) {
        try {
          const langLabel = language === 'en' ? 'English' : language === 'es' ? 'Spanish' : 'Portuguese (Brazil)';
          const prompt = `Create a compliant high-reach organic discovery & Google Search Ads pack in ${langLabel} for:
Product: "${productName}"
Niche: "${niche}"
Audience: "${audience}"
Price: "${priceText}"
Tracked Link: "${trackedUrl}"

Focus 100% on broad discovery reach and buyer intent (no engagement bait, no policy violations).
Return strictly JSON with:
{
  "reelsHook": "1 short visual hook for first 2 seconds of Reels/Shorts",
  "reelsCaption": "Discovery-oriented caption with clear CTA to link",
  "facebookDiscoveryPost": "Educational value post designed for shares and clicks",
  "youtubeShortsTitle": "SEO title under 70 chars",
  "youtubeShortsDescription": "Search-friendly description with link",
  "googleSeoTitle": "SEO meta title under 60 chars",
  "googleSeoSnippet": "Answer-first SEO summary for Google Search/Business Profile",
  "hashtags": ["tag1","tag2","tag3","tag4","tag5"],
  "googleAdsKeywords": ["exact keyword 1","exact keyword 2","exact keyword 3","exact keyword 4","exact keyword 5","exact keyword 6"],
  "googleAdsHeadlines": ["max 30 chars headline 1","headline 2","headline 3","headline 4","headline 5","headline 6"],
  "googleAdsDescriptions": ["max 90 chars desc 1","max 90 chars desc 2","max 90 chars desc 3"]
}`;
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: { responseMimeType: 'application/json' },
          });
          const parsed = JSON.parse(response.text || '{}');
          if (parsed && parsed.reelsCaption && Array.isArray(parsed.googleAdsHeadlines)) {
            return res.json({ success: true, generatedByAi: true, pack: parsed });
          }
        } catch (aiErr) {
          console.warn('[TrafficHub] Gemini organic pack fallback triggered:', aiErr);
        }
      }

      // Deterministic compliant pack tailored to language
      const fallbackPack =
        language === 'en'
          ? {
              reelsHook: `Save hours every week with ${productName} — see what is inside in 15 seconds`,
              reelsCaption: `Built specifically for ${audience} looking for practical results in ${niche}. Everything is ready to use immediately (${priceText}). Full preview & instant access: ${trackedUrl}`,
              facebookDiscoveryPost: `Practical resource for ${audience}:\n\nWe organized ${productName} so you do not have to start from scratch in ${niche}. Instant digital access (${priceText}) with step-by-step materials.\n\nSee the full preview here: ${trackedUrl}`,
              youtubeShortsTitle: `${productName} — Practical Guide for ${niche}`.slice(0, 70),
              youtubeShortsDescription: `Discover how ${productName} helps ${audience} save time in ${niche}.\nAccess the full preview: ${trackedUrl}`,
              googleSeoTitle: `${productName} | Instant Digital Download`.slice(0, 60),
              googleSeoSnippet: `Ready-to-use ${niche} resource designed for ${audience}. Download ${productName} immediately (${priceText}) with organized files and practical templates.`,
              hashtags: ['#digitalproducts', '#printables', '#productivity', '#learningresources', '#instantdownload'],
              googleAdsKeywords: [
                `${productName.toLowerCase()}`,
                `${niche.toLowerCase()} pdf`,
                `${niche.toLowerCase()} templates`,
                `printable ${niche.toLowerCase()}`,
                `best ${niche.toLowerCase()} pack`,
                `${niche.toLowerCase()} for ${audience.toLowerCase()}`,
              ],
              googleAdsHeadlines: [
                `${productName}`.slice(0, 30),
                `Ready-to-Use Digital Pack`,
                `Instant PDF Access Today`,
                `Built for ${audience}`.slice(0, 30),
                `Save Hours Every Week`,
                `Only ${priceText} Today`.slice(0, 30),
              ],
              googleAdsDescriptions: [
                `Get ${productName} with instant download. Practical ${niche} templates ready to use.`.slice(0, 90),
                `Designed for ${audience}. Organized digital material starting at ${priceText}.`.slice(0, 90),
                `See full preview before ordering. Fast checkout and immediate delivery via link.`.slice(0, 90),
              ],
            }
          : language === 'es'
          ? {
              reelsHook: `Ahorra horas cada semana con ${productName} — mira lo que incluye en 15 segundos`,
              reelsCaption: `Creado especialmente para ${audience} que buscan resultados prácticos en ${niche}. Material digital listo para usar (${priceText}). Ver vista previa y acceso: ${trackedUrl}`,
              facebookDiscoveryPost: `Recurso práctico para ${audience}:\n\nReunimos ${productName} para que no pierdas horas empezando desde cero en ${niche}. Acceso digital inmediato (${priceText}).\n\nMira todos los detalles aquí: ${trackedUrl}`,
              youtubeShortsTitle: `${productName} — Material Práctico de ${niche}`.slice(0, 70),
              youtubeShortsDescription: `Conoce ${productName} para ${audience}. Acceso directo aquí: ${trackedUrl}`,
              googleSeoTitle: `${productName} | Descarga Digital Inmediata`.slice(0, 60),
              googleSeoSnippet: `Material práctico de ${niche} pensado para ${audience}. Descarga ${productName} al instante (${priceText}) con archivos organizados.`,
              hashtags: ['#recursosdigitales', '#imprimibles', '#productividad', '#materialpractico', '#descargainmediata'],
              googleAdsKeywords: [
                `${productName.toLowerCase()}`,
                `${niche.toLowerCase()} pdf`,
                `plantillas ${niche.toLowerCase()}`,
                `material ${niche.toLowerCase()} imprimir`,
                `kit ${niche.toLowerCase()}`,
                `${niche.toLowerCase()} descargar`,
              ],
              googleAdsHeadlines: [
                `${productName}`.slice(0, 30),
                `Pack Digital Listo en PDF`,
                `Acceso Inmediato Hoy`,
                `Ideal para ${audience}`.slice(0, 30),
                `Ahorra Horas de Trabajo`,
                `Solo ${priceText} Hoy`.slice(0, 30),
              ],
              googleAdsDescriptions: [
                `Obtén ${productName} con descarga inmediata. Material práctico de ${niche} listo.`.slice(0, 90),
                `Pensado para ${audience}. Archivos organizados listos para usar desde ${priceText}.`.slice(0, 90),
                `Mira la vista previa completa y accede al instante desde celular o computadora.`.slice(0, 90),
              ],
            }
          : {
              reelsHook: `Economize horas toda semana com ${productName} — veja por dentro em 15 segundos`,
              reelsCaption: `Material prático pensado para ${audience} na área de ${niche}. Tudo organizado e pronto para baixar e usar na hora (${priceText}).\n\nVeja a prévia completa no link: ${trackedUrl}`,
              facebookDiscoveryPost: `Recurso pronto para quem atua ou precisa de soluções em ${niche}:\n\nOrganizamos o pacote ${productName} pensado para ${audience} economizar tempo e aplicar no mesmo dia (${priceText}).\n\nVeja o conteúdo completo e a prévia aqui: ${trackedUrl}`,
              youtubeShortsTitle: `${productName} — Material Pronto de ${niche}`.slice(0, 70),
              youtubeShortsDescription: `Veja por dentro o ${productName}, feito para ${audience} no nicho de ${niche}.\nAcesse a prévia e os detalhes completos: ${trackedUrl}`,
              googleSeoTitle: `${productName} | Download Digital Imediato`.slice(0, 60),
              googleSeoSnippet: `Conheça ${productName}: material digital completo de ${niche} pronto para ${audience}, com acesso imediato por ${priceText}.`,
              hashtags: ['#produtodigital', '#materialpronto', '#pdfparaimprimir', '#produtividade', '#acesseolink'],
              googleAdsKeywords: [
                `${productName.toLowerCase()}`,
                `${niche.toLowerCase()} pdf pronto`,
                `atividades ${niche.toLowerCase()}`,
                `kit ${niche.toLowerCase()} imprimir`,
                `melhor material ${niche.toLowerCase()}`,
                `${niche.toLowerCase()} download`,
              ],
              googleAdsHeadlines: [
                `${productName}`.slice(0, 30),
                `Material Pronto em PDF`,
                `Acesso Imediato Agora`,
                `Feito para ${audience}`.slice(0, 30),
                `Economize Horas por Semana`,
                `Apenas ${priceText} Hoje`.slice(0, 30),
              ],
              googleAdsDescriptions: [
                `Baixe ${productName} com acesso imediato. Material prático de ${niche} pronto para uso.`.slice(0, 90),
                `Organizado para ${audience}. Economize tempo no dia a dia por apenas ${priceText}.`.slice(0, 90),
                `Veja a prévia completa antes de adquirir. Entrega digital instantânea no celular ou PC.`.slice(0, 90),
              ],
            };

      return res.json({ success: true, generatedByAi: false, pack: fallbackPack });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao gerar pacote de alcance.' });
    }
  });

  // 10. Automation Bridge Queue (For User's External Posting App)
  app.get('/api/traffic/bridge/queue', (req, res) => {
    if (!isBridgeRequestAuthorized(req)) {
      return res.status(401).json({ success: false, error: 'Token de autenticação da ponte (X-Bridge-Token) inválido.' });
    }
    const statusFilter = String(req.query.status || '').trim();
    const items = statusFilter ? store.queue.filter((q) => q.status === statusFilter) : store.queue;
    return res.json({
      success: true,
      count: items.length,
      items,
    });
  });

  app.post('/api/traffic/bridge/queue', (req, res) => {
    try {
      const body = req.body || {};
      const title = String(body.title || '').trim().slice(0, 140);
      const caption = String(body.caption || '').trim().slice(0, 2200);
      const trackedUrl = sanitizeSafeHttpUrl(body.trackedUrl);
      if (!title || !caption) {
        return res.status(400).json({ success: false, error: 'Informe título e legenda do conteúdo para a fila.' });
      }
      if (!trackedUrl) {
        return res.status(400).json({ success: false, error: 'Informe um link rastreado (https://...) válido.' });
      }
      const allowedBridgeChannels = new Set([
        'facebook_page',
        'instagram_reels',
        'youtube_shorts',
        'google_business',
        'multi_channel',
      ]);
      const channel = (
        allowedBridgeChannels.has(String(body.channel)) ? String(body.channel) : 'multi_channel'
      ) as AutomationBridgeItem['channel'];

      const item: AutomationBridgeItem = {
        id: `qitem-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title,
        channel,
        hook: String(body.hook || '').trim().slice(0, 240),
        caption,
        hashtags: Array.isArray(body.hashtags)
          ? body.hashtags.map((h: unknown) => String(h || '').trim().slice(0, 40)).filter(Boolean).slice(0, 15)
          : [],
        trackedUrl,
        mediaUrl: sanitizeSafeHttpUrl(body.mediaUrl) || undefined,
        campaignName: String(body.campaignName || title).trim().slice(0, 120),
        status: 'queued',
        createdAt: new Date().toISOString(),
      };

      store.queue.unshift(item);
      if (store.queue.length > 150) store.queue = store.queue.slice(0, 150);
      saveStore();
      return res.json({ success: true, item });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao adicionar item na fila.' });
    }
  });

  app.delete('/api/traffic/bridge/queue/:id', (req, res) => {
    const id = String(req.params.id || '');
    store.queue = store.queue.filter((q) => q.id !== id);
    saveStore();
    return res.json({ success: true });
  });

  // 11. Outbound Webhook Dispatch to External Automation App (SSRF-Hardened)
  app.post('/api/traffic/bridge/send', async (req, res) => {
    try {
      const targetRaw = String(req.body?.webhookUrl || store.settings.outboundWebhookUrl || '').trim();
      const validation = await validatePublicWebhookUrl(targetRaw);
      if (!validation.ok) {
        return res.status(400).json({ success: false, error: validation.error });
      }

      const itemId = String(req.body?.itemId || '').trim();
      const isTest = req.body?.isTest === true;
      let itemsToSend: AutomationBridgeItem[] = [];

      if (!isTest) {
        if (itemId) {
          const found = store.queue.find((q) => q.id === itemId);
          if (!found) {
            return res.status(404).json({ success: false, error: 'Item da fila não encontrado.' });
          }
          itemsToSend = [found];
        } else {
          itemsToSend = store.queue.filter((q) => q.status === 'queued').slice(0, 10);
          if (itemsToSend.length === 0) {
            return res.status(400).json({
              success: false,
              error: 'Não há itens pendentes na fila. Adicione um conteúdo ou clique em Testar Webhook.',
            });
          }
        }
      }

      const payload = {
        event: isTest ? 'autoviral.bridge.test' : 'autoviral.content.dispatch',
        sentAt: new Date().toISOString(),
        inboundCallbackUrl: `${getBaseOrigin(req)}/api/traffic/bridge/inbound`,
        items: isTest
          ? [
              {
                id: 'test-ping',
                title: 'Teste de Conexão AutoViral -> App Externo',
                channel: 'multi_channel',
                caption: 'Conexão validada com sucesso.',
                trackedUrl: `${getBaseOrigin(req)}/api/health`,
              },
            ]
          : itemsToSend,
      };

      const bodyJson = JSON.stringify(payload);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'AutoViral-TrafficHub-Bridge/1.0',
      };
      const secret = (process.env.AUTOMATION_WEBHOOK_SECRET || '').trim();
      if (secret) {
        const sig = crypto.createHmac('sha256', secret).update(bodyJson).digest('hex');
        headers['X-AutoViral-Signature'] = `sha256=${sig}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let httpStatus = 0;
      let ok = false;
      let summary = '';
      try {
        const resp = await fetch(validation.url, {
          method: 'POST',
          headers,
          body: bodyJson,
          redirect: 'error',
          signal: controller.signal,
        });
        httpStatus = resp.status;
        ok = resp.ok;
        summary = ok
          ? `${isTest ? 'Teste' : `${itemsToSend.length} item(ns)`} enviado(s) com HTTP ${resp.status}.`
          : `Endpoint externo retornou HTTP ${resp.status}.`;
      } catch (fetchErr: any) {
        summary = fetchErr?.message || 'Timeout ou falha de conexão com webhook externo.';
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

      const endpointHost = new URL(validation.url).hostname;
      store.bridgeLogs.unshift({
        id: `blog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        direction: 'outbound',
        endpoint: endpointHost,
        status: ok ? 'success' : 'error',
        httpStatus: httpStatus || undefined,
        summary,
        timestamp: new Date().toISOString(),
      });
      if (store.bridgeLogs.length > 80) store.bridgeLogs = store.bridgeLogs.slice(0, 80);
      saveStore();

      return res.status(ok ? 200 : 502).json({
        success: ok,
        httpStatus,
        summary,
        dispatchedCount: isTest ? 0 : itemsToSend.length,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao disparar webhook.' });
    }
  });

  // 12. Inbound Webhook Receiver (External Posting App reports published posts or leads back)
  app.post('/api/traffic/bridge/inbound', async (req, res) => {
    try {
      if (!isBridgeRequestAuthorized(req)) {
        return res.status(401).json({ success: false, error: 'Assinatura/token X-Bridge-Token inválido.' });
      }
      const body = req.body || {};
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

      let leadCreated: CapturedTrafficLead | undefined;
      if (eventType === 'lead_captured' || body.leadEmail || body.leadPhone || body.leadName) {
        const eventId = `inb_lead_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const pixelId = getActivePixelId();
        const capiRes = await dispatchMetaCapiEvent({
          pixelId,
          eventName: 'Lead',
          eventSourceUrl: externalPostUrl || getBaseOrigin(req),
          eventId,
          email: body.leadEmail ? String(body.leadEmail) : undefined,
          phone: body.leadPhone ? String(body.leadPhone) : undefined,
          firstName: body.leadName ? String(body.leadName).split(' ')[0] : undefined,
          value: Math.max(0, Number(body.value) || 0),
          currency: 'BRL',
          contentName: String(body.campaignName || 'App Externo').slice(0, 120),
          testEventCode: store.settings.testEventCode || undefined,
        });
        leadCreated = {
          id: `tlead-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          name: String(body.leadName || 'Lead App Externo').trim().slice(0, 120),
          emailMasked: body.leadEmail ? maskEmail(String(body.leadEmail)) : undefined,
          phoneMasked: body.leadPhone ? maskPhone(String(body.leadPhone)) : undefined,
          sourceChannel: String(body.channel || 'external_app').slice(0, 60),
          campaignName: String(body.campaignName || 'App Externo').slice(0, 120),
          eventName: 'Lead',
          value: Math.max(0, Number(body.value) || 0),
          currency: 'BRL',
          capiStatus: capiRes.status,
          capiEventId: eventId,
          capiError: capiRes.ok ? undefined : capiRes.detail,
          createdAt: new Date().toISOString(),
        };
        store.leads.unshift(leadCreated);
        if (store.leads.length > 200) store.leads = store.leads.slice(0, 200);
      }

      store.bridgeLogs.unshift({
        id: `blog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        direction: 'inbound',
        endpoint: '/api/traffic/bridge/inbound',
        status: 'success',
        httpStatus: 200,
        summary: `Evento "${eventType}" recebido${queueItemId ? ` (item ${queueItemId})` : ''}${leadCreated ? ' + lead registrado' : ''}.`,
        timestamp: new Date().toISOString(),
      });
      if (store.bridgeLogs.length > 80) store.bridgeLogs = store.bridgeLogs.slice(0, 80);
      saveStore();

      return res.json({ success: true, received: true, leadCreated });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao processar retorno do app externo.' });
    }
  });
}
