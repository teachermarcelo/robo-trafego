import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import type { Campaign } from '../types';

interface OrganicTrafficHubTabProps {
  campaigns: Campaign[];
}

interface TrafficHubSettings {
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

interface TrackedLinkItem {
  id: string;
  code: string;
  shortUrl: string;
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
  createdAt: string;
  lastClickAt?: string;
}

interface ClickRecordItem {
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

interface LeadRecordItem {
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

interface SavedCampaignItem {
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

interface BridgeQueueItem {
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

interface BridgeLogItem {
  id: string;
  direction: 'outbound' | 'inbound';
  endpoint: string;
  status: 'success' | 'error';
  httpStatus?: number;
  summary: string;
  timestamp: string;
}

interface OrganicDiscoveryPack {
  reelsHook: string;
  reelsCaption: string;
  facebookDiscoveryPost: string;
  youtubeShortsTitle: string;
  youtubeShortsDescription: string;
  googleSeoTitle: string;
  googleSeoSnippet: string;
  hashtags: string[];
  googleAdsKeywords: string[];
  googleAdsHeadlines: string[];
  googleAdsDescriptions: string[];
}

interface MetaEnvStatus {
  hasMetaAccessToken: boolean;
  hasCapiToken: boolean;
  hasWebhookSecret: boolean;
  envDefaults: {
    adAccountId: string;
    pixelId: string;
    pageId: string;
    igBusinessId: string;
  };
}

interface BatchCampaignDraft {
  id: string;
  name: string;
  objective: string;
  countriesRaw: string;
  dailyBudgetBrl: number;
  destinationUrl: string;
  headline: string;
  primaryText: string;
  status: 'idle' | 'running' | 'done' | 'warning' | 'error';
  resultNote?: string;
}

interface LiveMetaCampaign {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string;
  objective: string;
  impressions: number;
  reach: number;
  clicks: number;
  spend: number;
  createdTime: string;
}

interface LiveFacebookPost {
  id: string;
  message: string;
  imageUrl?: string;
  permalink?: string;
  createdTime: string;
}

interface LiveInstagramPost {
  id: string;
  caption: string;
  mediaType: string;
  imageUrl?: string;
  permalink?: string;
  timestamp: string;
}

interface LiveScheduledPost {
  id: string;
  message: string;
  imageUrl?: string;
  scheduledTime: string;
}

interface LiveMonitorData {
  adAccountId?: string;
  adsManagerUrl?: string;
  liveCampaigns: LiveMetaCampaign[];
  facebookPosts: LiveFacebookPost[];
  scheduledFacebookPosts?: LiveScheduledPost[];
  instagramPosts: LiveInstagramPost[];
  warnings?: { ads?: string; facebook?: string; instagram?: string };
  checkedAt: string;
}

interface FreeOrganicPostDraft {
  id: string;
  dayNumber: number;
  angle: string;
  caption: string;
  scheduleLocal: string;
  trackedUrl?: string;
  status: 'idle' | 'running' | 'scheduled' | 'published' | 'error';
  resultNote?: string;
  permalink?: string;
}

type HubSection = 'free_organic' | 'meta_campaigns' | 'google_organic' | 'tracking_capi' | 'external_bridge';

const CTA_LABELS: Record<string, string> = {
  LEARN_MORE: 'Saiba mais',
  SHOP_NOW: 'Comprar agora',
  DOWNLOAD: 'Baixar agora',
  SIGN_UP: 'Cadastre-se',
};

const CHANNEL_LABELS: Record<string, string> = {
  meta_organic: 'Meta Orgânico (FB/IG)',
  meta_ads: 'Meta Ads (API)',
  instagram_reels: 'Instagram Reels',
  google_ads: 'Google Ads',
  youtube_shorts: 'YouTube Shorts',
  google_seo: 'Google Busca / SEO',
  external_app: 'App Externo',
  facebook_page: 'Página Facebook',
  google_business: 'Perfil Google',
  multi_channel: 'Multi-Canal',
};

const COUNTRY_OPTIONS = [
  { code: 'BR', label: 'Brasil' },
  { code: 'US', label: 'EUA' },
  { code: 'PT', label: 'Portugal' },
  { code: 'ES', label: 'Espanha' },
  { code: 'MX', label: 'México' },
  { code: 'GB', label: 'Reino Unido' },
  { code: 'CA', label: 'Canadá' },
  { code: 'AU', label: 'Austrália' },
];

function isSafeExternalHref(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

function isSafeImageSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/assets/') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  );
}

function extractDisplayDomain(url?: string): string {
  if (!url) return 'seudominio.com';
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return 'seudominio.com';
  }
}

function formatMetaDeliveryStatus(effectiveStatus?: string): { label: string; className: string } {
  const code = String(effectiveStatus || '').toUpperCase();
  if (code === 'ACTIVE') {
    return { label: 'ATIVA · Divulgando agora', className: 'text-emerald-400 font-semibold' };
  }
  if (code === 'PAUSED' || code === 'CAMPAIGN_PAUSED' || code === 'ADSET_PAUSED') {
    return { label: 'PAUSADA · Não divulgando', className: 'text-amber-300 font-medium' };
  }
  if (code === 'IN_PROCESS' || code === 'PENDING_REVIEW') {
    return { label: 'EM ANÁLISE NA META', className: 'text-sky-400 font-medium' };
  }
  if (code === 'WITH_ISSUES' || code === 'DISAPPROVED') {
    return { label: 'COM PENDÊNCIA NA META', className: 'text-rose-400 font-semibold' };
  }
  return { label: code || 'PAUSADA', className: 'text-slate-300' };
}

function hasSalesOrLeadCta(text: string, ctaLabel?: string): boolean {
  const combined = `${text || ''} ${ctaLabel || ''}`.toLowerCase();
  return /(clique|acesse|saiba mais|comprar|baixe|baixar|garanta|cadastre|prévia|previa|link|bio|quero|confira|download|learn more|shop now|get access|click)/i.test(
    combined
  );
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function toLocalDateTimeInput(daysAhead: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildSevenDayFreePosts(
  productName: string,
  audience: string,
  priceText: string,
  lang: 'pt' | 'en' | 'es'
): FreeOrganicPostDraft[] {
  const prod = productName.trim() || '100 Slides em Inglês A1';
  const aud = audience.trim() || 'professores e iniciantes';
  const price = priceText.trim() || 'acesso imediato';
  const scheduleSlots: Array<[number, number, number]> = [
    [1, 9, 0],
    [2, 12, 30],
    [3, 19, 0],
    [4, 9, 30],
    [5, 18, 30],
    [6, 10, 0],
    [7, 19, 30],
  ];

  const templates =
    lang === 'en'
      ? [
          {
            angle: 'Day 1 · Direct Pain Point',
            caption: `Still spending hours preparing material from scratch for ${aud}?\n\nWith ${prod}, you open the file and start using it in minutes — organized, visual, and ready to go.\n\nTap the link below to preview what is inside (${price}).`,
          },
          {
            angle: 'Day 2 · Common Mistake + Fix',
            caption: `The #1 mistake ${aud} make is trying to build every resource alone every week.\n\nSave your evenings: ${prod} gives you a complete, structured system you can reuse all year.\n\nClick the link below to see the full pack.`,
          },
          {
            angle: 'Day 3 · Sneak Peek Inside',
            caption: `What is actually inside ${prod}?\n\nStep-by-step visual structure, clear progression, and zero fluff — built specifically for ${aud}.\n\nTap the link below to check the preview and get instant digital access.`,
          },
          {
            angle: 'Day 4 · Saveable Mini-Tip',
            caption: `Quick tip for ${aud}: keep your first 10 minutes visual and interactive — engagement jumps immediately.\n\nWe built ${prod} around this exact method so you never run out of ready-made ideas.\n\nSave this post and click the link below to explore it.`,
          },
          {
            angle: 'Day 5 · Before vs. After',
            caption: `Before: 3 hours searching and formatting files late at night.\nAfter: 5 minutes opening ${prod} ready to use.\n\nSee how ${aud} are saving hours every week — tap the link below (${price}).`,
          },
          {
            angle: 'Day 6 · Fast FAQ / Objection',
            caption: `Yes, ${prod} is 100% digital with immediate download — works on phone, tablet, and computer.\n\nNo monthly fees, no waiting. Tap the link below to get yours today (${price}).`,
          },
          {
            angle: 'Day 7 · Direct Offer + CTA',
            caption: `Ready to simplify your week?\n\nGet complete access to ${prod} right now (${price}) and start using it today.\n\nClick the link below while the current offer is live.`,
          },
        ]
      : lang === 'es'
      ? [
          {
            angle: 'Día 1 · Dolor Inmediato',
            caption: `¿Todavía pierdes horas preparando material desde cero para ${aud}?\n\nCon ${prod} abres el archivo y lo usas en minutos — visual, organizado y listo para aplicar hoy.\n\nHaz clic en el enlace para ver la vista previa completa (${price}).`,
          },
          {
            angle: 'Día 2 · Error Común + Solución',
            caption: `El error más común de ${aud} es intentar crear todo cada semana desde cero.\n\nAhorra tiempo real: ${prod} reúne todo en un solo lugar listo para usar.\n\nAccede al enlace abajo para conocer el material.`,
          },
          {
            angle: 'Día 3 · Qué Incluye por Dentro',
            caption: `Mira lo que encontrarás dentro de ${prod}:\n\nContenido práctico, visual y paso a paso pensado para ${aud}.\n\nHaz clic en el enlace para ver la muestra y descargar al instante.`,
          },
          {
            angle: 'Día 4 · Consejo Guardable',
            caption: `Consejo práctico para ${aud}: cuando el contenido es visual y directo, el aprendizaje y la atención se duplican.\n\nPor eso creamos ${prod}. Guarda esta publicación y entra al enlace para verlo completo.`,
          },
          {
            angle: 'Día 5 · Antes vs. Después',
            caption: `Antes: horas buscando y armando archivos de noche.\nDespués: 5 minutos abriendo ${prod} listo para usar.\n\nHaz clic en el enlace para acceder hoy (${price}).`,
          },
          {
            angle: 'Día 6 · Respuesta Rápida',
            caption: `Sí, ${prod} es 100% digital con entrega inmediata — funciona en celular, tablet o computadora sin mensualidades.\n\nEntra al enlace abajo y asegura tu acceso (${price}).`,
          },
          {
            angle: 'Día 7 · Oferta Directa + CTA',
            caption: `¿Listo para ahorrar horas esta semana?\n\nObtén ${prod} ahora mismo (${price}) con acceso inmediato.\n\nHaz clic en el enlace para garantizar el tuyo hoy.`,
          },
        ]
      : [
          {
            angle: 'Dia 1 · Dor Imediata',
            caption: `Ainda perdendo horas montando material do zero para ${aud}?\n\nCom ${prod}, você abre o arquivo e já usa em poucos minutos — tudo visual, organizado e pronto para aplicar ainda hoje.\n\nClique no link abaixo para ver a prévia completa (${price}).`,
          },
          {
            angle: 'Dia 2 · Erro Comum + Solução',
            caption: `O erro nº 1 de ${aud} é tentar criar tudo na mão toda semana e acabar sem tempo.\n\nResolva isso de uma vez: ${prod} já vem estruturado passo a passo para você reutilizar sempre que precisar.\n\nAcesse o link abaixo para conferir por dentro.`,
          },
          {
            angle: 'Dia 3 · Bastidor / O que vem dentro',
            caption: `O que vem dentro de ${prod}?\n\nMaterial 100% digital, visual, direto ao ponto e pronto para usar no celular, computador ou imprimir — feito sob medida para ${aud}.\n\nToque no link abaixo para ver os detalhes e baixar hoje.`,
          },
          {
            angle: 'Dia 4 · Mini-Dica Salvável (Alcance Orgânico)',
            caption: `Dica prática para ${aud}: começar com um exemplo visual claro nos primeiros 3 minutos prende a atenção e facilita muito o resultado.\n\nFoi exatamente assim que montamos ${prod}. Salve este post e clique no link abaixo para conhecer o pacote completo.`,
          },
          {
            angle: 'Dia 5 · Antes x Depois',
            caption: `Antes: 3 horas procurando e formatando arquivos à noite.\nDepois: 5 minutos abrindo ${prod} pronto para usar.\n\nVeja como ${aud} estão economizando tempo toda semana — clique no link abaixo (${price}).`,
          },
          {
            angle: 'Dia 6 · Quebra de Objeção',
            caption: `Dúvida rápida: ${prod} tem mensalidade? NÃO. É pagamento único (${price}) com acesso digital imediato para usar no celular, notebook ou imprimir.\n\nClique no link abaixo para garantir o seu agora.`,
          },
          {
            angle: 'Dia 7 · Oferta Direta + CTA',
            caption: `Quer começar a próxima semana com tudo pronto?\n\nGaranta agora ${prod} (${price}) com acesso imediato e comece a usar ainda hoje.\n\nClique no link abaixo enquanto a condição atual está disponível.`,
          },
        ];

  return templates.map((tpl, idx) => {
    const [d, h, m] = scheduleSlots[idx] || [idx + 1, 10, 0];
    return {
      id: `free-day-${idx + 1}-${Date.now()}`,
      dayNumber: idx + 1,
      angle: tpl.angle,
      caption: tpl.caption,
      scheduleLocal: toLocalDateTimeInput(d, h, m),
      status: 'idle',
    };
  });
}

export const OrganicTrafficHubTab: React.FC<OrganicTrafficHubTabProps> = ({ campaigns: existingCampaigns }) => {
  const defaultProduct = existingCampaigns[0];
  const [section, setSection] = useState<HubSection>('free_organic');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Server state
  const [baseOrigin, setBaseOrigin] = useState<string>(typeof window !== 'undefined' ? window.location.origin : '');
  const [metaEnvStatus, setMetaEnvStatus] = useState<MetaEnvStatus>({
    hasMetaAccessToken: false,
    hasCapiToken: false,
    hasWebhookSecret: false,
    envDefaults: { adAccountId: '', pixelId: '', pageId: '', igBusinessId: '' },
  });
  const [settings, setSettings] = useState<TrafficHubSettings>({
    adAccountId: '',
    pixelId: '',
    pageId: '',
    igBusinessId: '',
    googleTagId: '',
    googleConversionLabel: '',
    outboundWebhookUrl: '',
    testEventCode: '',
    autoFireCapiOnClick: true,
  });
  const [links, setLinks] = useState<TrackedLinkItem[]>([]);
  const [clicks, setClicks] = useState<ClickRecordItem[]>([]);
  const [leads, setLeads] = useState<LeadRecordItem[]>([]);
  const [savedCampaigns, setSavedCampaigns] = useState<SavedCampaignItem[]>([]);
  const [queue, setQueue] = useState<BridgeQueueItem[]>([]);
  const [bridgeLogs, setBridgeLogs] = useState<BridgeLogItem[]>([]);

  // Meta API verification result
  const [metaVerifyResult, setMetaVerifyResult] = useState<{
    connected: boolean;
    userName?: string;
    adAccountName?: string;
    adAccountStatus?: string;
    pages?: Array<{ id: string; name: string; igBusinessId?: string }>;
  } | null>(null);

  // Module 1: Campaign Builder form
  const [campName, setCampName] = useState<string>(defaultProduct ? `Captação Leads — ${defaultProduct.title}` : 'Captação Leads — Produto Digital');
  const [campObjective, setCampObjective] = useState<string>('OUTCOME_LEADS');
  const [campCountries, setCampCountries] = useState<string[]>(['BR']);
  const [campAgeMin, setCampAgeMin] = useState<number>(24);
  const [campAgeMax, setCampAgeMax] = useState<number>(54);
  const [campDailyBudget, setCampDailyBudget] = useState<number>(20);
  const [campInterests, setCampInterests] = useState<string>('Educação infantil, Materiais digitais, Produtividade, Compradores envolvidos');
  const [campHeadline, setCampHeadline] = useState<string>(defaultProduct?.headline || 'Material Digital Pronto para Baixar Hoje');
  const [campPrimaryText, setCampPrimaryText] = useState<string>(
    defaultProduct?.subheadline ||
      'Economize horas toda semana com um material prático, organizado e pronto para usar imediatamente. Clique para ver a prévia completa.'
  );
  const [campCta, setCampCta] = useState<string>('LEARN_MORE');
  const [campDestUrl, setCampDestUrl] = useState<string>(defaultProduct?.checkoutUrl || 'https://pay.kiwify.com.br/HE5xbnp');
  const [campSelectedLinkId, setCampSelectedLinkId] = useState<string>('');
  const [campImageUrl, setCampImageUrl] = useState<string>(defaultProduct?.imageUrl || '');
  const [previewFormat, setPreviewFormat] = useState<'facebook_feed' | 'instagram_reels'>('facebook_feed');
  const [previewImgError, setPreviewImgError] = useState<boolean>(false);
  const [selectedQueuePreview, setSelectedQueuePreview] = useState<BridgeQueueItem | null>(null);
  const [liveMonitor, setLiveMonitor] = useState<LiveMonitorData | null>(null);

  // Module 1B: Direct Official Organic Post
  const [organicTarget, setOrganicTarget] = useState<'facebook_page' | 'instagram_business'>('facebook_page');
  const [organicMessage, setOrganicMessage] = useState<string>('');
  const [organicLinkUrl, setOrganicLinkUrl] = useState<string>('');
  const [organicImageUrl, setOrganicImageUrl] = useState<string>(defaultProduct?.imageUrl || '');
  const [organicScheduleLocal, setOrganicScheduleLocal] = useState<string>('');

  // Module 0: 100% Free Organic 7-Day Engine (R$ 0 em Anúncios)
  const [freeProductName, setFreeProductName] = useState<string>(defaultProduct?.title || '100 Slides em Inglês A1');
  const [freeAudience, setFreeAudience] = useState<string>(defaultProduct?.targetAudience || 'professores de inglês e iniciantes');
  const [freePrice, setFreePrice] = useState<string>(
    defaultProduct ? `R$ ${defaultProduct.price.toFixed(2).replace('.', ',')}` : 'R$ 19,90'
  );
  const [freeLang, setFreeLang] = useState<'pt' | 'en' | 'es'>('pt');
  const [freeDestUrl, setFreeDestUrl] = useState<string>(defaultProduct?.checkoutUrl || 'https://pay.kiwify.com.br/HE5xbnp');
  const [freeImageUrl, setFreeImageUrl] = useState<string>(defaultProduct?.imageUrl || '');
  const [freeAutoCreateLinks, setFreeAutoCreateLinks] = useState<boolean>(true);
  const [freeBatchProgress, setFreeBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [freePosts, setFreePosts] = useState<FreeOrganicPostDraft[]>(() =>
    buildSevenDayFreePosts(
      defaultProduct?.title || '100 Slides em Inglês A1',
      defaultProduct?.targetAudience || 'professores de inglês e iniciantes',
      defaultProduct ? `R$ ${defaultProduct.price.toFixed(2).replace('.', ',')}` : 'R$ 19,90',
      'pt'
    )
  );

  // Module 2: Google Ads + Organic Discovery Pack
  const [packProductName, setPackProductName] = useState<string>(defaultProduct?.title || '+100 Atividades Prontas em PDF');
  const [packNiche, setPackNiche] = useState<string>(defaultProduct?.nicheLabel || 'Pedagogia e Alfabetização');
  const [packAudience, setPackAudience] = useState<string>(defaultProduct?.targetAudience || 'Mães e Professoras');
  const [packPrice, setPackPrice] = useState<string>(defaultProduct ? `R$ ${defaultProduct.price.toFixed(2).replace('.', ',')}` : 'R$ 19,90');
  const [packLang, setPackLang] = useState<'pt' | 'en' | 'es'>('pt');
  const [packSelectedLinkId, setPackSelectedLinkId] = useState<string>('');
  const [organicPack, setOrganicPack] = useState<OrganicDiscoveryPack | null>(null);

  // Module 3: Tracked Link Builder
  const [newLinkLabel, setNewLinkLabel] = useState<string>('Presell Reels Descoberta');
  const [newLinkDest, setNewLinkDest] = useState<string>(defaultProduct?.checkoutUrl || 'https://pay.kiwify.com.br/HE5xbnp');
  const [newLinkSlug, setNewLinkSlug] = useState<string>('');
  const [newLinkChannel, setNewLinkChannel] = useState<TrackedLinkItem['channel']>('instagram_reels');
  const [newLinkCampaign, setNewLinkCampaign] = useState<string>(defaultProduct?.title || 'Campanha Orgânica');
  const [newLinkCapiEvent, setNewLinkCapiEvent] = useState<TrackedLinkItem['capiEventName']>('ViewContent');

  // Module 3B: Manual Lead / CAPI Signal Dispatch
  const [leadName, setLeadName] = useState<string>('');
  const [leadEmail, setLeadEmail] = useState<string>('');
  const [leadPhone, setLeadPhone] = useState<string>('');
  const [leadEventName, setLeadEventName] = useState<'Lead' | 'InitiateCheckout' | 'Purchase'>('Lead');
  const [leadValue, setLeadValue] = useState<number>(defaultProduct?.price || 19.9);
  const [leadChannel, setLeadChannel] = useState<string>('meta_organic');

  // Module 3C: Click filter
  const [clickSearch, setClickSearch] = useState<string>('');
  const [clickChannelFilter, setClickChannelFilter] = useState<string>('all');

  // Module 4: Manual Bridge Queue Entry
  const [queueTitle, setQueueTitle] = useState<string>('');
  const [queueChannel, setQueueChannel] = useState<BridgeQueueItem['channel']>('instagram_reels');
  const [queueHook, setQueueHook] = useState<string>('');
  const [queueCaption, setQueueCaption] = useState<string>('');
  const [queueTrackedUrl, setQueueTrackedUrl] = useState<string>('');
  const [queueMediaUrl, setQueueMediaUrl] = useState<string>('');

  // Module 1C: Batch Campaign Creator (Criação em Lote)
  const [batchRows, setBatchRows] = useState<BatchCampaignDraft[]>(() => [
    {
      id: `batch-init-1`,
      name: '[BR] 100 Slides em Inglês A1 — Professores e Iniciantes',
      objective: 'OUTCOME_LEADS',
      countriesRaw: 'BR, PT',
      dailyBudgetBrl: 20,
      destinationUrl: defaultProduct?.checkoutUrl || 'https://pay.kiwify.com.br/HE5xbnp',
      headline: '100 Slides Prontos de Inglês A1 — Use Ainda Hoje',
      primaryText:
        'Economize horas preparando aulas. 100 slides visuais nível A1 organizados passo a passo com acesso digital imediato.',
      status: 'idle',
    },
  ]);
  const [batchAutoCreateLinks, setBatchAutoCreateLinks] = useState<boolean>(true);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);

  const showNotice = (kind: 'success' | 'error' | 'info', message: string) => {
    setFeedback({ kind, message });
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showNotice('error', 'Não foi possível copiar automaticamente. Selecione o texto manualmente.');
    }
  };

  const SETTINGS_LS_KEY = 'autoviral_traffic_hub_settings_v1';

  const loadHubState = async () => {
    let cachedSettings: Partial<TrafficHubSettings> = {};
    try {
      const raw = localStorage.getItem(SETTINGS_LS_KEY);
      if (raw) cachedSettings = JSON.parse(raw) as Partial<TrafficHubSettings>;
    } catch {
      cachedSettings = {};
    }

    try {
      const resp = await fetch('/api/traffic/state');
      const data = await resp.json();
      if (data.success) {
        if (data.baseOrigin) setBaseOrigin(data.baseOrigin);
        if (data.metaEnvStatus) setMetaEnvStatus(data.metaEnvStatus);
        if (data.settings) {
          const merged: TrafficHubSettings = {
            adAccountId: data.settings.adAccountId || cachedSettings.adAccountId || data.metaEnvStatus?.envDefaults?.adAccountId || '',
            pixelId: data.settings.pixelId || cachedSettings.pixelId || data.metaEnvStatus?.envDefaults?.pixelId || '',
            pageId: data.settings.pageId || cachedSettings.pageId || data.metaEnvStatus?.envDefaults?.pageId || '',
            igBusinessId: data.settings.igBusinessId || cachedSettings.igBusinessId || data.metaEnvStatus?.envDefaults?.igBusinessId || '',
            googleTagId: data.settings.googleTagId || cachedSettings.googleTagId || '',
            googleConversionLabel: data.settings.googleConversionLabel || cachedSettings.googleConversionLabel || '',
            outboundWebhookUrl: data.settings.outboundWebhookUrl || cachedSettings.outboundWebhookUrl || '',
            testEventCode: data.settings.testEventCode || cachedSettings.testEventCode || '',
            autoFireCapiOnClick:
              typeof data.settings.autoFireCapiOnClick === 'boolean'
                ? data.settings.autoFireCapiOnClick
                : cachedSettings.autoFireCapiOnClick ?? true,
          };
          setSettings(merged);
        }
        setLinks(Array.isArray(data.links) ? data.links : []);
        setClicks(Array.isArray(data.clicks) ? data.clicks : []);
        setLeads(Array.isArray(data.leads) ? data.leads : []);
        setSavedCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
        setQueue(Array.isArray(data.queue) ? data.queue : []);
        setBridgeLogs(Array.isArray(data.bridgeLogs) ? data.bridgeLogs : []);
      }
    } catch {
      if (Object.keys(cachedSettings).length > 0) {
        setSettings((prev) => ({ ...prev, ...cachedSettings }));
      }
      showNotice('error', 'Erro ao carregar o estado da Central de Tráfego.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHubState();
  }, []);

  const totals = useMemo(() => {
    const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
    const uniqueClicks = links.reduce((sum, l) => sum + l.uniqueVisitors, 0);
    const capiSentCount =
      leads.filter((l) => l.capiStatus === 'sent').length + clicks.filter((c) => c.capiDispatched).length;
    const queuedCount = queue.filter((q) => q.status === 'queued').length;
    return {
      totalClicks,
      uniqueClicks,
      totalLeads: leads.length,
      capiSentCount,
      campaignsCount: savedCampaigns.length,
      queuedCount,
    };
  }, [links, leads, clicks, savedCampaigns, queue]);

  const filteredClicks = useMemo(() => {
    const q = clickSearch.trim().toLowerCase();
    return clicks.filter((c) => {
      if (clickChannelFilter !== 'all' && c.channel !== clickChannelFilter) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        c.campaignName.toLowerCase().includes(q) ||
        c.utmSource.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
      );
    });
  }, [clicks, clickSearch, clickChannelFilter]);

  const handleSelectExistingProduct = (productId: string) => {
    const found = existingCampaigns.find((c) => c.id === productId);
    if (!found) return;
    setCampName(`Captação Leads — ${found.title}`);
    setCampHeadline(found.headline || found.title);
    setCampPrimaryText(found.subheadline || found.painPointTargeted || '');
    if (found.checkoutUrl) {
      setCampDestUrl(found.checkoutUrl);
      setNewLinkDest(found.checkoutUrl);
      setFreeDestUrl(found.checkoutUrl);
    }
    if (found.imageUrl) {
      setCampImageUrl(found.imageUrl);
      setOrganicImageUrl(found.imageUrl);
      setFreeImageUrl(found.imageUrl);
      setPreviewImgError(false);
    }
    const formattedPrice = `R$ ${found.price.toFixed(2).replace('.', ',')}`;
    setFreeProductName(found.title);
    setFreeAudience(found.targetAudience || 'Público interessado');
    setFreePrice(formattedPrice);
    setFreePosts(buildSevenDayFreePosts(found.title, found.targetAudience || 'Público interessado', formattedPrice, freeLang));
    setPackProductName(found.title);
    setPackNiche(found.nicheLabel || found.niche);
    setPackAudience(found.targetAudience || 'Público interessado');
    setPackPrice(formattedPrice);
    setNewLinkCampaign(found.title);
    setLeadValue(found.price || 19.9);
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusyAction('save_settings');
    try {
      try {
        localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(settings));
      } catch {
        // Ignore storage errors
      }
      const resp = await fetch('/api/traffic/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Falha ao salvar configurações.');
      } else {
        setSettings(data.settings);
        try {
          localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(data.settings));
        } catch {
          // Ignore storage errors
        }
        showNotice('success', 'IDs oficiais e configurações de rastreamento salvos.');
      }
    } catch {
      showNotice('error', 'Erro de comunicação ao salvar configurações.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyMeta = async () => {
    setBusyAction('verify_meta');
    try {
      const resp = await fetch('/api/traffic/meta/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adAccountId: settings.adAccountId }),
      });
      const data = await resp.json();
      if (data.success && data.connected) {
        setMetaVerifyResult({
          connected: true,
          userName: data.user?.name,
          adAccountName: data.adAccount?.name,
          adAccountStatus: data.adAccount?.status,
          pages: data.pages || [],
        });
        showNotice('success', `Conectado à Meta Graph API v21.0 (${data.user?.name || 'Conta verificada'}).`);
      } else {
        setMetaVerifyResult({ connected: false });
        showNotice('info', data.error || 'Adicione META_ACCESS_TOKEN nos Secrets para ativar a API oficial.');
      }
    } catch {
      showNotice('error', 'Não foi possível testar a conexão com a Meta API.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFetchLiveMonitor = async () => {
    setBusyAction('live_monitor');
    try {
      const resp = await fetch('/api/traffic/meta/live-monitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adAccountId: settings.adAccountId,
          pageId: settings.pageId,
          igBusinessId: settings.igBusinessId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Não foi possível consultar o status ao vivo na Meta.');
      } else {
        setLiveMonitor({
          adAccountId: data.adAccountId,
          adsManagerUrl: data.adsManagerUrl,
          liveCampaigns: Array.isArray(data.liveCampaigns) ? data.liveCampaigns : [],
          facebookPosts: Array.isArray(data.facebookPosts) ? data.facebookPosts : [],
          scheduledFacebookPosts: Array.isArray(data.scheduledFacebookPosts) ? data.scheduledFacebookPosts : [],
          instagramPosts: Array.isArray(data.instagramPosts) ? data.instagramPosts : [],
          warnings: data.warnings || {},
          checkedAt: data.checkedAt || new Date().toISOString(),
        });
        const activeCount = (Array.isArray(data.liveCampaigns) ? data.liveCampaigns : []).filter(
          (c: LiveMetaCampaign) => String(c.effectiveStatus).toUpperCase() === 'ACTIVE'
        ).length;
        const schedCount = Array.isArray(data.scheduledFacebookPosts) ? data.scheduledFacebookPosts.length : 0;
        showNotice(
          'success',
          `Consulta ao vivo concluída: ${activeCount} campanha(s) ATIVA(S), ${(data.facebookPosts || []).length} post(s) no Facebook${
            schedCount > 0 ? ` (${schedCount} agendados)` : ''
          } e ${(data.instagramPosts || []).length} no Instagram.`
        );
      }
    } catch {
      showNotice('error', 'Erro de rede ao consultar o Monitor Ao Vivo da Meta.');
    } finally {
      setBusyAction(null);
    }
  };

  const toggleCountry = (code: string) => {
    setCampCountries((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]
    );
  };

  const handleCreateCampaign = async (publishToMeta: boolean) => {
    setBusyAction(publishToMeta ? 'publish_meta_campaign' : 'save_campaign');
    try {
      const linkedShort = links.find((l) => l.id === campSelectedLinkId)?.shortUrl;
      const resp = await fetch('/api/traffic/meta/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: campName,
          platform: 'meta_api',
          objective: campObjective,
          countryCodes: campCountries,
          ageMin: campAgeMin,
          ageMax: campAgeMax,
          dailyBudgetBrl: campDailyBudget,
          interests: campInterests
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          headline: campHeadline,
          primaryText: campPrimaryText,
          callToAction: campCta,
          destinationUrl: linkedShort || campDestUrl,
          trackedShortUrl: linkedShort,
          adAccountId: settings.adAccountId,
          pixelId: settings.pixelId,
          publishToMeta,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Erro ao criar campanha.');
      } else {
        await loadHubState();
        if (data.metaWarning) {
          showNotice('info', data.metaWarning);
        } else if (data.campaign?.metaCampaignId) {
          showNotice(
            'success',
            `Campanha criada PAUSADA na Meta API (ID ${data.campaign.metaCampaignId}${
              data.campaign.metaAdSetId ? ` · Conjunto ${data.campaign.metaAdSetId}` : ''
            }). Revise no Gerenciador antes de ativar.`
          );
        } else {
          showNotice('success', 'Blueprint completo de campanha salvo.');
        }
      }
    } catch {
      showNotice('error', 'Falha ao salvar campanha.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    await fetch(`/api/traffic/meta/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setSavedCampaigns((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddBatchRow = () => {
    if (batchRows.length >= 15) {
      showNotice('info', 'Limite máximo de 15 campanhas por lote para respeitar a cadência segura da Meta API.');
      return;
    }
    setBatchRows((prev) => [
      ...prev,
      {
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${campName || 'Nova Campanha'} #${prev.length + 1}`,
        objective: campObjective,
        countriesRaw: campCountries.join(', '),
        dailyBudgetBrl: campDailyBudget,
        destinationUrl: campDestUrl,
        headline: campHeadline,
        primaryText: campPrimaryText,
        status: 'idle',
      },
    ]);
  };

  const handleBatchFromCurrent3Markets = () => {
    const baseName = (campName || 'Oferta Digital').replace(/^\[(BR|EN|ES|EN Global|ES Latam)\]\s*/i, '').trim();
    const markets: Array<{ tag: string; countries: string; headline: string; text: string }> = [
      {
        tag: '[BR]',
        countries: 'BR, PT',
        headline: campHeadline || `${baseName} — Acesso Imediato`,
        text: campPrimaryText || 'Material digital pronto para baixar e usar hoje mesmo. Clique em Saiba mais para ver a prévia.',
      },
      {
        tag: '[EN Global]',
        countries: 'US, CA, GB, AU',
        headline: `${baseName} — Instant Digital Pack`.slice(0, 120),
        text: `Save hours every week with ${baseName}. Ready-to-use digital templates with instant access. Tap Learn More to preview inside.`,
      },
      {
        tag: '[ES Latam]',
        countries: 'ES, MX',
        headline: `${baseName} — Acceso Digital Inmediato`.slice(0, 120),
        text: `Ahorra horas cada semana con ${baseName}. Material digital organizado y listo para usar hoy. Haz clic en Más información para ver la vista previa.`,
      },
    ];
    setBatchRows(
      markets.map((m, idx) => ({
        id: `batch-mkt-${Date.now()}-${idx}`,
        name: `${m.tag} ${baseName}`,
        objective: campObjective,
        countriesRaw: m.countries,
        dailyBudgetBrl: campDailyBudget,
        destinationUrl: campDestUrl,
        headline: m.headline,
        primaryText: m.text,
        status: 'idle',
      }))
    );
    showNotice('success', 'Lote preenchido com 3 mercados (Brasil/PT, EUA/UK/CA/AU e Espanha/México).');
  };

  const handleBatchFromSavedProducts = () => {
    if (existingCampaigns.length === 0) {
      showNotice('info', 'Nenhum produto salvo encontrado nas suas campanhas.');
      return;
    }
    const imported: BatchCampaignDraft[] = existingCampaigns.slice(0, 12).map((p, idx) => ({
      id: `batch-prod-${Date.now()}-${idx}`,
      name: `[BR] ${p.title}`,
      objective: campObjective,
      countriesRaw: 'BR',
      dailyBudgetBrl: campDailyBudget,
      destinationUrl: p.checkoutUrl || campDestUrl,
      headline: p.headline || p.title,
      primaryText: p.subheadline || p.painPointTargeted || campPrimaryText,
      status: 'idle',
    }));
    setBatchRows(imported);
    showNotice('success', `${imported.length} produto(s) importado(s) para a fila de criação em lote.`);
  };

  const handleUpdateBatchRow = (id: string, patch: Partial<BatchCampaignDraft>) => {
    setBatchRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleRemoveBatchRow = (id: string) => {
    setBatchRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRunBatchCampaigns = async (publishToMeta: boolean) => {
    const validRows = batchRows.filter((r) => r.name.trim() && r.destinationUrl.trim()).slice(0, 15);
    if (validRows.length === 0) {
      showNotice('error', 'Adicione ao menos 1 linha com nome e URL de destino válida antes de executar o lote.');
      return;
    }

    setBusyAction(publishToMeta ? 'batch_meta' : 'batch_local');
    setBatchProgress({ current: 0, total: validRows.length });

    let metaCreatedCount = 0;
    let savedOnlyCount = 0;
    let errorCount = 0;

    for (let i = 0; i < validRows.length; i += 1) {
      const row = validRows[i];
      setBatchProgress({ current: i + 1, total: validRows.length });
      handleUpdateBatchRow(row.id, { status: 'running', resultNote: 'Processando...' });

      const parsedCountries = row.countriesRaw
        .split(/[\s,;]+/)
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{2}$/.test(c));
      const finalCountries = parsedCountries.length > 0 ? parsedCountries : ['BR'];

      let trackedShortUrl: string | undefined;
      if (batchAutoCreateLinks) {
        try {
          const linkResp = await fetch('/api/traffic/links', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              label: row.name.slice(0, 80),
              destinationUrl: row.destinationUrl,
              channel: publishToMeta ? 'meta_ads' : 'meta_organic',
              campaignName: row.name,
              utmSource: publishToMeta ? 'meta_ads' : 'meta_organic',
              utmMedium: publishToMeta ? 'cpc' : 'organic',
              utmCampaign: row.name,
              utmContent: `lote-${i + 1}`,
              capiEventName: 'ViewContent',
            }),
          });
          const linkJson = await linkResp.json();
          if (linkResp.ok && linkJson.success && linkJson.link?.shortUrl) {
            trackedShortUrl = linkJson.link.shortUrl;
          }
        } catch {
          // Proceed with direct URL if tracked link creation fails
        }
      }

      try {
        const resp = await fetch('/api/traffic/meta/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: row.name,
            platform: 'meta_api',
            objective: row.objective,
            countryCodes: finalCountries,
            ageMin: campAgeMin,
            ageMax: campAgeMax,
            dailyBudgetBrl: row.dailyBudgetBrl,
            interests: campInterests
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            headline: row.headline,
            primaryText: row.primaryText,
            callToAction: campCta,
            destinationUrl: trackedShortUrl || row.destinationUrl,
            trackedShortUrl,
            adAccountId: settings.adAccountId,
            pixelId: settings.pixelId,
            publishToMeta,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          errorCount += 1;
          handleUpdateBatchRow(row.id, { status: 'error', resultNote: data.error || 'Erro ao criar' });
        } else if (data.campaign?.metaCampaignId) {
          metaCreatedCount += 1;
          handleUpdateBatchRow(row.id, {
            status: data.metaWarning ? 'warning' : 'done',
            resultNote: data.metaWarning
              ? `Meta ID ${data.campaign.metaCampaignId} · ${data.metaWarning}`
              : `Meta ID ${data.campaign.metaCampaignId}${data.campaign.metaAdSetId ? ` · Conj. ${data.campaign.metaAdSetId}` : ''}`,
          });
        } else {
          savedOnlyCount += 1;
          handleUpdateBatchRow(row.id, {
            status: data.metaWarning ? 'warning' : 'done',
            resultNote: data.metaWarning || (trackedShortUrl ? 'Blueprint + link rastreado salvos' : 'Blueprint salvo'),
          });
        }
      } catch {
        errorCount += 1;
        handleUpdateBatchRow(row.id, { status: 'error', resultNote: 'Falha de rede' });
      }

      // Gentle pacing between official Meta API calls
      if (i < validRows.length - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    await loadHubState();
    setBatchProgress(null);
    setBusyAction(null);

    if (publishToMeta) {
      showNotice(
        errorCount === 0 ? 'success' : 'info',
        `Lote finalizado: ${metaCreatedCount} criada(s) pausada(s) na Meta API, ${savedOnlyCount} blueprint(s) local(is)${
          errorCount > 0 ? `, ${errorCount} erro(s)` : ''
        }.`
      );
    } else {
      showNotice('success', `Lote salvo: ${savedOnlyCount} blueprint(s) pronto(s)${errorCount > 0 ? ` (${errorCount} erro)` : ''}.`);
    }
  };

  const handlePublishOrganicMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('publish_organic');
    try {
      const scheduledIso =
        organicTarget === 'facebook_page' && organicScheduleLocal ? new Date(organicScheduleLocal).toISOString() : undefined;
      const resp = await fetch('/api/traffic/meta/publish-organic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: organicTarget,
          message: organicMessage,
          linkUrl: organicLinkUrl,
          imageUrl: organicImageUrl,
          scheduledPublishTime: scheduledIso,
          pageId: settings.pageId,
          igBusinessId: settings.igBusinessId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Não foi possível publicar via Graph API.');
      } else if (data.scheduled) {
        showNotice(
          'success',
          `Post agendado GRATUITAMENTE na sua Página Facebook para ${formatDateTime(data.scheduledFor)} (Post ID: ${data.postId}).`
        );
      } else {
        showNotice(
          'success',
          `Publicação orgânica enviada com sucesso via Graph API${data.withPhoto ? ' (com imagem)' : ''} (Post ID: ${data.postId}).`
        );
      }
    } catch {
      showNotice('error', 'Erro ao comunicar com a API de publicação orgânica.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateFreeWeek = () => {
    setFreePosts(buildSevenDayFreePosts(freeProductName, freeAudience, freePrice, freeLang));
    showNotice('success', `Plano semanal gratuito (7 posts em ${freeLang.toUpperCase()}) gerado para "${freeProductName}".`);
  };

  const handleUpdateFreePost = (id: string, patch: Partial<FreeOrganicPostDraft>) => {
    setFreePosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const ensureTrackedUrlForFreePost = async (post: FreeOrganicPostDraft, channel: TrackedLinkItem['channel']): Promise<string> => {
    if (post.trackedUrl) return post.trackedUrl;
    if (!freeAutoCreateLinks || !isSafeExternalHref(freeDestUrl)) return freeDestUrl;
    try {
      const resp = await fetch('/api/traffic/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: `Grátis Dia ${post.dayNumber} — ${freeProductName}`.slice(0, 95),
          destinationUrl: freeDestUrl,
          channel,
          campaignName: `Organico Gratuito — ${freeProductName}`,
          utmSource: channel,
          utmMedium: 'organic_free',
          utmCampaign: freeProductName,
          utmContent: `dia-${post.dayNumber}`,
          capiEventName: 'ViewContent',
        }),
      });
      const data = await resp.json();
      if (resp.ok && data.success && data.link?.shortUrl) {
        handleUpdateFreePost(post.id, { trackedUrl: data.link.shortUrl });
        return data.link.shortUrl;
      }
    } catch {
      // Fallback to direct destination URL
    }
    return freeDestUrl;
  };

  const handlePublishSingleFreePost = async (post: FreeOrganicPostDraft, mode: 'fb_now' | 'fb_schedule' | 'ig_now') => {
    setBusyAction(`free_${mode}_${post.id}`);
    handleUpdateFreePost(post.id, { status: 'running', resultNote: 'Enviando...' });
    try {
      const trackedUrl = await ensureTrackedUrlForFreePost(
        post,
        mode === 'ig_now' ? 'instagram_reels' : 'meta_organic'
      );
      const scheduledIso =
        mode === 'fb_schedule' && post.scheduleLocal ? new Date(post.scheduleLocal).toISOString() : undefined;
      const resp = await fetch('/api/traffic/meta/publish-organic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: mode === 'ig_now' ? 'instagram_business' : 'facebook_page',
          message: post.caption,
          linkUrl: trackedUrl,
          imageUrl: isSafeExternalHref(freeImageUrl) ? freeImageUrl : undefined,
          scheduledPublishTime: scheduledIso,
          pageId: settings.pageId,
          igBusinessId: settings.igBusinessId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        handleUpdateFreePost(post.id, { status: 'error', resultNote: data.error || 'Erro ao publicar' });
        showNotice('error', data.error || 'Não foi possível enviar o post gratuito.');
      } else {
        handleUpdateFreePost(post.id, {
          status: data.scheduled ? 'scheduled' : 'published',
          trackedUrl,
          permalink: data.permalink,
          resultNote: data.scheduled
            ? `Agendado grátis p/ ${formatDateTime(data.scheduledFor)}`
            : mode === 'ig_now'
            ? `Publicado no Instagram (ID ${data.postId})`
            : `No ar no Facebook${data.withPhoto ? ' c/ foto' : ''}`,
        });
        await loadHubState();
        showNotice(
          'success',
          data.scheduled
            ? `Dia ${post.dayNumber} agendado gratuitamente no Facebook para ${formatDateTime(data.scheduledFor)}.`
            : `Dia ${post.dayNumber} publicado gratuitamente${mode === 'ig_now' ? ' no Instagram' : ' no Facebook'}!`
        );
      }
    } catch {
      handleUpdateFreePost(post.id, { status: 'error', resultNote: 'Falha de rede' });
      showNotice('error', 'Erro de rede ao publicar post orgânico.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleAllFreeWeek = async () => {
    if (!settings.pageId) {
      showNotice('error', 'Preencha e salve o Facebook Page ID na aba 02 antes de agendar a semana grátis.');
      return;
    }
    setBusyAction('free_schedule_all');
    setFreeBatchProgress({ current: 0, total: freePosts.length });
    let okCount = 0;
    let errCount = 0;

    for (let i = 0; i < freePosts.length; i += 1) {
      const post = freePosts[i];
      setFreeBatchProgress({ current: i + 1, total: freePosts.length });
      handleUpdateFreePost(post.id, { status: 'running', resultNote: 'Agendando...' });
      try {
        const trackedUrl = await ensureTrackedUrlForFreePost(post, 'meta_organic');
        const scheduledIso = post.scheduleLocal ? new Date(post.scheduleLocal).toISOString() : undefined;
        const resp = await fetch('/api/traffic/meta/publish-organic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: 'facebook_page',
            message: post.caption,
            linkUrl: trackedUrl,
            imageUrl: isSafeExternalHref(freeImageUrl) ? freeImageUrl : undefined,
            scheduledPublishTime: scheduledIso,
            pageId: settings.pageId,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          errCount += 1;
          handleUpdateFreePost(post.id, { status: 'error', resultNote: data.error || 'Erro ao agendar' });
        } else {
          okCount += 1;
          handleUpdateFreePost(post.id, {
            status: 'scheduled',
            trackedUrl,
            resultNote: `Agendado grátis p/ ${formatDateTime(data.scheduledFor)}`,
          });
        }
      } catch {
        errCount += 1;
        handleUpdateFreePost(post.id, { status: 'error', resultNote: 'Falha de rede' });
      }
      if (i < freePosts.length - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    await loadHubState();
    setFreeBatchProgress(null);
    setBusyAction(null);
    showNotice(
      errCount === 0 ? 'success' : 'info',
      `Agendamento gratuito finalizado: ${okCount} post(s) agendado(s) na Página Facebook (R$ 0)${
        errCount > 0 ? ` · ${errCount} erro(s)` : ''
      }.`
    );
  };

  const handleQueueAllFreeWeek = async () => {
    setBusyAction('free_queue_all');
    let okCount = 0;
    for (const post of freePosts) {
      const trackedUrl = await ensureTrackedUrlForFreePost(post, 'external_app');
      try {
        const resp = await fetch('/api/traffic/bridge/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `${post.angle} — ${freeProductName}`,
            channel: 'multi_channel',
            hook: post.angle,
            caption: post.caption,
            hashtags: [],
            trackedUrl,
            mediaUrl: isSafeExternalHref(freeImageUrl) ? freeImageUrl : undefined,
            campaignName: freeProductName,
          }),
        });
        const data = await resp.json();
        if (resp.ok && data.success) okCount += 1;
      } catch {
        // continue
      }
    }
    await loadHubState();
    setBusyAction(null);
    showNotice('success', `${okCount} post(s) gratuito(s) enviado(s) com link rastreado para a Fila do App Externo.`);
  };

  const handleGenerateOrganicPack = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('generate_pack');
    try {
      const selectedLink = links.find((l) => l.id === packSelectedLinkId);
      const trackedUrl = selectedLink?.shortUrl || campDestUrl;
      const resp = await fetch('/api/traffic/organic-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: packProductName,
          niche: packNiche,
          audience: packAudience,
          priceText: packPrice,
          language: packLang,
          trackedUrl,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Erro ao gerar pacote de alcance.');
      } else {
        setOrganicPack(data.pack);
        showNotice(
          'success',
          data.generatedByAi
            ? 'Pacote de Descoberta Orgânica + Google Ads gerado com IA.'
            : 'Pacote estruturado de Descoberta Orgânica + Google Ads pronto.'
        );
      }
    } catch {
      showNotice('error', 'Erro ao gerar pacote orgânico.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadGoogleAdsCsv = () => {
    if (!organicPack) return;
    const selectedLink = links.find((l) => l.id === packSelectedLinkId);
    const finalUrl = selectedLink?.shortUrl || campDestUrl;
    const campaignTitle = `Search — ${packProductName}`;
    const adGroupTitle = `${packNiche} — Intenção de Compra`;

    const headers = [
      'Campaign',
      'Ad Group',
      'Keyword',
      'Criterion Type',
      'Headline 1',
      'Headline 2',
      'Headline 3',
      'Headline 4',
      'Headline 5',
      'Headline 6',
      'Description 1',
      'Description 2',
      'Description 3',
      'Final URL',
    ];

    const rows: string[][] = [];
    // Keyword rows (Phrase & Exact for clean intent targeting)
    for (const kw of organicPack.googleAdsKeywords) {
      rows.push([campaignTitle, adGroupTitle, kw, 'Phrase', '', '', '', '', '', '', '', '', '', finalUrl]);
      rows.push([campaignTitle, adGroupTitle, kw, 'Exact', '', '', '', '', '', '', '', '', '', finalUrl]);
    }
    // Responsive Search Ad row
    const h = organicPack.googleAdsHeadlines;
    const d = organicPack.googleAdsDescriptions;
    rows.push([
      campaignTitle,
      adGroupTitle,
      '',
      '',
      (h[0] || '').slice(0, 30),
      (h[1] || '').slice(0, 30),
      (h[2] || '').slice(0, 30),
      (h[3] || '').slice(0, 30),
      (h[4] || '').slice(0, 30),
      (h[5] || '').slice(0, 30),
      (d[0] || '').slice(0, 90),
      (d[1] || '').slice(0, 90),
      (d[2] || '').slice(0, 90),
      finalUrl,
    ]);

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `google-ads-editor-${packProductName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('success', 'CSV compatível com Google Ads Editor baixado.');
  };

  const handleSaveGoogleCampaignBlueprint = async () => {
    if (!organicPack) return;
    setBusyAction('save_google_blueprint');
    try {
      const selectedLink = links.find((l) => l.id === packSelectedLinkId);
      const resp = await fetch('/api/traffic/meta/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Google Search — ${packProductName}`,
          platform: 'google_ads',
          objective: 'OUTCOME_LEADS',
          countryCodes: packLang === 'en' ? ['US', 'CA', 'GB', 'AU'] : packLang === 'es' ? ['ES', 'MX'] : ['BR'],
          dailyBudgetBrl: 25,
          headline: organicPack.googleAdsHeadlines[0] || packProductName,
          primaryText: organicPack.googleAdsDescriptions[0] || '',
          destinationUrl: selectedLink?.shortUrl || campDestUrl,
          trackedShortUrl: selectedLink?.shortUrl,
          googleKeywords: organicPack.googleAdsKeywords,
          googleHeadlines: organicPack.googleAdsHeadlines,
          googleDescriptions: organicPack.googleAdsDescriptions,
          publishToMeta: false,
        }),
      });
      const data = await resp.json();
      if (data.success) {
        await loadHubState();
        showNotice('success', 'Estrutura Google Ads salva no histórico de campanhas.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleQueueContentForExternalApp = async (payload: {
    title: string;
    channel: BridgeQueueItem['channel'];
    hook: string;
    caption: string;
    hashtags: string[];
    trackedUrl: string;
    mediaUrl?: string;
    campaignName: string;
  }) => {
    setBusyAction('queue_item');
    try {
      const resp = await fetch('/api/traffic/bridge/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Erro ao adicionar conteúdo na fila.');
      } else {
        await loadHubState();
        showNotice('success', `"${payload.title}" enviado para a fila do seu app externo.`);
      }
    } catch {
      showNotice('error', 'Falha de rede ao adicionar à fila.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTrackedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create_link');
    try {
      const resp = await fetch('/api/traffic/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: newLinkLabel,
          destinationUrl: newLinkDest,
          customCode: newLinkSlug,
          channel: newLinkChannel,
          campaignName: newLinkCampaign,
          utmSource: newLinkChannel,
          utmMedium: newLinkChannel.includes('ads') ? 'cpc' : 'organic',
          utmCampaign: newLinkCampaign,
          utmContent: newLinkLabel,
          capiEventName: newLinkCapiEvent,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Não foi possível criar o link.');
      } else {
        setNewLinkSlug('');
        await loadHubState();
        showNotice('success', `Link rastreado criado: ${data.link.shortUrl}`);
      }
    } catch {
      showNotice('error', 'Erro ao criar link rastreado.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteLink = async (id: string) => {
    await fetch(`/api/traffic/links/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const handleSendCapiLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('send_capi');
    try {
      const resp = await fetch('/api/traffic/capi/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: leadName || 'Lead Presell',
          email: leadEmail,
          phone: leadPhone,
          eventName: leadEventName,
          value: leadValue,
          currency: 'BRL',
          sourceChannel: leadChannel,
          campaignName: campName,
          eventSourceUrl: links[0]?.shortUrl || campDestUrl,
          pixelId: settings.pixelId,
          testEventCode: settings.testEventCode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        showNotice('error', data.error || 'Erro ao registrar lead.');
      } else {
        setLeadName('');
        setLeadEmail('');
        setLeadPhone('');
        await loadHubState();
        if (data.capi?.ok) {
          showNotice('success', `Evento "${leadEventName}" registrado e enviado para a Meta Conversions API (CAPI).`);
        } else {
          showNotice(
            'info',
            `Lead registrado no painel. Sinal CAPI pendente: ${data.capi?.detail || 'configure META_ACCESS_TOKEN e Pixel ID.'}`
          );
        }
      }
    } catch {
      showNotice('error', 'Erro de rede ao enviar sinal CAPI.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDispatchWebhook = async (opts: { itemId?: string; isTest?: boolean }) => {
    setBusyAction(opts.isTest ? 'test_webhook' : 'send_webhook');
    try {
      const resp = await fetch('/api/traffic/bridge/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: settings.outboundWebhookUrl,
          itemId: opts.itemId,
          isTest: opts.isTest,
        }),
      });
      const data = await resp.json();
      await loadHubState();
      if (resp.ok && data.success) {
        showNotice('success', data.summary || 'Webhook entregue ao app externo.');
      } else {
        showNotice('error', data.error || data.summary || 'Falha na entrega do webhook.');
      }
    } catch {
      showNotice('error', 'Erro de rede ao acionar o webhook externo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteQueueItem = async (id: string) => {
    await fetch(`/api/traffic/bridge/queue/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setQueue((prev) => prev.filter((q) => q.id !== id));
  };

  const handleManualQueueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleQueueContentForExternalApp({
      title: queueTitle,
      channel: queueChannel,
      hook: queueHook,
      caption: queueCaption,
      hashtags: [],
      trackedUrl: queueTrackedUrl || links[0]?.shortUrl || campDestUrl,
      mediaUrl: queueMediaUrl || undefined,
      campaignName: campName,
    });
    setQueueTitle('');
    setQueueHook('');
    setQueueCaption('');
    setQueueMediaUrl('');
  };

  const trackingTagSnippet = useMemo(() => {
    const px = settings.pixelId || 'SEU_PIXEL_ID_META';
    const gt = settings.googleTagId || 'AW-SEU_GOOGLE_TAG_ID';
    const gl = settings.googleConversionLabel || 'SEU_CONVERSION_LABEL';
    return `<!-- Meta Pixel + Google Tag (Colar no <head> da sua Presell) -->
<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${px}');
fbq('track', 'PageView');
</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=${gt}"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gt}');
// Chamar no clique do botão da oferta ou captura de lead:
// fbq('track', 'Lead');
// gtag('event', 'conversion', { send_to: '${gt}/${gl}' });
</script>`;
  }, [settings.pixelId, settings.googleTagId, settings.googleConversionLabel]);

  const pullQueueUrl = `${baseOrigin}/api/traffic/bridge/queue?status=queued`;
  const inboundCallbackUrl = `${baseOrigin}/api/traffic/bridge/inbound`;

  const activeTrackedLink = useMemo(
    () => links.find((l) => l.id === campSelectedLinkId),
    [links, campSelectedLinkId]
  );
  const previewDestinationUrl = activeTrackedLink?.shortUrl || campDestUrl;
  const previewCtaLabel = CTA_LABELS[campCta] || 'Saiba mais';
  const previewImageValid = isSafeImageSrc(campImageUrl) && !previewImgError;
  const previewChecklist = useMemo(() => {
    const hasImage = previewImageValid;
    const hasCopy = campHeadline.trim().length >= 6 && campPrimaryText.trim().length >= 30;
    const hasCta = hasSalesOrLeadCta(`${campHeadline} ${campPrimaryText}`, previewCtaLabel);
    const hasTracked = Boolean(activeTrackedLink || /\/api\/t\//i.test(previewDestinationUrl));
    const passedCount = [hasImage, hasCopy, hasCta, hasTracked].filter(Boolean).length;
    return { hasImage, hasCopy, hasCta, hasTracked, passedCount };
  }, [previewImageValid, campHeadline, campPrimaryText, previewCtaLabel, activeTrackedLink, previewDestinationUrl]);

  const cleanAdAccountId = settings.adAccountId.replace(/^act_/i, '').replace(/[^\d]/g, '');
  const directAdsManagerUrl = cleanAdAccountId
    ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${cleanAdAccountId}`
    : '';

  return (
    <div className="space-y-6 pb-10">
      {/* Top Workspace Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-400">
            API Oficial Meta v21.0 · Google Ads &amp; Descoberta · Rastreio CAPI · Ponte Externa
          </p>
          <h2 className="text-2xl font-bold text-white tracking-tight text-balance">
            Central de Tráfego Orgânico, Campanhas e Rastreamento
          </h2>
          <p className="text-sm text-slate-400 max-w-3xl">
            Crie campanhas completas via API oficial da Meta, gere pacotes de alcance orgânico e Google Ads sem depender de curtidas ou comentários, rastreie cada clique com sinais CAPI para os algoritmos e envie tudo pronto para o seu app externo de postagens.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {existingCampaigns.length > 0 && (
            <select
              aria-label="Preencher com produto existente"
              onChange={(e) => handleSelectExistingProduct(e.target.value)}
              defaultValue=""
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2.5 focus:outline-none focus:border-emerald-500 max-w-[240px]"
            >
              <option value="" disabled>
                Importar produto salvo...
              </option>
              {existingCampaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadHubState()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar Dados</span>
          </button>
        </div>
      </div>

      {/* Live Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-4 px-4 py-3 rounded-xl border text-sm ${
            feedback.kind === 'success'
              ? 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
              : feedback.kind === 'error'
              ? 'bg-rose-950/50 border-rose-800 text-rose-200'
              : 'bg-amber-950/40 border-amber-800 text-amber-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPI Strip — Full-Width Tabular Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Cliques Rastreados</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">{totals.totalClicks}</div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{totals.uniqueClicks} visitantes únicos</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Leads Capturados</div>
          <div className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1">{totals.totalLeads}</div>
          <div className="text-xs text-slate-500 mt-1">Atribuição real</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Sinais Algoritmo (CAPI)</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">{totals.capiSentCount}</div>
          <div className="text-xs text-slate-500 mt-1">
            {metaEnvStatus.hasCapiToken ? 'Token CAPI ativo' : 'Aguardando Secret'}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Links Presell Ativos</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">{links.length}</div>
          <div className="text-xs text-slate-500 mt-1">UTMs + Redirect 302</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Campanhas Criadas</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">{totals.campaignsCount}</div>
          <div className="text-xs text-slate-500 mt-1">Meta API &amp; Google Ads</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Fila App Externo</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">{totals.queuedCount}</div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{queue.length} itens totais</div>
        </div>
      </div>

      {/* Segmented Workspace Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setSection('free_organic')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
            section === 'free_organic'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>01. Modo Gratuito (R$ 0)</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('meta_campaigns')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
            section === 'meta_campaigns'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>02. Campanhas &amp; Monitor Meta</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('google_organic')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
            section === 'google_organic'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>03. Google &amp; Descoberta</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('tracking_capi')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
            section === 'tracking_capi'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>04. Links, Cliques &amp; CAPI</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('external_bridge')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
            section === 'external_bridge'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Webhook className="w-3.5 h-3.5" />
          <span>05. Ponte App Externo</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 01: 100% FREE ORGANIC ENGINE (R$ 0 EM ANÚNCIOS)               */}
      {/* ===================================================================== */}
      {section === 'free_organic' && (
        <div className="space-y-6">
          {/* Free Engine Setup Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Motor 100% Gratuito — Campanha Orgânica Semanal (R$ 0 em Anúncios)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Em vez de pagar por clique na Meta, gere 7 posts prontos com CTA + link rastreado e <strong className="text-emerald-400">agende todos de uma vez gratuitamente na sua Página do Facebook</strong> pela API oficial (e replique no Instagram, Reels, Shorts e WhatsApp).
                </p>
              </div>
              <button
                type="button"
                onClick={handleRegenerateFreeWeek}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Gerar 7 Posts Gratuitos</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Produto / Oferta Digital</span>
                <input
                  type="text"
                  value={freeProductName}
                  onChange={(e) => setFreeProductName(e.target.value)}
                  placeholder="Ex: 100 Slides em Inglês A1"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Público-Alvo</span>
                <input
                  type="text"
                  value={freeAudience}
                  onChange={(e) => setFreeAudience(e.target.value)}
                  placeholder="Ex: professores, mães, iniciantes"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Preço / Oferta</span>
                  <input
                    type="text"
                    value={freePrice}
                    onChange={(e) => setFreePrice(e.target.value)}
                    placeholder="R$ 19,90"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Idioma</span>
                  <select
                    value={freeLang}
                    onChange={(e) => setFreeLang(e.target.value as 'pt' | 'en' | 'es')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="pt">Português (BR)</option>
                    <option value="en">Inglês (US/UK)</option>
                    <option value="es">Espanhol (Latam)</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
                <span className="text-xs text-slate-400">URL de Destino / Checkout / Presell</span>
                <input
                  type="url"
                  value={freeDestUrl}
                  onChange={(e) => setFreeDestUrl(e.target.value)}
                  placeholder="https://pay.kiwify.com.br/..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs text-slate-400">
                  URL Pública HTTPS da Imagem do Produto (recomendado: multiplica o alcance grátis no FB e habilita 1 clique no IG)
                </span>
                <input
                  type="url"
                  value={freeImageUrl}
                  onChange={(e) => setFreeImageUrl(e.target.value)}
                  placeholder="https://... (ou importe um produto salvo no topo)"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            {/* Bulk Free Action Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-slate-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={freeAutoCreateLinks}
                  onChange={(e) => setFreeAutoCreateLinks(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>Criar 1 link rastreado (/api/t/...) + CAPI para cada dia (mede exatamente qual post gratuito gera cliques)</span>
              </label>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleScheduleAllFreeWeek()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {freeBatchProgress && busyAction === 'free_schedule_all'
                      ? `Agendando ${freeBatchProgress.current} de ${freeBatchProgress.total}...`
                      : `Agendar 7 Dias Grátis na Página FB`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQueueAllFreeWeek()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 transition whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar 7 p/ Fila App Externo</span>
                </button>
              </div>
            </div>
          </div>

          {/* 7-Day Free Posts List */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Calendário Semanal Gratuito (7 Ângulos de Alta Conversão)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Edite o texto ou horário de qualquer dia, publique agora, agende grátis no Facebook ou copie pronto para Reels, YouTube Shorts, Pinterest e WhatsApp.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-emerald-400">Custo: R$ 0,00</span>
            </div>

            <div className="divide-y divide-slate-800">
              {freePosts.map((post) => {
                const copyPayload = `${post.caption}\n\n👉 ${post.trackedUrl || freeDestUrl}`;
                return (
                  <div key={post.id} className="p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    {/* Thumbnail + Day Info (3 cols) */}
                    <div className="lg:col-span-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{post.angle}</span>
                        <span
                          className={`text-[11px] font-medium ${
                            post.status === 'published' || post.status === 'scheduled'
                              ? 'text-emerald-400'
                              : post.status === 'error'
                              ? 'text-rose-400'
                              : post.status === 'running'
                              ? 'text-sky-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {post.status === 'published'
                            ? 'No Ar'
                            : post.status === 'scheduled'
                            ? 'Agendado'
                            : post.status === 'error'
                            ? 'Erro'
                            : post.status === 'running'
                            ? 'Enviando...'
                            : 'Pronto'}
                        </span>
                      </div>

                      <div className="aspect-[16/10] w-full rounded-lg bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
                        {isSafeImageSrc(freeImageUrl) ? (
                          <img
                            src={freeImageUrl}
                            alt={post.angle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="p-3 text-center">
                            <ImageIcon className="w-5 h-5 text-slate-600 mx-auto mb-1" />
                            <div className="text-[11px] text-slate-500">Sem imagem (post texto+link)</div>
                          </div>
                        )}
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>Agendar no FB (grátis)</span>
                        </span>
                        <input
                          type="datetime-local"
                          value={post.scheduleLocal}
                          onChange={(e) => handleUpdateFreePost(post.id, { scheduleLocal: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white"
                        />
                      </label>
                    </div>

                    {/* Editable Caption + Tracked Link + Actions (9 cols) */}
                    <div className="lg:col-span-9 space-y-3">
                      <textarea
                        rows={4}
                        value={post.caption}
                        onChange={(e) => handleUpdateFreePost(post.id, { caption: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-500"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="font-mono text-emerald-400 truncate max-w-md">
                          Link: {post.trackedUrl || `${freeDestUrl} (gerará /api/t/... ao enviar)`}
                        </div>
                        <div className="flex items-center gap-3">
                          {post.resultNote && (
                            <span className={post.status === 'error' ? 'text-rose-400' : 'text-emerald-400'}>
                              {post.resultNote}
                            </span>
                          )}
                          {isSafeExternalHref(post.permalink) && (
                            <a
                              href={post.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold"
                            >
                              <span>Ver Post no Ar</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handlePublishSingleFreePost(post, 'fb_now')}
                          disabled={busyAction !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition whitespace-nowrap cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Publicar Agora no FB</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePublishSingleFreePost(post, 'fb_schedule')}
                          disabled={busyAction !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 transition whitespace-nowrap cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Agendar no FB</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePublishSingleFreePost(post, 'ig_now')}
                          disabled={busyAction !== null || !isSafeExternalHref(freeImageUrl)}
                          title={!isSafeExternalHref(freeImageUrl) ? 'Informe uma URL HTTPS de imagem acima para publicar no Instagram' : 'Publicar no Feed do Instagram Business'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 transition whitespace-nowrap cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Publicar no IG</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText(post.id, copyPayload)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 text-slate-300 transition whitespace-nowrap cursor-pointer"
                        >
                          {copiedKey === post.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>Copiar p/ Reels, Shorts &amp; WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4-Channel Zero-Cost Distribution Blueprint */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Como Multiplicar o Alcance Gratuito (Mesmo Resultado Sem Pagar Anúncio)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <div className="font-semibold text-emerald-400">1. Página Facebook (Automático)</div>
                <p className="text-slate-400 leading-relaxed">
                  Agende os 7 posts acima com foto + link rastreado. A própria Meta publica nos horários de pico com custo R$ 0.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <div className="font-semibold text-white">2. Instagram Feed + Reels</div>
                <p className="text-slate-400 leading-relaxed">
                  Publique no Feed em 1 clique acima (com imagem HTTPS) e use o mesmo gancho em um Reels de 10s mandando para o link na Bio/Stories.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <div className="font-semibold text-white">3. YouTube Shorts &amp; Pinterest</div>
                <p className="text-slate-400 leading-relaxed">
                  Reaproveite o texto copiado em Shorts e Pins com o link <span className="font-mono text-slate-300">/api/t/...</span> — geram cliques orgânicos por meses.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <div className="font-semibold text-white">4. WhatsApp &amp; Grupos</div>
                <p className="text-slate-400 leading-relaxed">
                  Poste a imagem + link rastreado no Status e comunidades do nicho. Cada clique conta ao vivo na aba 04 e alimenta seu Pixel/CAPI.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 02: META OFFICIAL API CAMPAIGNS & LIVE MONITOR                */}
      {/* ===================================================================== */}
      {section === 'meta_campaigns' && (
        <div className="space-y-6">
          {/* Official Server Credentials & Account IDs Bar */}
          <form onSubmit={handleSaveSettings} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Conexão Oficial Meta Marketing &amp; Graph API</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Token de servidor:{' '}
                  <span className={metaEnvStatus.hasMetaAccessToken ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'}>
                    {metaEnvStatus.hasMetaAccessToken
                      ? 'META_ACCESS_TOKEN configurado nos Secrets'
                      : 'Configure META_ACCESS_TOKEN nos Secrets do servidor para publicar direto pela API'}
                  </span>
                  {metaVerifyResult?.connected && metaVerifyResult.userName && (
                    <span>
                      {' '}
                      · Autenticado como <strong className="text-white">{metaVerifyResult.userName}</strong>
                      {metaVerifyResult.adAccountName ? ` · Conta ${metaVerifyResult.adAccountName}` : ''}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleVerifyMeta}
                  disabled={busyAction === 'verify_meta'}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 transition whitespace-nowrap cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{busyAction === 'verify_meta' ? 'Validando...' : 'Testar Conexão Meta'}</span>
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'save_settings'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{busyAction === 'save_settings' ? 'Salvando...' : 'Salvar IDs'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Ad Account ID (somente números)</span>
                <input
                  type="text"
                  value={settings.adAccountId}
                  onChange={(e) => setSettings((s) => ({ ...s, adAccountId: e.target.value }))}
                  placeholder={metaEnvStatus.envDefaults.adAccountId || 'Ex: 715423177709804'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Meta Pixel / Dataset ID (CAPI)</span>
                <input
                  type="text"
                  value={settings.pixelId}
                  onChange={(e) => setSettings((s) => ({ ...s, pixelId: e.target.value }))}
                  placeholder={metaEnvStatus.envDefaults.pixelId || 'Ex: 123456789012345'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Facebook Page ID (Orgânico)</span>
                <input
                  type="text"
                  value={settings.pageId}
                  onChange={(e) => setSettings((s) => ({ ...s, pageId: e.target.value }))}
                  placeholder={metaEnvStatus.envDefaults.pageId || 'Ex: 109876543210'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Instagram Business ID</span>
                <input
                  type="text"
                  value={settings.igBusinessId}
                  onChange={(e) => setSettings((s) => ({ ...s, igBusinessId: e.target.value }))}
                  placeholder={metaEnvStatus.envDefaults.igBusinessId || 'Ex: 17841400000000'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            {metaVerifyResult?.pages && metaVerifyResult.pages.length > 0 && (
              <div className="pt-2 border-t border-slate-800 text-xs text-slate-300 flex flex-wrap items-center gap-3">
                <span className="text-slate-400">Páginas detectadas (clique para preencher):</span>
                {metaVerifyResult.pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        pageId: p.id,
                        igBusinessId: p.igBusinessId || s.igBusinessId,
                      }))
                    }
                    className="underline text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    {p.name} ({p.id})
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* 2-Column Builder: Campaign Creator + Direct Organic Publisher */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Complete Campaign Builder (7 cols) */}
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">Criador de Campanha Completa (API Meta)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cria a estrutura completa (Campanha + Conjunto com segmentação de país, idade e evento de conversão) sempre em modo <strong className="text-slate-200">PAUSADA</strong> para sua conferência final no Gerenciador.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs text-slate-400">Nome da Campanha</span>
                  <input
                    type="text"
                    value={campName}
                    onChange={(e) => setCampName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Objetivo no Algoritmo Meta</span>
                  <select
                    value={campObjective}
                    onChange={(e) => setCampObjective(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="OUTCOME_LEADS">Leads (OUTCOME_LEADS)</option>
                    <option value="OUTCOME_SALES">Vendas / Conversões (OUTCOME_SALES)</option>
                    <option value="OUTCOME_TRAFFIC">Tráfego Qualificado (OUTCOME_TRAFFIC)</option>
                    <option value="OUTCOME_AWARENESS">Alcance Amplo (OUTCOME_AWARENESS)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Orçamento Diário (R$)</span>
                  <input
                    type="number"
                    min={6}
                    max={50000}
                    step={1}
                    value={campDailyBudget}
                    onChange={(e) => setCampDailyBudget(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">Países de Entrega (Brasil e Exterior)</span>
                <div className="flex flex-wrap gap-1.5">
                  {COUNTRY_OPTIONS.map((c) => {
                    const active = campCountries.includes(c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => toggleCountry(c.code)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {c.code} · {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Idade Mínima</span>
                  <input
                    type="number"
                    min={18}
                    max={65}
                    value={campAgeMin}
                    onChange={(e) => setCampAgeMin(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Idade Máxima</span>
                  <input
                    type="number"
                    min={18}
                    max={65}
                    value={campAgeMax}
                    onChange={(e) => setCampAgeMax(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white"
                  />
                </label>
                <label className="block space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-xs text-slate-400">Botão CTA</span>
                  <select
                    value={campCta}
                    onChange={(e) => setCampCta(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="LEARN_MORE">Saiba mais</option>
                    <option value="SHOP_NOW">Comprar agora</option>
                    <option value="DOWNLOAD">Baixar</option>
                    <option value="SIGN_UP">Cadastre-se</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Interesses / Sinais de Público (separados por vírgula)</span>
                <input
                  type="text"
                  value={campInterests}
                  onChange={(e) => setCampInterests(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Usar Link Rastreado (Recomendado)</span>
                  <select
                    value={campSelectedLinkId}
                    onChange={(e) => setCampSelectedLinkId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="">Usar URL direta abaixo</option>
                    {links.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label} ({l.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">URL de Destino / Presell</span>
                  <input
                    type="url"
                    value={campDestUrl}
                    onChange={(e) => setCampDestUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Título do Criativo</span>
                <input
                  type="text"
                  value={campHeadline}
                  onChange={(e) => setCampHeadline(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">URL da Imagem do Criativo (para Preview e Conferência Visual)</span>
                <input
                  type="url"
                  value={campImageUrl}
                  onChange={(e) => {
                    setCampImageUrl(e.target.value);
                    setPreviewImgError(false);
                  }}
                  placeholder="https://... (ou importe um produto salvo no topo)"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Texto Principal de Descoberta (foco em clique qualificado)</span>
                <textarea
                  rows={3}
                  value={campPrimaryText}
                  onChange={(e) => setCampPrimaryText(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCreateCampaign(true)}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{busyAction === 'publish_meta_campaign' ? 'Criando na Meta...' : 'Criar Pausada na Meta API'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateCampaign(false)}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Salvar Blueprint Local</span>
                </button>
              </div>
            </div>

            {/* Direct Organic Publisher (5 cols) */}
            <form onSubmit={handlePublishOrganicMeta} className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">Publicação Orgânica via Graph API</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Publique direto na sua Página do Facebook ou Instagram Business conectados, ou jogue o post para o seu outro app de automação.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setOrganicTarget('facebook_page')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
                    organicTarget === 'facebook_page' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Página Facebook
                </button>
                <button
                  type="button"
                  onClick={() => setOrganicTarget('instagram_business')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
                    organicTarget === 'instagram_business' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Instagram Business
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Legenda / Copy de Alcance</span>
                <textarea
                  rows={5}
                  value={organicMessage}
                  onChange={(e) => setOrganicMessage(e.target.value)}
                  placeholder="Escreva a legenda focada em descoberta com chamada para o seu link rastreado..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Link Rastreado (Presell)</span>
                <input
                  type="url"
                  value={organicLinkUrl}
                  onChange={(e) => setOrganicLinkUrl(e.target.value)}
                  placeholder={links[0]?.shortUrl || 'https://...'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">
                  {organicTarget === 'instagram_business'
                    ? 'URL Pública HTTPS da Imagem (obrigatório pela API IG)'
                    : 'URL Pública HTTPS da Imagem (opcional — recomendado para alcance grátis)'}
                </span>
                <input
                  type="url"
                  value={organicImageUrl}
                  onChange={(e) => setOrganicImageUrl(e.target.value)}
                  placeholder="https://seudominio.com/criativo.jpg"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>

              {organicTarget === 'facebook_page' && (
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Agendar Grátis para (opcional — deixe vazio para publicar agora)</span>
                  <input
                    type="datetime-local"
                    value={organicScheduleLocal}
                    onChange={(e) => setOrganicScheduleLocal(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'publish_organic'
                      ? 'Enviando...'
                      : organicTarget === 'facebook_page' && organicScheduleLocal
                      ? 'Agendar Grátis no Facebook'
                      : 'Publicar via Graph API'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleQueueContentForExternalApp({
                      title: campHeadline || 'Post Orgânico',
                      channel: organicTarget === 'instagram_business' ? 'instagram_reels' : 'facebook_page',
                      hook: campHeadline,
                      caption: organicMessage || campPrimaryText,
                      hashtags: [],
                      trackedUrl: organicLinkUrl || links[0]?.shortUrl || campDestUrl,
                      mediaUrl: organicImageUrl || undefined,
                      campaignName: campName,
                    })
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar para App Externo</span>
                </button>
              </div>
            </form>
          </div>

          {/* Visual Creative Preview + Objective CTA / Sales-Readiness Checklist */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-white">Preview Visual do Criativo &amp; Conferência de CTA</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Confira exatamente como a imagem, a escrita e o botão de chamada para ação (vendas ou leads) aparecem antes de publicar ou ativar.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewFormat('facebook_feed')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap cursor-pointer ${
                    previewFormat === 'facebook_feed' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Feed Facebook
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormat('instagram_reels')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap cursor-pointer ${
                    previewFormat === 'instagram_reels' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Instagram Reels
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Visual Mockup (6 cols) */}
              <div className="lg:col-span-6 flex justify-center">
                {previewFormat === 'facebook_feed' ? (
                  <div className="w-full max-w-md bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 flex items-center justify-between border-b border-slate-800/70">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-xs font-bold text-emerald-300 shrink-0">
                          FI
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {metaVerifyResult?.adAccountName || 'Fluent Immersion'}
                          </div>
                          <div className="text-[11px] text-slate-400">Patrocinado · Público {campCountries.join(', ')}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">Preview</span>
                    </div>

                    <div className="px-4 py-3 text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                      {campPrimaryText.trim() || 'Escreva o texto principal acima para visualizar como a copy aparece no Feed.'}
                    </div>

                    <div className="aspect-[16/10] w-full bg-slate-900 border-y border-slate-800 flex items-center justify-center overflow-hidden">
                      {previewImageValid ? (
                        <img
                          src={campImageUrl}
                          alt={campHeadline || 'Preview do criativo'}
                          referrerPolicy="no-referrer"
                          onError={() => setPreviewImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="p-6 text-center space-y-2">
                          <ImageIcon className="w-8 h-8 text-amber-400/80 mx-auto" />
                          <div className="text-xs font-medium text-amber-300">Sem imagem anexada neste criativo</div>
                          <div className="text-[11px] text-slate-400 max-w-xs mx-auto">
                            Cole a URL da imagem no campo &ldquo;URL da Imagem do Criativo&rdquo; acima ou importe um produto salvo no topo.
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-3 bg-slate-900/90 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] uppercase tracking-wide text-slate-400 truncate">
                          {extractDisplayDomain(previewDestinationUrl)}
                        </div>
                        <div className="text-sm font-semibold text-white truncate">
                          {campHeadline.trim() || 'Título da oferta aqui'}
                        </div>
                      </div>
                      <span className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white whitespace-nowrap shrink-0">
                        {previewCtaLabel}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-[270px] aspect-[9/16] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden relative flex flex-col justify-between">
                    {previewImageValid ? (
                      <img
                        src={campImageUrl}
                        alt={campHeadline || 'Preview Reels'}
                        referrerPolicy="no-referrer"
                        onError={() => setPreviewImgError(true)}
                        className="absolute inset-0 w-full h-full object-cover opacity-80"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-5 text-center gap-2">
                        <ImageIcon className="w-8 h-8 text-amber-400/80" />
                        <div className="text-xs font-medium text-amber-300">Sem imagem / capa Reels</div>
                        <div className="text-[11px] text-slate-400">
                          Adicione uma imagem acima para ver o enquadramento vertical.
                        </div>
                      </div>
                    )}

                    <div className="relative z-10 p-3.5 bg-gradient-to-b from-slate-950/85 to-transparent flex items-center justify-between text-[11px] text-white font-medium">
                      <span>Reels · @teacher_marcelosilva</span>
                      <span className="text-slate-300">9:16</span>
                    </div>

                    <div className="relative z-10 p-3.5 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent space-y-2.5">
                      <div className="text-xs font-semibold text-white line-clamp-2">
                        {campHeadline.trim() || 'Título de impacto do criativo'}
                      </div>
                      <p className="text-[11px] text-slate-200 line-clamp-3 leading-snug">
                        {campPrimaryText.trim() || 'Escreva a legenda com CTA direto para o link rastreado.'}
                      </p>
                      <div className="w-full py-2 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center justify-between">
                        <span>{previewCtaLabel}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Objective 4-Point Conversion Checklist (6 cols) */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <span className="text-xs font-semibold text-white">Checklist de Prontidão para Vendas / Leads</span>
                  <span className="text-xs font-mono tabular-nums text-emerald-400">
                    {previewChecklist.passedCount}/4 verificados
                  </span>
                </div>

                <div className="divide-y divide-slate-800/70 text-xs">
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-white">1. Imagem do criativo anexada</div>
                      <div className="text-slate-400 mt-0.5">
                        {previewChecklist.hasImage
                          ? 'Imagem carregada e pronta para conferência visual.'
                          : 'Adicione uma URL de imagem válida acima (sem imagem o post perde cliques).'}
                      </div>
                    </div>
                    <span className={previewChecklist.hasImage ? 'text-emerald-400 font-semibold shrink-0' : 'text-amber-300 font-medium shrink-0'}>
                      {previewChecklist.hasImage ? 'OK' : 'Falta imagem'}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-white">2. Escrita (Título + Copy principal)</div>
                      <div className="text-slate-400 mt-0.5">
                        {previewChecklist.hasCopy
                          ? `Título (${campHeadline.trim().length} car.) e texto (${campPrimaryText.trim().length} car.) preenchidos.`
                          : 'Complete o título e pelo menos 30 caracteres no texto principal.'}
                      </div>
                    </div>
                    <span className={previewChecklist.hasCopy ? 'text-emerald-400 font-semibold shrink-0' : 'text-amber-300 font-medium shrink-0'}>
                      {previewChecklist.hasCopy ? 'OK' : 'Incompleto'}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-white">3. Chamada para Ação (CTA)</div>
                      <div className="text-slate-400 mt-0.5">
                        Botão selecionado: <strong className="text-slate-200">{previewCtaLabel}</strong> · Objetivo{' '}
                        <span className="font-mono text-slate-300">{campObjective}</span>
                      </div>
                    </div>
                    <span className={previewChecklist.hasCta ? 'text-emerald-400 font-semibold shrink-0' : 'text-amber-300 font-medium shrink-0'}>
                      {previewChecklist.hasCta ? 'OK' : 'Reforçar CTA'}
                    </span>
                  </div>

                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-white">4. Link rastreado com UTMs + CAPI</div>
                      <div className="text-slate-400 mt-0.5 truncate max-w-md font-mono text-[11px]">
                        {previewDestinationUrl || 'Nenhuma URL informada'}
                      </div>
                    </div>
                    <span className={previewChecklist.hasTracked ? 'text-emerald-400 font-semibold shrink-0' : 'text-amber-300 font-medium shrink-0'}>
                      {previewChecklist.hasTracked ? 'Rastreado' : 'URL direta'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <p>
                      <strong className="text-slate-200">Como funciona na prática:</strong> Ao clicar em{' '}
                      <span className="text-slate-200">Criar Pausada na Meta API</span>, a estrutura vai{' '}
                      <strong className="text-amber-300">PAUSADA</strong> para sua conta Meta (não gasta nada até você subir o vídeo/imagem final e ativar a chave no Gerenciador). Já em{' '}
                      <span className="text-slate-200">Publicar via Graph API</span>, o post entra no ar na hora na sua Página/Instagram.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Real-Time Live Meta Monitor (Ads Delivery Status + Published FB/IG Posts) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Monitor Real ao Vivo — Está Divulgando Agora?</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consulta direta na Meta Graph API v21.0: mostra se cada campanha está <strong className="text-emerald-400">ATIVA</strong> ou{' '}
                  <strong className="text-amber-300">PAUSADA</strong>, impressões/cliques reais dos últimos 7 dias e os posts já publicados na sua Página do Facebook e Instagram.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleFetchLiveMonitor()}
                  disabled={busyAction === 'live_monitor'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'live_monitor' ? 'animate-spin' : ''}`} />
                  <span>{busyAction === 'live_monitor' ? 'Consultando Meta...' : 'Consultar Meta ao Vivo'}</span>
                </button>
                {directAdsManagerUrl && (
                  <a
                    href={directAdsManagerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir Gerenciador Meta</span>
                  </a>
                )}
              </div>
            </div>

            {!liveMonitor ? (
              <div className="border border-slate-800 bg-slate-950/60 rounded-lg p-5 text-xs text-slate-400">
                Clique em <strong className="text-white">Consultar Meta ao Vivo</strong> acima para puxar direto da sua conta Meta o status real de divulgação das suas campanhas e ver as postagens publicadas com foto, legenda e link direto.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Live Meta Campaigns Delivery Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Campanhas na Conta Meta (últimos 7 dias)</span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      Atualizado {formatDateTime(liveMonitor.checkedAt)}
                    </span>
                  </div>
                  {liveMonitor.liveCampaigns.length === 0 ? (
                    <div className="border border-slate-800 bg-slate-950/50 rounded-lg p-4 text-xs text-slate-400">
                      Nenhuma campanha encontrada nesta conta de anúncios ainda.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-800 rounded-lg">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                          <tr>
                            <th className="px-3.5 py-2.5 font-medium">Campanha na Meta</th>
                            <th className="px-3.5 py-2.5 font-medium">Status Real de Entrega</th>
                            <th className="px-3.5 py-2.5 font-medium text-right">Impressões</th>
                            <th className="px-3.5 py-2.5 font-medium text-right">Alcance</th>
                            <th className="px-3.5 py-2.5 font-medium text-right">Cliques</th>
                            <th className="px-3.5 py-2.5 font-medium text-right">Gasto (7d)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {liveMonitor.liveCampaigns.map((mc) => {
                            const st = formatMetaDeliveryStatus(mc.effectiveStatus);
                            return (
                              <tr key={mc.id} className="hover:bg-slate-800/30">
                                <td className="px-3.5 py-2.5">
                                  <div className="font-medium text-white">{mc.name}</div>
                                  <div className="text-[11px] font-mono text-slate-500">ID {mc.id}</div>
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <span className={st.className}>{st.label}</span>
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-white">
                                  {mc.impressions.toLocaleString('pt-BR')}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                                  {mc.reach.toLocaleString('pt-BR')}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-400 font-semibold">
                                  {mc.clicks.toLocaleString('pt-BR')}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                                  R$ {mc.spend.toFixed(2)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Live Published Posts: Facebook & Instagram */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                  {/* Facebook Page Posts */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">Últimos Posts no Ar — Página Facebook</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {liveMonitor.facebookPosts.length} publicados
                        {liveMonitor.scheduledFacebookPosts && liveMonitor.scheduledFacebookPosts.length > 0
                          ? ` · ${liveMonitor.scheduledFacebookPosts.length} agendados`
                          : ''}
                      </span>
                    </div>
                    {liveMonitor.warnings?.facebook && (
                      <div className="border border-amber-800/70 bg-amber-950/30 rounded-lg p-3 text-[11px] text-amber-200">
                        Aviso da Meta API: {liveMonitor.warnings.facebook}
                      </div>
                    )}
                    {liveMonitor.facebookPosts.length === 0 ? (
                      <div className="border border-slate-800 bg-slate-950/50 rounded-lg p-4 text-xs text-slate-400">
                        Nenhum post recente retornado pela Página conectada. Use a aba <strong className="text-white">01. Modo Gratuito (R$ 0)</strong> para publicar ou agendar posts com imagem.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-950/60">
                        {liveMonitor.facebookPosts.map((post) => (
                          <div key={post.id} className="p-3 flex items-start gap-3">
                            <div className="w-16 h-16 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                              {isSafeImageSrc(post.imageUrl) ? (
                                <img
                                  src={post.imageUrl}
                                  alt="Miniatura do post Facebook"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-5 h-5 text-slate-600" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs text-slate-200 line-clamp-2">
                                {post.message || '(Post sem texto escrito)'}
                              </p>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="font-mono tabular-nums">{formatDateTime(post.createdTime)}</span>
                                {isSafeExternalHref(post.permalink) && (
                                  <a
                                    href={post.permalink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
                                  >
                                    <span>Ver Post no Ar</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {liveMonitor.scheduledFacebookPosts && liveMonitor.scheduledFacebookPosts.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <div className="text-[11px] font-semibold text-emerald-400">
                          Posts Gratuitos Agendados na Página ({liveMonitor.scheduledFacebookPosts.length})
                        </div>
                        <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-950/60">
                          {liveMonitor.scheduledFacebookPosts.map((sp) => (
                            <div key={sp.id} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                              <span className="text-slate-200 truncate">{sp.message || '(Post agendado)'}</span>
                              <span className="font-mono tabular-nums text-emerald-400 shrink-0">
                                {formatDateTime(sp.scheduledTime)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Instagram Business Posts */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">Últimos Posts no Ar — Instagram Business</span>
                      <span className="text-slate-500 font-mono tabular-nums">{liveMonitor.instagramPosts.length} posts</span>
                    </div>
                    {liveMonitor.warnings?.instagram && (
                      <div className="border border-amber-800/70 bg-amber-950/30 rounded-lg p-3 text-[11px] text-amber-200">
                        Aviso da Meta API: {liveMonitor.warnings.instagram}
                      </div>
                    )}
                    {liveMonitor.instagramPosts.length === 0 ? (
                      <div className="border border-slate-800 bg-slate-950/50 rounded-lg p-4 text-xs text-slate-400">
                        Nenhum post recente retornado pelo Instagram Business conectado.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-950/60">
                        {liveMonitor.instagramPosts.map((post) => (
                          <div key={post.id} className="p-3 flex items-start gap-3">
                            <div className="w-16 h-16 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                              {isSafeImageSrc(post.imageUrl) ? (
                                <img
                                  src={post.imageUrl}
                                  alt="Miniatura do post Instagram"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-5 h-5 text-slate-600" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs text-slate-200 line-clamp-2">
                                {post.caption || '(Publicação sem legenda)'}
                              </p>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="font-mono tabular-nums">
                                  {post.mediaType} · {formatDateTime(post.timestamp)}
                                </span>
                                {isSafeExternalHref(post.permalink) && (
                                  <a
                                    href={post.permalink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
                                  >
                                    <span>Ver no Instagram</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Batch Campaign Creator (Criação em Lote) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Criação de Campanhas em Lote (Meta API)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Crie várias campanhas de uma vez (ex: vários produtos ou o mesmo produto para Brasil, EUA/UK e Espanha/Latam) — todas entram <strong className="text-slate-200">PAUSADAS</strong> e com link rastreado individual.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleBatchFromCurrent3Markets}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Gerar 3 Mercados (BR + EN + ES)</span>
                </button>
                {existingCampaigns.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBatchFromSavedProducts}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Importar Produtos Salvos</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddBatchRow}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200 transition whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Linha</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5 font-medium min-w-[210px]">Nome da Campanha</th>
                    <th className="px-3 py-2.5 font-medium min-w-[130px]">Objetivo</th>
                    <th className="px-3 py-2.5 font-medium min-w-[115px]">Países (ISO)</th>
                    <th className="px-3 py-2.5 font-medium w-24">R$/Dia</th>
                    <th className="px-3 py-2.5 font-medium min-w-[190px]">URL Destino / Presell</th>
                    <th className="px-3 py-2.5 font-medium min-w-[160px]">Status do Lote</th>
                    <th className="px-3 py-2.5 font-medium text-right w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {batchRows.map((row) => (
                    <tr key={row.id} className="bg-slate-900/60">
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => handleUpdateBatchRow(row.id, { name: e.target.value })}
                          placeholder="Ex: [BR] 100 Slides Inglês A1"
                          className="w-full bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <select
                          value={row.objective}
                          onChange={(e) => handleUpdateBatchRow(row.id, { objective: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-md px-2 py-1.5 text-xs text-white"
                        >
                          <option value="OUTCOME_LEADS">Leads</option>
                          <option value="OUTCOME_SALES">Vendas</option>
                          <option value="OUTCOME_TRAFFIC">Tráfego</option>
                          <option value="OUTCOME_AWARENESS">Alcance</option>
                        </select>
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={row.countriesRaw}
                          onChange={(e) => handleUpdateBatchRow(row.id, { countriesRaw: e.target.value })}
                          placeholder="BR, PT"
                          className="w-full bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="number"
                          min={6}
                          max={50000}
                          value={row.dailyBudgetBrl}
                          onChange={(e) => handleUpdateBatchRow(row.id, { dailyBudgetBrl: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-md px-2 py-1.5 text-xs font-mono tabular-nums text-white"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="url"
                          value={row.destinationUrl}
                          onChange={(e) => handleUpdateBatchRow(row.id, { destinationUrl: e.target.value })}
                          placeholder="https://..."
                          className="w-full bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-white"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <span
                          className={
                            row.status === 'done'
                              ? 'text-emerald-400 font-medium'
                              : row.status === 'warning'
                              ? 'text-amber-300 font-medium'
                              : row.status === 'error'
                              ? 'text-rose-400 font-medium'
                              : row.status === 'running'
                              ? 'text-sky-400 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {row.resultNote || 'Aguardando disparo'}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveBatchRow(row.id)}
                          disabled={busyAction !== null}
                          className="text-slate-500 hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                          title="Remover linha"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={batchAutoCreateLinks}
                  onChange={(e) => setBatchAutoCreateLinks(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>Gerar 1 link rastreado (/api/t/...) + CAPI automaticamente para cada campanha do lote</span>
              </label>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRunBatchCampaigns(true)}
                  disabled={busyAction !== null || batchRows.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {batchProgress && busyAction === 'batch_meta'
                      ? `Criando ${batchProgress.current} de ${batchProgress.total}...`
                      : `Criar Todas Pausadas na Meta (${batchRows.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunBatchCampaigns(false)}
                  disabled={busyAction !== null || batchRows.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 transition whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {batchProgress && busyAction === 'batch_local'
                      ? `Salvando ${batchProgress.current} de ${batchProgress.total}...`
                      : `Salvar Blueprints em Lote (${batchRows.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Saved Campaigns Data Grid */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Campanhas Criadas &amp; Blueprints Salvos</h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">{savedCampaigns.length} registros</span>
            </div>
            {savedCampaigns.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma campanha criada ainda. Preencha o formulário acima para criar uma campanha pausada na Meta API ou salvar um blueprint.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Campanha</th>
                      <th className="px-4 py-3 font-medium">Canal / Objetivo</th>
                      <th className="px-4 py-3 font-medium">Países</th>
                      <th className="px-4 py-3 font-medium text-right">Orçamento/Dia</th>
                      <th className="px-4 py-3 font-medium">Status / Meta ID</th>
                      <th className="px-4 py-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {savedCampaigns.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{c.name}</div>
                          <div className="text-slate-400 truncate max-w-xs">{c.headline || c.destinationUrl}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {c.platform === 'google_ads' ? 'Google Ads Search' : c.objective}
                        </td>
                        <td className="px-4 py-3 text-slate-300 font-mono">{c.countryCodes.join(', ')}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white">
                          R$ {c.dailyBudgetBrl.toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              c.metaCampaignId
                                ? 'text-emerald-400 font-medium'
                                : c.platform === 'google_ads'
                                ? 'text-sky-400 font-medium'
                                : 'text-slate-300'
                            }
                          >
                            {c.metaCampaignId
                              ? `Meta ID ${c.metaCampaignId}`
                              : c.platform === 'google_ads'
                              ? 'Pronta p/ Google Ads Editor'
                              : 'Rascunho salvo'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2.5">
                            {c.metaCampaignId && directAdsManagerUrl && (
                              <a
                                href={directAdsManagerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium whitespace-nowrap"
                                title="Abrir no Gerenciador de Anúncios da Meta"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Abrir Meta</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void copyText(c.id, JSON.stringify(c, null, 2))}
                              className="text-slate-300 hover:text-white cursor-pointer"
                              title="Copiar JSON da campanha"
                            >
                              {copiedKey === c.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCampaign(c.id)}
                              className="text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 02: GOOGLE ADS EDITOR & ORGANIC HIGH-REACH DISCOVERY          */}
      {/* ===================================================================== */}
      {section === 'google_organic' && (
        <div className="space-y-6">
          <form onSubmit={handleGenerateOrganicPack} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Gerador de Descoberta Orgânica + Google Ads Search</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cria conteúdo de alto alcance para descoberta gratuita (Instagram Reels, Facebook Feed, YouTube Shorts e Google Busca/SEO) + campanha estruturada pronta para importar no Google Ads Editor.
                </p>
              </div>
              <button
                type="submit"
                disabled={busyAction === 'generate_pack'}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busyAction === 'generate_pack' ? 'Gerando Pacote...' : 'Gerar Pacote Completo'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Produto / Oferta Digital</span>
                <input
                  type="text"
                  value={packProductName}
                  onChange={(e) => setPackProductName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Nicho</span>
                <input
                  type="text"
                  value={packNiche}
                  onChange={(e) => setPackNiche(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Público Comprador</span>
                <input
                  type="text"
                  value={packAudience}
                  onChange={(e) => setPackAudience(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Preço / Oferta</span>
                <input
                  type="text"
                  value={packPrice}
                  onChange={(e) => setPackPrice(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Idioma / Mercado</span>
                <select
                  value={packLang}
                  onChange={(e) => setPackLang(e.target.value as 'pt' | 'en' | 'es')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="pt">Brasil / Português (PT)</option>
                  <option value="en">EUA / UK / CA / AU (EN)</option>
                  <option value="es">Espanha / Latam (ES)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Link Rastreado da Presell</span>
                <select
                  value={packSelectedLinkId}
                  onChange={(e) => setPackSelectedLinkId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="">URL padrão ({campDestUrl.slice(0, 28)}...)</option>
                  {links.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </form>

          {organicPack && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Organic Discovery Channels (Free Reach) */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-white">Canais de Alcance Orgânico Gratuito</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Focado em descoberta por busca e retenção (sem curtir nem comentar manualmente).
                  </p>
                </div>

                {/* Instagram Reels */}
                <div className="space-y-2 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Instagram Reels · Gancho &amp; Legenda</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyText('reels', `${organicPack.reelsHook}\n\n${organicPack.reelsCaption}\n\n${organicPack.hashtags.join(' ')}`)}
                        className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'reels' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copiar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleQueueContentForExternalApp({
                            title: `Reels — ${packProductName}`,
                            channel: 'instagram_reels',
                            hook: organicPack.reelsHook,
                            caption: organicPack.reelsCaption,
                            hashtags: organicPack.hashtags,
                            trackedUrl: links.find((l) => l.id === packSelectedLinkId)?.shortUrl || campDestUrl,
                            campaignName: packProductName,
                          })
                        }
                        className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Fila App Externo</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-300 font-medium">Gancho 2s: {organicPack.reelsHook}</p>
                  <p className="text-xs text-slate-300 whitespace-pre-line">{organicPack.reelsCaption}</p>
                  <p className="text-xs text-slate-500">{organicPack.hashtags.join(' ')}</p>
                </div>

                {/* Facebook Discovery */}
                <div className="space-y-2 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Facebook · Post de Descoberta</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyText('fb', organicPack.facebookDiscoveryPost)}
                        className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'fb' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copiar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleQueueContentForExternalApp({
                            title: `Facebook — ${packProductName}`,
                            channel: 'facebook_page',
                            hook: organicPack.reelsHook,
                            caption: organicPack.facebookDiscoveryPost,
                            hashtags: organicPack.hashtags,
                            trackedUrl: links.find((l) => l.id === packSelectedLinkId)?.shortUrl || campDestUrl,
                            campaignName: packProductName,
                          })
                        }
                        className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Fila App Externo</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 whitespace-pre-line">{organicPack.facebookDiscoveryPost}</p>
                </div>

                {/* YouTube Shorts + Google SEO */}
                <div className="space-y-2 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">YouTube Shorts &amp; Google Busca (Gratuito)</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQueueContentForExternalApp({
                          title: organicPack.youtubeShortsTitle,
                          channel: 'youtube_shorts',
                          hook: organicPack.reelsHook,
                          caption: organicPack.youtubeShortsDescription,
                          hashtags: organicPack.hashtags,
                          trackedUrl: links.find((l) => l.id === packSelectedLinkId)?.shortUrl || campDestUrl,
                          campaignName: packProductName,
                        })
                      }
                      className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Fila App Externo</span>
                    </button>
                  </div>
                  <div className="text-xs text-white font-medium">Título Shorts: {organicPack.youtubeShortsTitle}</div>
                  <p className="text-xs text-slate-300 whitespace-pre-line">{organicPack.youtubeShortsDescription}</p>
                  <div className="pt-2 text-xs text-slate-400">
                    <strong className="text-slate-200">SEO Google / Perfil da Empresa:</strong> {organicPack.googleSeoTitle} — {organicPack.googleSeoSnippet}
                  </div>
                </div>
              </div>

              {/* Google Ads Structured Campaign Builder & CSV Export */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">Estrutura Oficial Google Ads (Rede de Pesquisa)</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Pronta para importar no Google Ads Editor dentro das políticas oficiais (anúncio pago por intenção de busca).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadGoogleAdsCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar CSV Google Ads</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveGoogleCampaignBlueprint()}
                      disabled={busyAction === 'save_google_blueprint'}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 transition whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Salvar</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="text-xs font-medium text-slate-300">Palavras-chave de Alta Intenção (Frase &amp; Exata)</div>
                  <div className="text-xs font-mono text-emerald-300 leading-relaxed">
                    {organicPack.googleAdsKeywords.join(' · ')}
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="text-xs font-medium text-slate-300">Títulos RSA (máx. 30 caracteres)</div>
                  <div className="space-y-1.5">
                    {organicPack.googleAdsHeadlines.map((h, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
                        <span className="text-white">{h}</span>
                        <span className={`font-mono tabular-nums ${h.length > 30 ? 'text-rose-400' : 'text-slate-500'}`}>
                          {h.length}/30
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="text-xs font-medium text-slate-300">Descrições RSA (máx. 90 caracteres)</div>
                  <div className="space-y-1.5">
                    {organicPack.googleAdsDescriptions.map((d, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                        <span className="text-slate-200">{d}</span>
                        <span className={`font-mono tabular-nums shrink-0 ${d.length > 90 ? 'text-rose-400' : 'text-slate-500'}`}>
                          {d.length}/90
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 03: TRACKED LINKS, REAL CLICKS & META CAPI / GOOGLE SIGNALS   */}
      {/* ===================================================================== */}
      {section === 'tracking_capi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Link Creator (7 cols) */}
            <form onSubmit={handleCreateTrackedLink} className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">Gerador de Link Presell Rastreado + UTMs</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cada clique no link curto <span className="font-mono text-slate-200">/api/t/codigo</span> contabiliza visitas únicas, anexa UTMs automaticamente e dispara o evento CAPI para o algoritmo da Meta.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Identificação do Criativo / Canal</span>
                  <input
                    type="text"
                    required
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="Ex: Reels Alfabetização 01"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Canal de Tráfego</span>
                  <select
                    value={newLinkChannel}
                    onChange={(e) => setNewLinkChannel(e.target.value as TrackedLinkItem['channel'])}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="instagram_reels">Instagram Reels (Orgânico)</option>
                    <option value="meta_organic">Facebook / Meta Orgânico</option>
                    <option value="meta_ads">Meta Ads (API)</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="youtube_shorts">YouTube Shorts</option>
                    <option value="google_seo">Google Busca / SEO</option>
                    <option value="external_app">App Externo de Automação</option>
                  </select>
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs text-slate-400">URL de Destino / Presell / Checkout</span>
                  <input
                    type="url"
                    required
                    value={newLinkDest}
                    onChange={(e) => setNewLinkDest(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Nome da Campanha (utm_campaign)</span>
                  <input
                    type="text"
                    value={newLinkCampaign}
                    onChange={(e) => setNewLinkCampaign(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Slug Curto Opcional</span>
                  <input
                    type="text"
                    value={newLinkSlug}
                    onChange={(e) => setNewLinkSlug(e.target.value)}
                    placeholder="Ex: alfabetizacao-reels"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs text-slate-400">Evento Automático Meta CAPI ao Clicar</span>
                  <select
                    value={newLinkCapiEvent}
                    onChange={(e) => setNewLinkCapiEvent(e.target.value as TrackedLinkItem['capiEventName'])}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="ViewContent">ViewContent (Ensinar algoritmo quem clica na oferta)</option>
                    <option value="InitiateCheckout">InitiateCheckout (Link direto para checkout)</option>
                    <option value="Lead">Lead (Link de captura)</option>
                    <option value="None">Não disparar CAPI no clique</option>
                  </select>
                </label>
              </div>

              <button
                type="submit"
                disabled={busyAction === 'create_link'}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{busyAction === 'create_link' ? 'Criando Link...' : 'Gerar Link Rastreado'}</span>
              </button>
            </form>

            {/* Algorithm Feedback: Manual Lead / CAPI Signal + Google Tag Config (5 cols) */}
            <form onSubmit={handleSendCapiLead} className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">Enviar Sinal de Lead / Venda ao Algoritmo</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Envia evento server-side oficial via Meta Conversions API (com e-mail/telefone protegidos por hash SHA-256).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs text-slate-400">Nome do Lead</span>
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Ex: Maria Silva"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">E-mail (hash SHA-256)</span>
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="lead@email.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">WhatsApp (hash SHA-256)</span>
                  <input
                    type="text"
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    placeholder="5511999999999"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Evento</span>
                  <select
                    value={leadEventName}
                    onChange={(e) => setLeadEventName(e.target.value as 'Lead' | 'InitiateCheckout' | 'Purchase')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="Lead">Lead</option>
                    <option value="InitiateCheckout">InitiateCheckout</option>
                    <option value="Purchase">Purchase (Venda)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Valor (R$)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={leadValue}
                    onChange={(e) => setLeadValue(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Origem</span>
                  <select
                    value={leadChannel}
                    onChange={(e) => setLeadChannel(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="meta_organic">Meta Orgânico</option>
                    <option value="instagram_reels">Instagram Reels</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="youtube_shorts">YouTube Shorts</option>
                    <option value="external_app">App Externo</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Test Event Code (opcional)</span>
                  <input
                    type="text"
                    value={settings.testEventCode}
                    onChange={(e) => setSettings((s) => ({ ...s, testEventCode: e.target.value }))}
                    placeholder="TEST12345"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busyAction === 'send_capi'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{busyAction === 'send_capi' ? 'Enviando...' : 'Registrar Lead & Disparar CAPI'}</span>
              </button>
            </form>
          </div>

          {/* Tracked Links Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Seus Links Presell Rastreados</h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">{links.length} links</span>
            </div>
            {links.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Crie seu primeiro link rastreado acima para acompanhar cliques reais, visitas únicas e disparos CAPI.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Link Curto &amp; Criativo</th>
                      <th className="px-4 py-3 font-medium">Canal / UTMs</th>
                      <th className="px-4 py-3 font-medium text-right">Cliques</th>
                      <th className="px-4 py-3 font-medium text-right">Únicos</th>
                      <th className="px-4 py-3 font-medium">CAPI</th>
                      <th className="px-4 py-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {links.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{l.label}</div>
                          <div className="font-mono text-emerald-400 text-[11px] truncate max-w-sm">{l.shortUrl}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          <div>{CHANNEL_LABELS[l.channel] || l.channel}</div>
                          <div className="text-slate-500 font-mono text-[11px]">
                            {l.utmSource} / {l.utmMedium} / {l.utmCampaign}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white font-semibold">{l.clicks}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-300">{l.uniqueVisitors}</td>
                        <td className="px-4 py-3 text-slate-300 font-mono">{l.capiEventName}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => void copyText(l.id, l.shortUrl)}
                              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                            >
                              {copiedKey === l.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>Copiar</span>
                            </button>
                            {isSafeExternalHref(l.shortUrl) && (
                              <a
                                href={l.shortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-300 hover:text-white"
                                title="Testar redirecionamento"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteLink(l.id)}
                              className="text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Excluir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pixel + Google Tag Snippet Generator */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Script Unificado Meta Pixel + Google Tag (gtag.js)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure seu Google Tag ID e cole na sua presell para alimentar simultaneamente os algoritmos da Meta e do Google.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveSettings()}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 whitespace-nowrap cursor-pointer"
                >
                  Salvar Google Tag
                </button>
                <button
                  type="button"
                  onClick={() => void copyText('tag_snippet', trackingTagSnippet)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'tag_snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copiar Script</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Google Tag ID (AW-... ou G-...)</span>
                <input
                  type="text"
                  value={settings.googleTagId}
                  onChange={(e) => setSettings((s) => ({ ...s, googleTagId: e.target.value }))}
                  placeholder="Ex: AW-1122334455"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Google Conversion Label (opcional)</span>
                <input
                  type="text"
                  value={settings.googleConversionLabel}
                  onChange={(e) => setSettings((s) => ({ ...s, googleConversionLabel: e.target.value }))}
                  placeholder="Ex: AbCdEfGhIjKlMn"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </label>
            </div>

            <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
              {trackingTagSnippet}
            </pre>
          </div>

          {/* Real Clicks & Leads Stream */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">Cliques Recentes</h3>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clickSearch}
                      onChange={(e) => setClickSearch(e.target.value)}
                      placeholder="Filtrar..."
                      className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-2.5 py-1 text-xs text-white w-36"
                    />
                  </div>
                  <select
                    value={clickChannelFilter}
                    onChange={(e) => setClickChannelFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white"
                  >
                    <option value="all">Todos canais</option>
                    <option value="instagram_reels">Reels</option>
                    <option value="meta_organic">Meta Orgânico</option>
                    <option value="meta_ads">Meta Ads</option>
                    <option value="google_ads">Google Ads</option>
                    <option value="youtube_shorts">Shorts</option>
                    <option value="external_app">App Externo</option>
                  </select>
                </div>
              </div>
              {filteredClicks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Nenhum clique registrado ainda. Teste um dos seus links acima para ver o registro ao vivo.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                  {filteredClicks.slice(0, 30).map((c) => (
                    <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{c.label}</div>
                        <div className="text-slate-400 truncate">
                          {CHANNEL_LABELS[c.channel] || c.channel} · {c.device} · {c.referrerHost}
                          {c.capiDispatched ? ' · CAPI enviado' : ''}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-slate-400 shrink-0">
                        {formatDateTime(c.timestamp)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Leads &amp; Sinais Enviados ao Algoritmo</h3>
                <span className="text-xs text-slate-400 font-mono tabular-nums">{leads.length} eventos</span>
              </div>
              {leads.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Os leads capturados pela sua presell ou pelo app externo aparecerão aqui com o status de envio CAPI.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                  {leads.slice(0, 30).map((lead) => (
                    <div key={lead.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">
                          {lead.name} · {lead.eventName}
                        </div>
                        <div className="text-slate-400 truncate">
                          {lead.campaignName}
                          {lead.emailMasked ? ` · ${lead.emailMasked}` : ''}
                          {lead.phoneMasked ? ` · ${lead.phoneMasked}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-medium ${
                            lead.capiStatus === 'sent'
                              ? 'text-emerald-400'
                              : lead.capiStatus === 'failed'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {lead.capiStatus === 'sent'
                            ? 'CAPI OK'
                            : lead.capiStatus === 'failed'
                            ? 'Erro CAPI'
                            : 'Local'}
                        </div>
                        <div className="font-mono tabular-nums text-slate-500">{formatDateTime(lead.createdAt)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 04: BRIDGE TO USER'S EXTERNAL AUTOMATION APP                  */}
      {/* ===================================================================== */}
      {section === 'external_bridge' && (
        <div className="space-y-6">
          {/* Webhook Configuration & Endpoints */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleSaveSettings} className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">Conexão Webhook com seu Outro App de Postagens</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure a URL HTTPS do seu app externo (ou Make / n8n / Zapier) para receber conteúdos prontos com links rastreados e assinatura HMAC-SHA256.
                </p>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">URL Webhook do App Externo (HTTPS)</span>
                <input
                  type="url"
                  value={settings.outboundWebhookUrl}
                  onChange={(e) => setSettings((s) => ({ ...s, outboundWebhookUrl: e.target.value }))}
                  placeholder="https://seu-app-automacao.com/webhook/postagens"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={busyAction === 'save_settings'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Salvar Webhook</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDispatchWebhook({ isTest: true })}
                  disabled={busyAction !== null || !settings.outboundWebhookUrl}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 disabled:opacity-50 transition whitespace-nowrap cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{busyAction === 'test_webhook' ? 'Testando...' : 'Testar Webhook'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDispatchWebhook({})}
                  disabled={busyAction !== null || !settings.outboundWebhookUrl || totals.queuedCount === 0}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-emerald-700 bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-200 disabled:opacity-50 transition whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar Fila Pendente ({totals.queuedCount})</span>
                </button>
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-2.5 text-xs">
                <div className="font-medium text-slate-200">Endpoints de Integração para o seu App Externo</div>
                <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-slate-400">GET · Puxar fila pronta em JSON</div>
                    <div className="font-mono text-emerald-400 truncate">{pullQueueUrl}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText('pull_url', pullQueueUrl)}
                    className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'pull_url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-slate-400">POST · Retorno de post publicado / lead capturado</div>
                    <div className="font-mono text-sky-400 truncate">{inboundCallbackUrl}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText('inbound_url', inboundCallbackUrl)}
                    className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'inbound_url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-slate-500">
                  {metaEnvStatus.hasWebhookSecret
                    ? 'Protegido por AUTOMATION_WEBHOOK_SECRET: envie o header X-Bridge-Token nas chamadas externas.'
                    : 'Dica: adicione AUTOMATION_WEBHOOK_SECRET nos Secrets para exigir token X-Bridge-Token e assinatura HMAC.'}
                </p>
              </div>
            </form>

            {/* Add Manual Item to Queue (5 cols) */}
            <form onSubmit={handleManualQueueSubmit} className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3.5">
              <div>
                <h3 className="text-base font-semibold text-white">Adicionar Conteúdo na Fila</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enfileire manualmente qualquer post com link rastreado para seu app externo publicar.
                </p>
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Título do Conteúdo</span>
                <input
                  type="text"
                  required
                  value={queueTitle}
                  onChange={(e) => setQueueTitle(e.target.value)}
                  placeholder="Ex: Reels +100 Atividades PDF"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Canal Destino</span>
                <select
                  value={queueChannel}
                  onChange={(e) => setQueueChannel(e.target.value as BridgeQueueItem['channel'])}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="instagram_reels">Instagram Reels</option>
                  <option value="facebook_page">Página Facebook</option>
                  <option value="youtube_shorts">YouTube Shorts</option>
                  <option value="google_business">Perfil da Empresa Google</option>
                  <option value="multi_channel">Multi-Canal</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Legenda Completa</span>
                <textarea
                  rows={3}
                  required
                  value={queueCaption}
                  onChange={(e) => setQueueCaption(e.target.value)}
                  placeholder="Texto pronto com chamada para o link..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Link Rastreado</span>
                <input
                  type="url"
                  value={queueTrackedUrl}
                  onChange={(e) => setQueueTrackedUrl(e.target.value)}
                  placeholder={links[0]?.shortUrl || campDestUrl}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">URL da Mídia (opcional)</span>
                <input
                  type="url"
                  value={queueMediaUrl}
                  onChange={(e) => setQueueMediaUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </label>
              <button
                type="submit"
                disabled={busyAction === 'queue_item'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar à Fila de Disparo</span>
              </button>
            </form>
          </div>

          {/* Inline Visual Preview for Selected Queue Item */}
          {selectedQueuePreview && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Preview do Item na Fila: {selectedQueuePreview.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Canal: {CHANNEL_LABELS[selectedQueuePreview.channel] || selectedQueuePreview.channel} · Status atual:{' '}
                    <strong className="text-amber-300">
                      {selectedQueuePreview.status === 'queued'
                        ? 'Na fila (ainda NÃO publicado — aguardando envio ao seu app externo)'
                        : selectedQueuePreview.status === 'dispatched'
                        ? 'Enviado ao app externo'
                        : selectedQueuePreview.status === 'published'
                        ? 'Publicado'
                        : 'Falhou no envio'}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedQueuePreview(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  title="Fechar preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-5 aspect-[16/10] bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center">
                  {isSafeImageSrc(selectedQueuePreview.mediaUrl) ? (
                    <img
                      src={selectedQueuePreview.mediaUrl}
                      alt={selectedQueuePreview.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-4 text-center space-y-1.5">
                      <ImageIcon className="w-7 h-7 text-amber-400/80 mx-auto" />
                      <div className="text-xs font-medium text-amber-300">Sem imagem/vídeo anexado</div>
                      <div className="text-[11px] text-slate-400">
                        Este item só tem texto e link. Anexe uma mídia no seu app externo ou no campo URL da Mídia.
                      </div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-7 space-y-3 text-xs">
                  {selectedQueuePreview.hook && (
                    <div>
                      <div className="text-slate-400 font-medium">Gancho (3s iniciais):</div>
                      <div className="text-white font-semibold mt-0.5">{selectedQueuePreview.hook}</div>
                    </div>
                  )}
                  <div>
                    <div className="text-slate-400 font-medium">Legenda / Escrita que será postada:</div>
                    <p className="text-slate-200 whitespace-pre-line mt-1 bg-slate-950 border border-slate-800 rounded-lg p-3 leading-relaxed">
                      {selectedQueuePreview.caption}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="font-mono text-emerald-400 truncate max-w-md">
                      Link: {selectedQueuePreview.trackedUrl}
                    </div>
                    <span
                      className={
                        hasSalesOrLeadCta(`${selectedQueuePreview.hook} ${selectedQueuePreview.caption}`)
                          ? 'text-emerald-400 font-semibold'
                          : 'text-amber-300 font-medium'
                      }
                    >
                      {hasSalesOrLeadCta(`${selectedQueuePreview.hook} ${selectedQueuePreview.caption}`)
                        ? 'CTA detectado na escrita'
                        : 'Atenção: adicione um CTA claro na legenda'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Queue Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Fila Pronta para o App Externo</h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">{queue.length} itens</span>
            </div>
            {queue.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                A fila está vazia. Gere conteúdos na aba 02 ou adicione manualmente acima.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Conteúdo</th>
                      <th className="px-4 py-3 font-medium">Canal</th>
                      <th className="px-4 py-3 font-medium">Link Rastreado</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {queue.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3 max-w-xs">
                          <div className="font-medium text-white truncate">{item.title}</div>
                          <div className="text-slate-400 truncate">{item.caption}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{CHANNEL_LABELS[item.channel] || item.channel}</td>
                        <td className="px-4 py-3 font-mono text-emerald-400 truncate max-w-[200px]">{item.trackedUrl}</td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              item.status === 'published'
                                ? 'text-emerald-400 font-medium'
                                : item.status === 'dispatched'
                                ? 'text-sky-400 font-medium'
                                : item.status === 'failed'
                                ? 'text-rose-400 font-medium'
                                : 'text-amber-300 font-medium'
                            }
                          >
                            {item.status === 'queued'
                              ? 'Na fila'
                              : item.status === 'dispatched'
                              ? 'Enviado'
                              : item.status === 'published'
                              ? 'Publicado'
                              : 'Falhou'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedQueuePreview(item)}
                              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
                              title="Ver preview de imagem, texto e CTA"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDispatchWebhook({ itemId: item.id })}
                              disabled={!settings.outboundWebhookUrl || busyAction !== null}
                              className="text-emerald-400 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
                              title="Enviar este item agora"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyText(item.id, JSON.stringify(item, null, 2))}
                              className="text-slate-300 hover:text-white cursor-pointer"
                              title="Copiar JSON"
                            >
                              {copiedKey === item.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteQueueItem(item.id)}
                              className="text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bridge Logs */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Histórico de Envios e Retornos da Ponte</h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">{bridgeLogs.length} eventos</span>
            </div>
            {bridgeLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Nenhum disparo ou retorno de webhook registrado ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
                {bridgeLogs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <span className={log.status === 'success' ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                        {log.direction === 'outbound' ? 'Saída' : 'Entrada'} · {log.status === 'success' ? 'OK' : 'Erro'}
                      </span>
                      <span className="text-slate-500"> · {log.endpoint} · </span>
                      <span className="text-slate-200">{log.summary}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-500 shrink-0">{formatDateTime(log.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
