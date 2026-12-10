import React from 'react';
import {
  Sparkles,
  ShieldCheck,
  Bell,
  CloudCheck,
  TrendingUp,
  DollarSign,
  Radio,
  ExternalLink,
  Flame,
  LayoutTemplate,
  Target,
  Zap,
  Bot,
  Mail,
  Share2,
  Smartphone,
  MessageCircle,
  Globe,
  HardDrive
} from 'lucide-react';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  totalRevenue: number;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  onOpen2FA: () => void;
  is2FAEnabled: boolean;
  onPreviewBridge: () => void;
  onOpenSupabase: () => void;
  onOpenVercel?: () => void;
  onResetAllMetrics?: () => void;
  onOpenPWAInstall?: () => void;
  onOpenBackupTransfer?: () => void;
  firebaseSyncStatus?: 'connecting' | 'synced' | 'error';
  cloudProvider?: 'supabase' | 'firebase';
  cloudCampaignsCount?: number;
  isSyncingCloud?: boolean;
  onForceCloudSync?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  totalRevenue,
  unreadNotificationsCount,
  onOpenNotifications,
  onOpen2FA,
  is2FAEnabled,
  onPreviewBridge,
  onOpenSupabase,
  onOpenVercel,
  onResetAllMetrics,
  onOpenPWAInstall,
  onOpenBackupTransfer,
  firebaseSyncStatus = 'synced',
  cloudProvider = 'firebase',
  cloudCampaignsCount,
  isSyncingCloud = false,
  onForceCloudSync,
}) => {
  const tabs = [
    { id: 'dashboard', label: 'Dashboard & Métricas', icon: TrendingUp },
    { id: 'chrome_fb_groups', label: '🤖 Grupos no Chrome • Disparos & Campanhas', icon: Share2, badge: '🔥 Disparar FB & Stories' },
    { id: 'global_mediascalers', label: '🌍 Modo Global • MediaScalers', icon: Globe, badge: 'Qualquer País' },
    { id: 'traffic_hub', label: 'Central de Tráfego & API Meta', icon: Zap, badge: 'Meta + Google + CAPI' },
    { id: 'campaigns', label: 'Minhas Campanhas', icon: DollarSign },
    { id: 'robo_cidades', label: 'Robô Divulgador & Cidades', icon: Bot, badge: 'Destravar 1ª Venda' },
    { id: 'whatsapp_x1', label: 'Robô WhatsApp X1', icon: MessageCircle, badge: 'Funil X1' },
    { id: 'brevo_disparador', label: 'Disparador E-mail & WhatsApp', icon: Mail, badge: 'Brevo 579 Contatos' },
    { id: 'meta_ads', label: 'Alavanca Meta Ads', icon: Zap, badge: '🚀 10x Vendas' },
    { id: 'landing_builder', label: 'Criar / Editar Landing Page', icon: LayoutTemplate, badge: 'Editar R$' },
    { id: 'lead_finder', label: 'Achar Pessoas & Disparo Anti-Bloqueio', icon: Target, badge: 'Prospecção' },
    { id: 'pain_finder', label: 'Busca de Dores & Tendências', icon: Sparkles, badge: 'IA' },
    { id: 'creatives', label: 'Estúdio de Criativos IA', icon: Flame, badge: 'Viral' },
    { id: 'sales_bot', label: 'Robô de Vendas 24/7', icon: Radio },
    { id: 'tracking', label: 'Radar de Rastreio', icon: Radio, pulse: true },
    { id: 'reports', label: 'Relatórios IA', icon: TrendingUp },
    { id: 'security', label: 'Segurança & 2FA', icon: ShieldCheck },
  ];

  return (
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40 shadow-xl">
      {/* Top Bar for Family Income Highlights & Status */}
      <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-indigo-950/80 px-4 py-2 text-xs border-b border-emerald-900/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-emerald-400 font-semibold tracking-wide">
            MOTOR ORGÂNICO ANTI-BLOQUEIO ATIVO
          </span>
          <span className="text-slate-400 hidden sm:inline">|</span>
          <span className="text-slate-300 hidden sm:inline">
            Sem custo de anúncios na Meta • Alcance natural no Facebook, Instagram &amp; Stories
          </span>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setActiveTab('chrome_fb_groups')}
            className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 border border-emerald-400/80 text-white font-extrabold shadow-lg shadow-emerald-950/50 hover:brightness-110 transition cursor-pointer"
            title="Ir direto para a aba de Fazer Disparos nos 163 Grupos e Stories"
          >
            <span className="w-2 h-2 rounded-full bg-white inline-block animate-ping" />
            <span>🚀 Fazer Disparos &amp; Campanhas (163 Grupos)</span>
          </button>

          <div className="flex items-center gap-1.5 text-emerald-400 font-medium bg-emerald-950/60 px-2.5 py-1 rounded-full border border-emerald-800/40">
            <DollarSign className="w-3.5 h-3.5" />
            <span>Renda Familiar:</span>
            <strong className="text-white text-sm">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue)}
            </strong>
            {onResetAllMetrics && totalRevenue > 0 && (
              <button
                onClick={onResetAllMetrics}
                className="ml-1 text-[10px] text-amber-400 hover:text-amber-300 underline font-semibold transition"
                title="Zerar para começar do R$ 0,00 no modo 100% real"
              >
                (Zerar)
              </button>
            )}
          </div>

          <button
            onClick={onOpen2FA}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition border ${
              is2FAEnabled
                ? 'bg-slate-800 text-emerald-400 border-emerald-700/50'
                : 'bg-amber-950/50 text-amber-300 border-amber-700/50 hover:bg-amber-900/50'
            }`}
            title="Autenticação de 2 Fatores"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{is2FAEnabled ? '2FA Ativo' : 'Ativar 2FA'}</span>
          </button>

          <a
            href="https://wa.me/5541998778348"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition border bg-emerald-950/60 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60"
            title="Seu WhatsApp oficial de conversão configurado"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-medium">WhatsApp: (41) 99877-8348</span>
          </a>

          <button
            onClick={onOpenSupabase}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition border cursor-pointer ${
              cloudProvider === 'supabase'
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/70 font-bold hover:bg-emerald-900/70'
                : 'bg-slate-800 text-cyan-400 border-cyan-800/60 hover:bg-cyan-950/50'
            }`}
            title="Configurar / Trocar Banco de Dados para Supabase (fluentimmersion)"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                cloudProvider === 'supabase' ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'
              }`}
            />
            <span>{cloudProvider === 'supabase' ? 'Supabase (Ativo)' : 'Supabase'}</span>
          </button>

          {onOpenVercel && (
            <button
              onClick={onOpenVercel}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition border bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700/80 hover:text-white hover:border-slate-600"
              title="Como Hospedar no Vercel & Ter Link Próprio"
            >
              <span className="font-mono text-[10px] text-white">▲</span>
              <span>Vercel / Link</span>
            </button>
          )}


          {onOpenPWAInstall && (
            <button
              onClick={onOpenPWAInstall}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs transition border bg-gradient-to-r from-emerald-600/30 to-teal-600/30 border-emerald-500/60 text-emerald-300 hover:text-white hover:bg-emerald-600/50 hover:border-emerald-400 font-bold shadow-sm cursor-pointer"
              title="Instalar AutoViral AI no Celular (Android APK / WebAPK e iOS)"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>📱 Instalar App / APK</span>
            </button>
          )}

          {onOpenBackupTransfer && (
            <button
              type="button"
              onClick={onOpenBackupTransfer}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs transition border bg-indigo-950/70 border-indigo-500/60 text-indigo-200 hover:text-white hover:bg-indigo-600/60 hover:border-indigo-400 font-bold shadow-sm cursor-pointer"
              title="Salvar 100% tudo para usar em outro navegador ou Aba Anônima (Link Mágico + Backup JSON)"
            >
              <HardDrive className="w-3.5 h-3.5 text-indigo-300" />
              <span>Salvar Tudo / Outro Navegador</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onForceCloudSync?.()}
            disabled={isSyncingCloud}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border shadow-sm transition cursor-pointer ${
              isSyncingCloud || (cloudProvider === 'firebase' && firebaseSyncStatus === 'connecting')
                ? 'bg-amber-950/70 text-amber-300 border-amber-700/60 hover:bg-amber-900/60'
                : firebaseSyncStatus === 'error'
                ? 'bg-rose-950/70 text-rose-300 border-rose-700/60 hover:bg-rose-900/60'
                : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
            }`}
            title={
              cloudProvider === 'supabase'
                ? 'Clique para sincronizar PC ↔ Celular no seu Supabase agora'
                : 'Clique para forçar sincronização PC ↔ Celular na Nuvem agora'
            }
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isSyncingCloud || (cloudProvider === 'firebase' && firebaseSyncStatus === 'connecting')
                  ? 'bg-amber-400 animate-ping'
                  : firebaseSyncStatus === 'error'
                  ? 'bg-rose-400'
                  : 'bg-emerald-400 animate-pulse'
              }`}
            />
            <span className="font-semibold tracking-wide">
              {isSyncingCloud
                ? 'Sincronizando Nuvem...'
                : cloudProvider === 'supabase'
                ? firebaseSyncStatus === 'error'
                  ? 'Reconectar Supabase'
                  : `Nuvem Supabase: Sincronizado${typeof cloudCampaignsCount === 'number' ? ` (${cloudCampaignsCount})` : ''}`
                : firebaseSyncStatus === 'error'
                ? 'Reconectar Nuvem Firebase'
                : firebaseSyncStatus === 'connecting'
                ? 'Conectando Firebase...'
                : `Nuvem Firebase: Sincronizado${typeof cloudCampaignsCount === 'number' ? ` (${cloudCampaignsCount})` : ''}`}
            </span>
          </button>

          <button
            onClick={onOpenNotifications}
            className="relative p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            aria-label="Notificações"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full text-[10px] w-4 h-4 flex items-center justify-center font-bold animate-pulse">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Header Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 text-white font-extrabold text-lg">
            AV
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-white tracking-tight">AutoViral AI</h1>
              <span className="bg-indigo-900/60 text-indigo-300 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border border-indigo-700/50">
                Robô de Vendas 24/7
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Tráfego orgânico autônomo, busca de dores e conversões para renda familiar
            </p>
          </div>
        </div>

        {/* Action Button: Live Smart Link Preview */}
        <div className="flex items-center gap-2">
          <button
            onClick={onPreviewBridge}
            className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-md shadow-emerald-600/20 transition transform active:scale-95"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Ver Link do Produto (Página do Lead)</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto scrollbar-none gap-1 border-t border-slate-800/80">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-all ${
                isActive
                  ? 'border-emerald-500 text-emerald-400 bg-slate-800/40'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <Icon className={`w-4 h-4 ${tab.pulse ? 'text-rose-400 animate-pulse' : ''}`} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                    tab.badge === 'IA'
                      ? 'bg-indigo-900/80 text-indigo-300'
                      : 'bg-emerald-900/80 text-emerald-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </header>
  );
};
