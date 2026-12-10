/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { DashboardOverview } from './components/DashboardOverview';
import { PainFinderTab } from './components/PainFinderTab';
import { CreativeStudioTab } from './components/CreativeStudioTab';
import { SalesBotTab } from './components/SalesBotTab';
import { RealtimeTrackingTab } from './components/RealtimeTrackingTab';
import { CampaignManagerTab } from './components/CampaignManagerTab';
import { AIReportsTab } from './components/AIReportsTab';
import { LeadFinderTab } from './components/LeadFinderTab';
import { LandingPageBuilderTab } from './components/LandingPageBuilderTab';
import { PublicLeadLanding } from './components/PublicLeadLanding';
import { BridgePageModal } from './components/BridgePageModal';
import { Security2FAModal } from './components/Security2FAModal';
import { NotificationsModal } from './components/NotificationsModal';
import { SupabaseModal } from './components/SupabaseModal';
import { VercelModal } from './components/VercelModal';
import { CustomerLeadsModal } from './components/CustomerLeadsModal';
import { MetaAdsBoosterTab } from './components/MetaAdsBoosterTab';
import { RoboDivulgadorCidades } from './components/RoboDivulgadorCidades';
import { BrevoEmailWhatsAppTab } from './components/BrevoEmailWhatsAppTab';
import { ChromeFbGroupsTab } from './components/ChromeFbGroupsTab';
import { GlobalMediaScalersTab } from './components/GlobalMediaScalersTab';
import { OrganicTrafficHubTab } from './components/OrganicTrafficHubTab';
import { WhatsAppFunnelX1Tab } from './components/WhatsAppFunnelX1Tab';
import { ManyChatPreChatPage } from './components/ManyChatPreChatPage';
import { PWAInstallModal } from './components/PWAInstallModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BackupTransferModal } from './components/BackupTransferModal';
import { getCampaignSlug, getShortFunnelSlug } from './utils/campaignSlug';
import { safeSetLocalStorageJson, pruneExpendableStorage } from './utils/safeStorage';
import {
  collectFullWorkspaceBackup,
  collectNonSecretExtraKeys,
  applyNonSecretExtraKeysToLocalStorage,
  applyFullWorkspaceSnapshotToLocalStorage,
  isBrowserStorageBlank,
} from './utils/fullBackupSync';
import { INITIAL_CAMPAIGNS } from './data/defaultCampaigns';
import { Campaign, TrackingEvent, PainPointData, PushNotification, CustomerLead } from './types';
import {
  fetchSupabaseCampaigns,
  saveCampaignToSupabase,
  deleteCampaignFromSupabase,
  isSupabaseConnected,
  getPrimaryCloudProvider,
  fetchAllAutoViralFromSupabase,
  pushLocalSnapshotToSupabase,
  autoFailoverToSupabaseOnQuota,
  CloudDbProvider,
} from './lib/supabaseClient';
import {
  saveCampaignToFirebase,
  deleteCampaignFromFirebase,
  subscribeFirebaseCampaigns,
  subscribeDeletedCampaignIds,
  saveTrackingEventToFirebase,
  subscribeTrackingEvents,
  subscribeCustomerLeads,
  saveCustomerLeadToFirebase,
  deleteCustomerLeadFromFirebase,
  saveWorkspaceSyncToFirebase,
  subscribeWorkspaceSync,
  pullFullCloudSnapshotFromFirebase,
  saveGlobalWorkspaceSyncToFirebase,
  subscribeGlobalWorkspaceSync,
  pullGlobalWorkspaceSyncFromFirebase,
  saveExtrasWorkspaceToFirebase,
  pullExtrasWorkspaceFromFirebase,
  saveTransferVaultToFirebase,
  pullTransferVaultFromFirebase,
  fetchRecoverableArchivedCampaigns,
  restoreArchivedCampaignToFirebase,
  resetFirebaseQuotaPause,
  WorkspaceSyncData,
  GlobalWorkspaceSyncData,
} from './lib/firebase';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const activeTabRef = React.useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
    try {
      localStorage.setItem('autoviral_active_main_tab', activeTab);
    } catch {}
  }, [activeTab]);
  const [selectedCampaignForDispatches, setSelectedCampaignForDispatches] = useState<string | null>(null);
  const pushedUnsyncedCampaignIdsRef = React.useRef<Set<string>>(new Set());
  const [deletedCampaignIds, setDeletedCampaignIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('autoviral_deleted_campaign_ids');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch {}
    // Pre-blacklist fictitious demo campaigns so they never resurrect
    return new Set(['camp-1', 'camp-2', 'camp-3']);
  });

  const [campaigns, setCampaigns] = useState<Campaign[]>(() => {
    try {
      const savedDeleted = localStorage.getItem('autoviral_deleted_campaign_ids');
      const delSet = savedDeleted ? new Set(JSON.parse(savedDeleted)) : new Set(['camp-1', 'camp-2', 'camp-3']);
      const mergedMap = new Map<string, Campaign>();

      const pushList = (raw: string | null) => {
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((c: any) => {
              if (c?.id && !delSet.has(c.id) && !mergedMap.has(c.id)) {
                mergedMap.set(c.id, c);
              }
            });
          }
        } catch {}
      };

      pushList(localStorage.getItem('autoviral_campaigns'));
      pushList(localStorage.getItem('autoviral_managed_campaigns_v5'));

      if (mergedMap.size > 0) {
        INITIAL_CAMPAIGNS.forEach((d) => {
          if (!mergedMap.has(d.id) && !delSet.has(d.id)) {
            mergedMap.set(d.id, d);
          }
        });
        return Array.from(mergedMap.values()).map((c) => {
          if (c.id === 'camp-tarefinhas-autismo' && (c.price === 37 || c.price === 3.99 || !c.price)) {
            return { ...c, price: 9.90, oldPrice: 47.0 };
          }
          return c;
        });
      }
      return INITIAL_CAMPAIGNS.filter((c) => !delSet.has(c.id));
    } catch {
      return INITIAL_CAMPAIGNS;
    }
  });

  const [trackingEvents, setTrackingEvents] = useState<TrackingEvent[]>(() => {
    try {
      const saved = localStorage.getItem('autoviral_tracking_events');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [customerLeads, setCustomerLeads] = useState<CustomerLead[]>([]);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [is2FAEnabled, setIs2FAEnabled] = useState(false);
  const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isVercelModalOpen, setIsVercelModalOpen] = useState(false);
  const [isPWAInstallModalOpen, setIsPWAInstallModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [vaultRestoredBanner, setVaultRestoredBanner] = useState<string | null>(null);
  const [bridgeModalCampaign, setBridgeModalCampaign] = useState<Campaign | null>(null);
  const [cloudProvider, setCloudProvider] = useState<CloudDbProvider>(() => getPrimaryCloudProvider());
  const cloudProviderRef = React.useRef<CloudDbProvider>(cloudProvider);
  const [firebaseSyncStatus, setFirebaseSyncStatus] = useState<'connecting' | 'synced' | 'error'>(() =>
    getPrimaryCloudProvider() === 'supabase' ? 'synced' : 'connecting'
  );
  const [firebaseQuotaExceeded, setFirebaseQuotaExceeded] = useState<boolean>(false);
  const [autoSwitchedBanner, setAutoSwitchedBanner] = useState<boolean>(false);
  const [cloudCampaignsCount, setCloudCampaignsCount] = useState<number>(0);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [recoverableCampaigns, setRecoverableCampaigns] = useState<Campaign[]>([]);
  const [isPublicLeadMode, setIsPublicLeadMode] = useState<boolean>(() => {
    try {
      const search = window.location.search;
      return search.includes('p=') || search.includes('lead=') || search.includes('camp=');
    } catch {
      return false;
    }
  });
  const [isShortManyChatMode, setIsShortManyChatMode] = useState<boolean>(() => {
    try {
      return window.location.pathname.startsWith('/z/');
    } catch {
      return false;
    }
  });


  // Selected pain from PainFinder passed to CreativeStudio
  const [selectedPainForCreative, setSelectedPainForCreative] = useState<PainPointData | null>(null);
  const [selectedNicheForCreative, setSelectedNicheForCreative] = useState<string>('psicopedagogia');

  // Push notifications
  const [notifications, setNotifications] = useState<PushNotification[]>([
    {
      id: 'n-1',
      title: '🎉 Nova Venda no Pix Confirmada!',
      message: 'Você recebeu R$ 97,00 referente ao Desafio Detox 21 Dias.',
      time: 'Há 12 min',
      type: 'sale',
      read: false,
    },
    {
      id: 'n-2',
      title: '🚀 Pico de Visualizações no TikTok',
      message: 'Seu vídeo com gancho dos 5 minutos alcançou 4.800 pessoas organicamente.',
      time: 'Há 45 min',
      type: 'traffic',
      read: false,
    },
    {
      id: 'n-3',
      title: '🛡️ Auditoria Anti-Bloqueio Concluída',
      message: 'Todas as suas campanhas estão 100% livres de risco nas diretrizes do algoritmo.',
      time: 'Há 2h',
      type: 'security',
      read: true,
    },
  ]);

  // Clean up redundant legacy duplicate keys once hydrated so 5MB localStorage quota stays free
  useEffect(() => {
    pruneExpendableStorage();
  }, []);

  // Save campaigns to localStorage safely (compacting large base64 images only if browser quota is exceeded)
  useEffect(() => {
    safeSetLocalStorageJson('autoviral_campaigns', campaigns);
  }, [campaigns]);

  const mergeWorkspaceIntoLocalStorage = React.useCallback((cloud: WorkspaceSyncData) => {
    if (!cloud || typeof cloud !== 'object') return;
    const safeRead = (k: string) => {
      try {
        const r = localStorage.getItem(k);
        return r ? JSON.parse(r) : null;
      } catch {
        return null;
      }
    };
    const safeWrite = (k: string, val: any) => {
      safeSetLocalStorageJson(k, val);
    };

    if (cloud.savedCopiesMap && typeof cloud.savedCopiesMap === 'object') {
      const prev = safeRead('autoviral_saved_copies_v1') || {};
      const next = { ...prev };
      Object.entries(cloud.savedCopiesMap).forEach(([id, entry]: [string, any]) => {
        if (!entry) return;
        if (!next[id] || (entry.savedAt && (!next[id].savedAt || entry.savedAt > next[id].savedAt))) {
          next[id] = entry;
        }
      });
      safeWrite('autoviral_saved_copies_v1', next);
    }

    const mergeArrayByKey = (keys: string[], incoming: any[] | undefined, idKey: string) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      const existing: any[] = safeRead(keys[0]) || [];
      const seen = new Set(existing.map((item) => String(item?.[idKey] || '').toLowerCase()).filter(Boolean));
      const fresh = incoming.filter((item) => {
        const k = String(item?.[idKey] || '').toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (fresh.length > 0) {
        const combined = [...fresh, ...existing];
        keys.forEach((k) => safeWrite(k, combined));
      }
    };

    mergeArrayByKey(['autoviral_fb_audiences_v4', 'autoviral_fb_audiences_v3'], cloud.audiences, 'id');
    mergeArrayByKey(['autoviral_fb_mapped_groups_v5_real', 'autoviral_fb_mapped_groups_v3'], cloud.mappedGroups, 'url');
    mergeArrayByKey(['autoviral_yt_videos_v2'], cloud.youtubeVideos, 'url');
    mergeArrayByKey(['autoviral_pinterest_pins_v1'], cloud.pinterestPins, 'id');
    mergeArrayByKey(['autoviral_insta_campaigns_v1'], cloud.instaCampaigns, 'id');
    mergeArrayByKey(['autoviral_insta_story_queue', 'autoviral_insta_story_queue_v2'], cloud.storyQueue, 'id');
    mergeArrayByKey(['autoviral_insta_mapped_targets_v2'], cloud.mappedInstaTargets, 'handle');
    mergeArrayByKey(['autoviral_custom_copy_presets_v1'], cloud.customCopyPresets, 'id');

    if (cloud.whatsappX1Flows && typeof cloud.whatsappX1Flows === 'object') {
      const prevFlows = safeRead('autoviral_whatsapp_x1_flows_v1') || {};
      const nextFlows = { ...prevFlows };
      Object.entries(cloud.whatsappX1Flows).forEach(([campId, flow]: [string, any]) => {
        if (!flow) return;
        if (!nextFlows[campId] || (flow.updatedAt && (!nextFlows[campId].updatedAt || flow.updatedAt > nextFlows[campId].updatedAt))) {
          nextFlows[campId] = flow;
        }
      });
      safeWrite('autoviral_whatsapp_x1_flows_v1', nextFlows);
    }

    window.dispatchEvent(new CustomEvent('autoviral_workspace_synced', { detail: cloud }));
  }, []);

  const mergeGlobalWorkspaceIntoLocalStorage = React.useCallback((cloud: GlobalWorkspaceSyncData) => {
    if (!cloud || typeof cloud !== 'object') return;
    const safeRead = (k: string) => {
      try {
        const r = localStorage.getItem(k);
        return r ? JSON.parse(r) : null;
      } catch {
        return null;
      }
    };
    const safeWrite = (k: string, val: any) => {
      safeSetLocalStorageJson(k, val);
    };
    const mergeArrayByKey = (key: string, incoming: any[] | undefined, idKey: string) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      const existing: any[] = safeRead(key) || [];
      const seen = new Set(existing.map((item) => String(item?.[idKey] || '').toLowerCase()).filter(Boolean));
      const fresh = incoming.filter((item) => {
        const k = String(item?.[idKey] || '').toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (fresh.length > 0) {
        safeWrite(key, [...fresh, ...existing]);
      }
    };

    // Merge dismissedRecoveryKeys first so already-restored/dismissed trash or orphans never resurrect from cloud
    if (Array.isArray(cloud.dismissedRecoveryKeys) && cloud.dismissedRecoveryKeys.length > 0) {
      const prevDismissed: string[] = safeRead('autoviral_global_dismissed_recovery_v1') || [];
      const mergedDismissedSet = new Set([
        ...prevDismissed.map((k) => String(k).toLowerCase()),
        ...cloud.dismissedRecoveryKeys.map((k) => String(k).toLowerCase()),
      ]);
      safeWrite('autoviral_global_dismissed_recovery_v1', Array.from(mergedDismissedSet).slice(-400));
    }

    const dismissedList: string[] = safeRead('autoviral_global_dismissed_recovery_v1') || [];
    const dismissedSet = new Set(dismissedList.map((k) => String(k).toLowerCase()));
    const filteredCloudTrash = Array.isArray(cloud.globalTrashAudiences)
      ? cloud.globalTrashAudiences.filter((t: any) => !t?.id || !dismissedSet.has(`trash:${String(t.id).toLowerCase()}`))
      : undefined;

    mergeArrayByKey('autoviral_global_audiences_v1', cloud.globalAudiences, 'id');
    mergeArrayByKey('autoviral_global_audiences_trash_v1', filteredCloudTrash, 'id');
    mergeArrayByKey('autoviral_global_fb_groups_v1', cloud.globalGroups, 'url');
    mergeArrayByKey('autoviral_global_offers_v1', cloud.globalOffers, 'id');

    window.dispatchEvent(new CustomEvent('autoviral_global_workspace_synced', { detail: cloud }));
  }, []);

  const syncWithSupabaseNow = React.useCallback(async () => {
    if (!isSupabaseConnected()) return;
    try {
      const snap = await fetchAllAutoViralFromSupabase();

      let delSet = new Set<string>(['camp-1', 'camp-2', 'camp-3']);
      try {
        const savedDel = localStorage.getItem('autoviral_deleted_campaign_ids');
        if (savedDel) delSet = new Set(JSON.parse(savedDel));
      } catch {}
      if (Array.isArray(snap.deletedIds) && snap.deletedIds.length > 0) {
        snap.deletedIds.forEach((id) => delSet.add(id));
        setDeletedCampaignIds(new Set(delSet));
        try {
          localStorage.setItem('autoviral_deleted_campaign_ids', JSON.stringify(Array.from(delSet)));
        } catch {}
      }

      const validCloud = (snap.campaigns || []).filter((c) => !delSet.has(c.id));
      setCloudCampaignsCount(validCloud.length);
      if (validCloud.length > 0) {
        setCampaigns((prev) => {
          const cloudMap = new Map(validCloud.map((c) => [c.id, c]));
          const updatedPrev = prev
            .filter((p) => !delSet.has(p.id))
            .map((p) => {
              const cl = cloudMap.get(p.id);
              if (!cl) return p;
              cloudMap.delete(p.id);
              return cl;
            });
          const extraCloud = Array.from(cloudMap.values());
          const merged = [...extraCloud, ...updatedPrev];
          safeSetLocalStorageJson('autoviral_campaigns', merged);
          return merged;
        });
      }

      if (snap.workspace) {
        mergeWorkspaceIntoLocalStorage(snap.workspace);
      }
      if (snap.globalWorkspace) {
        mergeGlobalWorkspaceIntoLocalStorage(snap.globalWorkspace);
      }
      if (snap.extrasWorkspace) {
        applyNonSecretExtraKeysToLocalStorage(snap.extrasWorkspace, { mergeOnly: true });
        window.dispatchEvent(new CustomEvent('autoviral_full_state_restored'));
      }
      if (Array.isArray(snap.customerLeads) && snap.customerLeads.length > 0) {
        setCustomerLeads((prev) => {
          const map = new Map<string, CustomerLead>();
          snap.customerLeads!.forEach((l) => l?.id && map.set(l.id, l));
          prev.forEach((l) => l?.id && !map.has(l.id) && map.set(l.id, l));
          return Array.from(map.values());
        });
      }
      if (Array.isArray(snap.trackingEvents) && snap.trackingEvents.length > 0) {
        setTrackingEvents((prev) => {
          const map = new Map<string, TrackingEvent>();
          snap.trackingEvents!.forEach((e) => e?.id && map.set(e.id, e));
          prev.forEach((e) => e?.id && !map.has(e.id) && map.set(e.id, e));
          const merged = Array.from(map.values()).slice(0, 300);
          safeSetLocalStorageJson('autoviral_tracking_events', merged);
          return merged;
        });
      }

      setFirebaseQuotaExceeded(false);
      setFirebaseSyncStatus('synced');
    } catch (err) {
      console.warn('Supabase sync notice:', err);
      if (cloudProviderRef.current === 'supabase') {
        setFirebaseSyncStatus('error');
      }
    }
  }, [mergeWorkspaceIntoLocalStorage, mergeGlobalWorkspaceIntoLocalStorage]);

  // 0. Listen to Cloud Provider switch (Supabase <-> Firebase) & poll Supabase when primary
  useEffect(() => {
    cloudProviderRef.current = cloudProvider;
    const onProviderChanged = (e: Event) => {
      const next: CloudDbProvider = (e as CustomEvent)?.detail?.provider || getPrimaryCloudProvider();
      cloudProviderRef.current = next;
      setCloudProvider(next);
      if (next === 'supabase') {
        setFirebaseQuotaExceeded(false);
        setFirebaseSyncStatus('synced');
        syncWithSupabaseNow();
      }
    };
    window.addEventListener('autoviral_db_provider_changed', onProviderChanged);

    let supaPoll: ReturnType<typeof setInterval> | undefined;
    if (cloudProvider === 'supabase') {
      setFirebaseQuotaExceeded(false);
      syncWithSupabaseNow();
      supaPoll = setInterval(syncWithSupabaseNow, 30000);
    }

    return () => {
      window.removeEventListener('autoviral_db_provider_changed', onProviderChanged);
      if (supaPoll) clearInterval(supaPoll);
    };
  }, [cloudProvider, syncWithSupabaseNow]);

  // 1. Subscribe to Firebase deleted campaign IDs (skipped when Supabase is primary)
  useEffect(() => {
    if (cloudProvider === 'supabase') return;
    const unsubDeleted = subscribeDeletedCampaignIds((ids) => {
      if (ids && ids.length > 0) {
        setDeletedCampaignIds(new Set(ids));
        try {
          localStorage.setItem('autoviral_deleted_campaign_ids', JSON.stringify(ids));
        } catch {}
      }
    });
    return () => unsubDeleted();
  }, [cloudProvider]);

  // 2. Real-time Firebase Firestore campaigns listener (skipped when Supabase is primary)
  useEffect(() => {
    if (cloudProvider === 'supabase') return;
    const unsubCampaigns = subscribeFirebaseCampaigns(
      (cloudCampaigns) => {
        if (cloudProviderRef.current === 'supabase') return;
        setFirebaseSyncStatus('synced');
        setCloudCampaignsCount(cloudCampaigns?.length || 0);
        if (cloudCampaigns && cloudCampaigns.length > 0) {
          let delSet = deletedCampaignIds;
          try {
            const savedDeleted = localStorage.getItem('autoviral_deleted_campaign_ids');
            if (savedDeleted) delSet = new Set(JSON.parse(savedDeleted));
          } catch {}
          const valid = cloudCampaigns.filter((c) => !delSet.has(c.id));
          if (valid.length > 0) {
            const cloudIds = new Set(valid.map((c) => c.id));
            const toPushOnce: Campaign[] = [];
            setCampaigns((prev) => {
              const localUnsynced = prev.filter((p) => !cloudIds.has(p.id) && !delSet.has(p.id));
              localUnsynced.forEach((lu) => {
                if (!pushedUnsyncedCampaignIdsRef.current.has(lu.id)) {
                  toPushOnce.push(lu);
                }
              });
              const merged = [...valid, ...localUnsynced];
              safeSetLocalStorageJson('autoviral_campaigns', merged);
              return merged;
            });
            toPushOnce.forEach((lu) => {
              pushedUnsyncedCampaignIdsRef.current.add(lu.id);
              saveCampaignToFirebase(lu).catch(console.warn);
            });
          }
        }
      },
      (err) => {
        if (cloudProviderRef.current === 'supabase') return;
        console.warn('Firebase campaigns sync notice:', err);
        setFirebaseSyncStatus('error');
        const msg = String(err?.message || err || '').toLowerCase();
        if (msg.includes('quota') || msg.includes('resource-exhausted')) {
          setFirebaseQuotaExceeded(true);
          autoFailoverToSupabaseOnQuota().catch(() => {});
        }
      }
    );

    const onQuotaExceeded = () => {
      if (cloudProviderRef.current === 'supabase') return;
      setFirebaseQuotaExceeded(true);
      autoFailoverToSupabaseOnQuota().then((switched) => {
        if (switched) {
          setAutoSwitchedBanner(true);
          setFirebaseQuotaExceeded(false);
        }
      });
    };
    const onAutoFailover = () => {
      cloudProviderRef.current = 'supabase';
      setCloudProvider('supabase');
      setFirebaseQuotaExceeded(false);
      setFirebaseSyncStatus('synced');
      setAutoSwitchedBanner(true);
    };
    window.addEventListener('autoviral_firebase_quota_exceeded', onQuotaExceeded);
    window.addEventListener('autoviral_auto_failover_activated', onAutoFailover);

    return () => {
      unsubCampaigns();
      window.removeEventListener('autoviral_firebase_quota_exceeded', onQuotaExceeded);
      window.removeEventListener('autoviral_auto_failover_activated', onAutoFailover);
    };
  }, [deletedCampaignIds, cloudProvider]);

  // 2b. Root-level Firebase Workspace Sync listener (skipped when Supabase is primary)
  useEffect(() => {
    if (cloudProvider === 'supabase') return;
    const unsubWs = subscribeWorkspaceSync(mergeWorkspaceIntoLocalStorage);
    const unsubGlobalWs = subscribeGlobalWorkspaceSync(mergeGlobalWorkspaceIntoLocalStorage);
    return () => {
      unsubWs();
      unsubGlobalWs();
    };
  }, [cloudProvider, mergeWorkspaceIntoLocalStorage, mergeGlobalWorkspaceIntoLocalStorage]);

  // 2c. Discover archived/previous campaigns in Firebase settings so user can restore in 1 click if needed
  useEffect(() => {
    if (cloudProvider === 'supabase') return;
    let active = true;
    const activeIds = campaigns.map((c) => c.id);
    fetchRecoverableArchivedCampaigns(activeIds)
      .then((found) => {
        if (active) setRecoverableCampaigns(found);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campaigns, cloudProvider]);

  // 3. Real-time Firebase Firestore tracking events listener + Server /api/tracking/events sync
  useEffect(() => {
    const unsubTracking =
      cloudProvider === 'supabase'
        ? () => {}
        : subscribeTrackingEvents((cloudEvents) => {
            if (cloudProviderRef.current === 'supabase') return;
            if (cloudEvents && cloudEvents.length > 0) {
              setTrackingEvents(cloudEvents);
              safeSetLocalStorageJson('autoviral_tracking_events', cloudEvents.slice(0, 250));
            }
          });

    const syncServerTrackingEvents = async () => {
      try {
        const res = await fetch('/api/tracking/events');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.events) && data.events.length > 0) {
            setTrackingEvents((prev) => {
              const existingIds = new Set(prev.map((e) => e.id));
              const fresh = data.events.filter((e: TrackingEvent) => !existingIds.has(e.id));
              if (fresh.length === 0) return prev;
              const merged = [...fresh, ...prev].slice(0, 300);
              safeSetLocalStorageJson('autoviral_tracking_events', merged);
              return merged;
            });
          }
        }
      } catch {}
    };

    syncServerTrackingEvents();
    const serverPoll = setInterval(syncServerTrackingEvents, 12000);

    return () => {
      unsubTracking();
      clearInterval(serverPoll);
    };
  }, [cloudProvider]);

  // 4. Real-time Firebase Firestore customer leads & WhatsApp buyers listener
  useEffect(() => {
    const unsubCustomers =
      cloudProvider === 'supabase'
        ? () => {}
        : subscribeCustomerLeads(
            (cloudCustomers) => {
              if (cloudProviderRef.current === 'supabase') return;
              if (cloudCustomers && cloudCustomers.length > 0) {
                setCustomerLeads(cloudCustomers);
              }
            },
            (err) => console.warn('Customer leads sync notice:', err)
          );

    // Initial load from backend API
    fetch('/api/customers')
      .then((r) => r.json())
      .then((data) => {
        if (data.customers && Array.isArray(data.customers)) {
          setCustomerLeads((prev) => {
            if (prev.length === 0) return data.customers;
            const existingIds = new Set(prev.map((c) => c.id));
            const fresh = data.customers.filter((c: CustomerLead) => !existingIds.has(c.id));
            return [...prev, ...fresh];
          });
        }
      })
      .catch(() => {});

    return () => unsubCustomers();
  }, [cloudProvider]);

  // 5. Secondary fallback fetch from server backend and Supabase (non-destructive functional merge)
  useEffect(() => {
    let isMounted = true;

    const syncAllCampaigns = async () => {
      const incomingFromSecondary: Campaign[] = [];
      let delSet = deletedCampaignIds;
      try {
        const savedDeleted = localStorage.getItem('autoviral_deleted_campaign_ids');
        if (savedDeleted) delSet = new Set(JSON.parse(savedDeleted));
      } catch {}

      try {
        const res = await fetch('/api/campaigns');
        if (res.ok) {
          const json = await res.json();
          if (json.campaigns && Array.isArray(json.campaigns)) {
            json.campaigns.forEach((sc: Campaign) => {
              if (!delSet.has(sc.id)) incomingFromSecondary.push(sc);
            });
          }
        }
      } catch {}

      try {
        if (isSupabaseConnected()) {
          const supaCampaigns = await fetchSupabaseCampaigns();
          if (supaCampaigns && supaCampaigns.length > 0) {
            supaCampaigns.forEach((sc) => {
              if (!delSet.has(sc.id)) incomingFromSecondary.push(sc);
            });
          }
        }
      } catch (err) {
        console.warn('Supabase sync notice:', err);
      }

      if (isMounted && incomingFromSecondary.length > 0) {
        setCampaigns((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const onlyMissing = incomingFromSecondary.filter((sc) => !existingIds.has(sc.id));
          if (onlyMissing.length === 0) return prev;
          return [...prev, ...onlyMissing];
        });
      }
    };

    syncAllCampaigns();

    return () => {
      isMounted = false;
    };
  }, []);

  const totalRevenue = campaigns.reduce((acc, c) => acc + c.revenue, 0);

  // Handler to record a new tracking event (works online and client-side on Vercel)
  const handleAddTrackingEvent = async (eventData: Partial<TrackingEvent>) => {
    const targetCampaign =
      campaigns.find((c) => c.id === eventData.campaignId) || campaigns[0];

    const localEvent: TrackingEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      campaignId: eventData.campaignId || targetCampaign?.id || 'camp-tarefinhas-autismo',
      campaignTitle: eventData.campaignTitle || targetCampaign?.title || '+ 100 Tarefinha Educação Infantil e Autismo',
      niche: eventData.niche || targetCampaign?.niche || 'psicopedagogia',
      type: eventData.type || 'click',
      timestamp: new Date().toISOString(),
      geo: eventData.geo || { state: 'SP', city: 'Visitante Real', country: 'Brasil' },
      device: eventData.device || (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop'),
      ageBracket: eventData.ageBracket || '25-34',
      source: eventData.source || 'instagram',
      ...(typeof eventData.amount === 'number' ? { amount: eventData.amount } : {}),
      leadScore: eventData.leadScore || 85,
      durationSeconds: eventData.durationSeconds || 18,
      isSimulation: eventData.isSimulation ?? false,
    };

    // 1. Immediately update tracking events locally
    setTrackingEvents((prev) => {
      const updated = [localEvent, ...prev.slice(0, 299)];
      safeSetLocalStorageJson('autoviral_tracking_events', updated);
      return updated;
    });

    // 2. Update campaign metrics (clicks, conversions, revenue)
    setCampaigns((prev) => {
      const updatedCampaigns = prev.map((c) => {
        if (c.id === localEvent.campaignId) {
          const isClick = localEvent.type === 'click' || localEvent.type === 'whatsapp_click' || localEvent.type === 'checkout_click';
          const isConv = localEvent.type === 'conversion';
          const addRevenue = isConv ? (localEvent.amount || c.price) : 0;
          return {
            ...c,
            clicks: isClick ? c.clicks + 1 : c.clicks,
            conversions: isConv ? c.conversions + 1 : c.conversions,
            revenue: c.revenue + addRevenue,
          };
        }
        return c;
      });
      safeSetLocalStorageJson('autoviral_campaigns', updatedCampaigns);
      return updatedCampaigns;
    });

    // 3. Add Push Notification
    if (localEvent.type === 'conversion') {
      const newNotif: PushNotification = {
        id: `notif-${Date.now()}`,
        title: '💰 Nova Venda Fechada!',
        message: `Venda de R$ ${(localEvent.amount || targetCampaign?.price || 9.90).toFixed(2)} confirmada em ${localEvent.campaignTitle}!`,
        time: 'Agora mesmo',
        type: 'sale',
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
    } else if (localEvent.type === 'whatsapp_click') {
      const newNotif: PushNotification = {
        id: `notif-${Date.now()}`,
        title: '📲 Lead Chamando no WhatsApp!',
        message: `Um visitante clicou para tirar dúvidas no seu WhatsApp (${localEvent.campaignTitle}).`,
        time: 'Agora mesmo',
        type: 'traffic',
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
    } else if (localEvent.type === 'click') {
      const newNotif: PushNotification = {
        id: `notif-${Date.now()}`,
        title: '👀 Novo Acesso Rastreado!',
        message: `Visita registrada na página do lead via ${localEvent.source}.`,
        time: 'Agora mesmo',
        type: 'traffic',
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
    }

    // 4. Save to Firebase Firestore (syncs live to all devices and dashboard)
    saveTrackingEventToFirebase(localEvent).catch((err) =>
      console.warn('Firebase saveTrackingEvent error:', err)
    );
    if (targetCampaign) {
      const isClick = localEvent.type === 'click' || localEvent.type === 'whatsapp_click' || localEvent.type === 'checkout_click';
      const isConv = localEvent.type === 'conversion';
      const addRevenue = isConv ? (localEvent.amount || targetCampaign.price) : 0;
      saveCampaignToFirebase({
        ...targetCampaign,
        clicks: isClick ? targetCampaign.clicks + 1 : targetCampaign.clicks,
        conversions: isConv ? targetCampaign.conversions + 1 : targetCampaign.conversions,
        revenue: targetCampaign.revenue + addRevenue,
      }).catch(console.warn);
    }

    // 5. Send to Server endpoint if available
    try {
      await fetch('/api/tracking/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localEvent),
      });
    } catch {}
  };

  // Simulate a quick manual conversion with buyer WhatsApp for instant live demonstration
  const handleSimulateQuickConversion = async () => {
    try {
      const res = await fetch('/api/hotmart/simulate-sale', { method: 'POST' });
      if (res.ok) {
        const json = await res.json();
        if (json.lead) {
          saveCustomerLeadToFirebase(json.lead).catch(console.warn);
          setCustomerLeads((prev) => [json.lead, ...prev.filter((p) => p.id !== json.lead.id)]);
        }
        if (json.event) {
          setTrackingEvents((prev) => [json.event, ...prev]);
        }
        const notif: PushNotification = {
          id: `notif-${Date.now()}`,
          title: '🎉 Nova Venda Hotmart Aprovada!',
          message: `Comprador: ${json.lead?.name} • WhatsApp: +${json.lead?.phone}. Clique para conversar no WhatsApp.`,
          time: 'Agora mesmo',
          type: 'sale',
          read: false,
        };
        setNotifications((prev) => [notif, ...prev]);
        return;
      }
    } catch {}

    // Fallback simulation
    const targetCampaign = campaigns[Math.floor(Math.random() * campaigns.length)] || campaigns[0];
    const sampleBuyers = [
      { name: 'Patrícia Alves (Mãe & Pedagoga)', phone: '5541998778348' },
      { name: 'Mariana Castro (Mãe Atípica SP)', phone: '5511976543210' },
      { name: 'Renata Albuquerque (Psicopedagoga)', phone: '5521991234567' },
    ];
    const b = sampleBuyers[Math.floor(Math.random() * sampleBuyers.length)];
    const newLead: CustomerLead = {
      id: `lead-sim-${Date.now()}`,
      campaignId: targetCampaign.id,
      campaignTitle: targetCampaign.title,
      name: b.name,
      phone: b.phone,
      status: 'comprador_aprovado',
      amount: targetCampaign.price,
      source: 'hotmart_webhook',
      createdAt: new Date().toISOString(),
      notes: 'Compra Aprovada na Hotmart (Pix) • Teste do Webhook',
    };
    saveCustomerLeadToFirebase(newLead).catch(console.warn);
    setCustomerLeads((prev) => [newLead, ...prev]);

    handleAddTrackingEvent({
      campaignId: targetCampaign.id,
      campaignTitle: targetCampaign.title,
      niche: targetCampaign.niche,
      type: 'conversion',
      amount: targetCampaign.price,
      geo: { city: 'São Paulo', state: 'SP', country: 'Brasil' },
      device: 'mobile',
      ageBracket: '25-34',
      source: 'instagram',
      leadScore: 99,
      durationSeconds: 120,
      isSimulation: true,
      customerName: b.name,
      customerPhone: b.phone,
    });
  };

  // Simulate or record conversion specifically originating from Meta Ads (e.g. from the 3 user creatives)
  const handleSimulateMetaAdSale = (creativeName?: string) => {
    const targetCampaign = campaigns[0] || {
      id: 'camp-tarefinhas-autismo',
      title: '+ 100 Tarefinha Educação Infantil e Autismo',
      price: 9.99,
      niche: 'psicopedagogia',
    };

    const sampleMetaBuyers = [
      { name: 'Fernanda Martins (Instagram Ad)', phone: '(11) 98234-5512' },
      { name: 'Juliana Pedagoga (Reels 9:16)', phone: '(41) 99128-4421' },
      { name: 'Patricia Costa (Comentou no Anúncio)', phone: '(31) 97102-9934' },
      { name: 'Camila Rocha (Stories Meta)', phone: '(21) 98877-3310' },
    ];
    const b = sampleMetaBuyers[Math.floor(Math.random() * sampleMetaBuyers.length)];
    const adName = creativeName || 'Criativo 01 - Oferta 46 paginas R$9,90';

    const newLead: CustomerLead = {
      id: `lead-meta-${Date.now()}`,
      campaignId: targetCampaign.id,
      campaignTitle: targetCampaign.title,
      name: b.name,
      phone: b.phone,
      status: 'comprador_aprovado',
      amount: targetCampaign.price,
      source: 'meta_ads',
      createdAt: new Date().toISOString(),
      notes: `Venda gerada pelo Meta Ads • ${adName}`,
      adCreativeName: adName,
    };
    saveCustomerLeadToFirebase(newLead).catch(console.warn);
    setCustomerLeads((prev) => [newLead, ...prev]);

    handleAddTrackingEvent({
      campaignId: targetCampaign.id,
      campaignTitle: targetCampaign.title,
      niche: targetCampaign.niche,
      type: 'conversion',
      amount: targetCampaign.price,
      geo: { city: 'São Paulo', state: 'SP', country: 'Brasil' },
      device: 'mobile',
      ageBracket: '25-34',
      source: 'meta_ads',
      leadScore: 99,
      durationSeconds: 90,
      isSimulation: true,
      customerName: b.name,
      customerPhone: b.phone,
      adCreativeName: adName,
      utmContent: adName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
    });

    const notif: PushNotification = {
      id: `notif-meta-${Date.now()}`,
      title: '🎯 Venda Confirmada pelo Meta Ads!',
      message: `${b.name} comprou "${targetCampaign.title}" (R$ ${targetCampaign.price.toFixed(2)}) via "${adName}".`,
      time: 'Agora mesmo',
      type: 'sale',
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleDeleteCustomer = (id: string) => {
    deleteCustomerLeadFromFirebase(id).catch(console.warn);
    setCustomerLeads((prev) => prev.filter((c) => c.id !== id));
    fetch(`/api/customers/${id}`, { method: 'DELETE' }).catch(() => {});
  };

  // Global background bridge: persist Instagram profiles & YouTube URLs from Chrome Extension regardless of active tab
  useEffect(() => {
    const persistInstaAccounts = (accounts: any[], connectedHandle?: string, sourceUrl?: string) => {
      if (connectedHandle && connectedHandle !== '@conectado') {
        const cleanOrig = '@' + String(connectedHandle).replace(/^@+/, '').toLowerCase();
        try {
          localStorage.setItem('autoviral_insta_handle', cleanOrig);
        } catch {}
      }
      if (!Array.isArray(accounts) || accounts.length === 0) return;

      // 1. Save into InstagramRobotTab list (autoviral_insta_mapped_targets_v2)
      try {
        const existingRaw = localStorage.getItem('autoviral_insta_mapped_targets_v2');
        const existing: any[] = existingRaw ? JSON.parse(existingRaw) : [];
        const byHandle = new Map<string, any>();
        existing.forEach((item) => {
          if (item?.handle) byHandle.set(String(item.handle).toLowerCase(), item);
        });
        accounts.forEach((acc, i) => {
          const uname = String(acc.username || acc.handle || '').replace(/^@+/, '').trim().toLowerCase();
          if (!uname) return;
          const handle = '@' + uname;
          if (!byHandle.has(handle)) {
            byHandle.set(handle, {
              id: `ext-ig-${uname}-${Date.now()}-${i}`,
              handle,
              name: acc.name || uname,
              followers: acc.followers || 'Conta Real (Chrome)',
              bio: acc.sourceUrl ? `Mapeado no Instagram (${acc.sourceUrl})` : 'Mapeado pela extensão AutoViral',
              category: 'profile_follower',
              sourceQuery: sourceUrl || 'extensao_chrome',
              score: 95,
              city: 'Brasil',
              selected: true,
              status: 'pending'
            });
          }
        });
        const merged = Array.from(byHandle.values());
        localStorage.setItem('autoviral_insta_mapped_targets_v2', JSON.stringify(merged));
      } catch {}
    };

    const persistYtVideos = (videos: any[]) => {
      if (!Array.isArray(videos) || videos.length === 0) return;
      try {
        const existingRaw = localStorage.getItem('autoviral_yt_videos_v2');
        const existing: any[] = existingRaw ? JSON.parse(existingRaw) : [];
        const merged = [...existing];
        videos.forEach((v) => {
          if (v?.url && !merged.some((m) => m.url === v.url)) {
            merged.unshift({
              actionLike: true,
              actionComment: true,
              actionPinCampaign: true,
              status: 'ready',
              ...v
            });
          }
        });
        localStorage.setItem('autoviral_yt_videos_v2', JSON.stringify(merged));
      } catch {}
    };

    const onInstaAccounts = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      persistInstaAccounts(detail.accounts || [], detail.connectedHandle, detail.sourceUrl);
    };
    const onYtVideos = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      persistYtVideos(detail.videos || []);
    };

    window.addEventListener('autoviral_extension_instagram_accounts_received', onInstaAccounts);
    window.addEventListener('autoviral_extension_youtube_videos_received', onYtVideos);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('autoviral_bridge_channel');
      bc.onmessage = (msg) => {
        const data = msg.data;
        if (!data) return;
        if (data.action === 'AUTOVIRAL_IMPORT_INSTAGRAM_ACCOUNTS') {
          persistInstaAccounts(data.accounts || [], data.connectedHandle, data.sourceUrl);
        } else if (data.action === 'AUTOVIRAL_IMPORT_YOUTUBE_VIDEOS_FROM_EXTENSION') {
          persistYtVideos(data.videos || []);
        } else if (data.action === 'AUTOVIRAL_IMPORT_GROUPS_FROM_EXTENSION') {
          if (
            Array.isArray(data.groups) &&
            data.groups.length > 0 &&
            activeTabRef.current !== 'chrome_fb_groups' &&
            activeTabRef.current !== 'global_mediascalers'
          ) {
            try {
              const existingRaw = localStorage.getItem('autoviral_universal_inbox_pending_v1');
              const existing = existingRaw ? JSON.parse(existingRaw) : [];
              const merged = [...data.groups, ...(Array.isArray(existing) ? existing : [])];
              localStorage.setItem('autoviral_universal_inbox_pending_v1', JSON.stringify(merged));
            } catch {}
          }
          if (Array.isArray(data.instaAccounts)) {
            persistInstaAccounts(data.instaAccounts, data.connectedHandle, data.sourceUrl);
          }
          if (Array.isArray(data.ytVideos)) {
            persistYtVideos(data.ytVideos);
          }
        }
      };
    } catch {}

    return () => {
      window.removeEventListener('autoviral_extension_instagram_accounts_received', onInstaAccounts);
      window.removeEventListener('autoviral_extension_youtube_videos_received', onYtVideos);
      if (bc) {
        try { bc.close(); } catch {}
      }
    };
  }, []);

  // Bridge from Pain Finder to Creative Studio
  const handleSelectPainForCreative = (pain: PainPointData, nicheName: string) => {
    setSelectedPainForCreative(pain);
    setSelectedNicheForCreative(nicheName);
    setActiveTab('creatives');
  };

  // Add new campaign with multi-layer persistence (Firebase Cloud + LocalStorage + Server + Supabase)
  const handleAddCampaign = async (newCamp: Campaign) => {
    setCampaigns((prev) => [newCamp, ...prev]);

    // 1. Save to Firebase Firestore (multi-browser cloud sync)
    saveCampaignToFirebase(newCamp).catch((e) =>
      console.warn('Firebase saveCampaign error:', e)
    );

    // 2. Post to Server API
    try {
      await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCamp),
      });
    } catch (e) {
      console.warn('Backend server campaign save skipped:', e);
    }

    // 3. Upsert to Supabase if connected
    try {
      if (isSupabaseConnected()) {
        await saveCampaignToSupabase(newCamp);
      }
    } catch (e) {
      console.warn('Supabase campaign save error:', e);
    }

    const notif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: '🎯 Nova Campanha Salva na Nuvem Firebase',
      message: `A campanha "${newCamp.title}" foi sincronizada e está acessível em todos os seus dispositivos!`,
      time: 'Agora mesmo',
      type: 'tip',
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  // Update existing campaign (price, title, pain point, URLs)
  const handleUpdateCampaign = async (updated: Campaign) => {
    setCampaigns((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

    // 1. Sync to Firebase Firestore
    saveCampaignToFirebase(updated).catch((e) =>
      console.warn('Firebase updateCampaign error:', e)
    );

    // 2. Sync to Server
    try {
      await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
    } catch (e) {
      console.warn('Backend campaign update skipped:', e);
    }

    // 3. Sync to Supabase
    try {
      if (isSupabaseConnected()) {
        await saveCampaignToSupabase(updated);
      }
    } catch (e) {
      console.warn('Supabase campaign update error:', e);
    }

    const notif: PushNotification = {
      id: `notif-${Date.now()}`,
      title: '✏️ Campanha Atualizada na Nuvem!',
      message: `As alterações em "${updated.title}" (R$ ${updated.price.toFixed(2)}) foram salvas e sincronizadas em todos os navegadores.`,
      time: 'Agora mesmo',
      type: 'tip',
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  // Toggle campaign status
  const handleToggleCampaignStatus = async (id: string) => {
    const updated = campaigns.map((c) => {
      if (c.id === id) {
        return {
          ...c,
          status: c.status === 'active' ? ('paused' as const) : ('active' as const),
        };
      }
      return c;
    });
    setCampaigns(updated);

    const target = updated.find((c) => c.id === id);
    if (target) {
      saveCampaignToFirebase(target).catch(console.warn);
      try {
        await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(target),
        });
      } catch (e) {
        console.warn(e);
      }
      try {
        if (isSupabaseConnected()) {
          await saveCampaignToSupabase(target);
        }
      } catch (e) {
        console.warn(e);
      }
    }
  };

  // Delete campaign
  const handleDeleteCampaign = async (id: string) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
    setDeletedCampaignIds((prev) => {
      const updated = new Set(prev);
      updated.add(id);
      try {
        localStorage.setItem(
          'autoviral_deleted_campaign_ids',
          JSON.stringify(Array.from(updated))
        );
      } catch (e) {
        console.warn(e);
      }
      return updated;
    });

    // Permanently delete in Firebase
    deleteCampaignFromFirebase(id).catch((e) =>
      console.warn('Firebase deleteCampaign error:', e)
    );

    try {
      await fetch(`/api/campaigns/${id}`, { method: 'DELETE' });
    } catch (e) {
      console.warn(e);
    }
    try {
      if (isSupabaseConnected()) {
        await deleteCampaignFromSupabase(id);
      }
    } catch (e) {
      console.warn(e);
    }
  };

  // Reset all metrics to 100% Real Mode (R$ 0,00)
  const handleResetToRealMode = async () => {
    try {
      await fetch('/api/tracking/reset', { method: 'POST' });
      await fetch('/api/campaigns/reset-metrics', { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
    setTrackingEvents([]);
    const resetCampaigns = campaigns.map((c) => ({
      ...c,
      impressions: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0.0,
    }));
    setCampaigns(resetCampaigns);
    try {
      localStorage.setItem('autoviral_real_mode', 'true');
    } catch {}
    safeSetLocalStorageJson('autoviral_campaigns', resetCampaigns);

    // Reset campaigns in Firebase
    for (const camp of resetCampaigns) {
      saveCampaignToFirebase(camp).catch(console.warn);
    }

    if (isSupabaseConnected()) {
      for (const camp of resetCampaigns) {
        try {
          await saveCampaignToSupabase(camp);
        } catch (e) {
          console.warn(e);
        }
      }
    }

    // Clear all demo notifications to start completely fresh
    setNotifications([
      {
        id: `notif-${Date.now()}`,
        title: '🎯 Modo 100% Real Ativado!',
        message: 'Todas as notificações de teste foram limpas. Agora o sistema só apitará quando uma VENDA REAL chegar pelo Webhook da Kiwify / Hotmart ou WhatsApp!',
        time: 'Agora mesmo',
        type: 'tip',
        read: false,
        isReal: true,
      },
    ]);
  };


  const [backupRestoreStatus, setBackupRestoreStatus] = useState<string | null>(null);

  const hydrateFromSnapshotObject = React.useCallback(
    (snapshot: any, options?: { mergeOnly?: boolean }) => {
      const applied = applyFullWorkspaceSnapshotToLocalStorage(snapshot, options);

      if (applied.deletedCampaignIds.length > 0) {
        setDeletedCampaignIds((prev) => {
          const next = new Set([...Array.from(prev), ...applied.deletedCampaignIds]);
          try {
            localStorage.setItem('autoviral_deleted_campaign_ids', JSON.stringify(Array.from(next)));
          } catch {}
          return next;
        });
      }

      if (applied.campaigns.length > 0) {
        setCampaigns((prev) => {
          const byId = new Map(prev.map((c) => [c.id, c]));
          applied.campaigns.forEach((c: Campaign) => {
            if (c?.id) {
              if (!options?.mergeOnly || !byId.has(c.id)) {
                byId.set(c.id, c);
              }
            }
          });
          const merged = Array.from(byId.values());
          safeSetLocalStorageJson('autoviral_campaigns', merged);
          return merged;
        });
      }

      if (applied.trackingEvents.length > 0) {
        setTrackingEvents((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const fresh = applied.trackingEvents.filter((t: TrackingEvent) => t?.id && !seen.has(t.id));
          if (fresh.length === 0) return prev;
          const merged = [...fresh, ...prev].slice(0, 300);
          safeSetLocalStorageJson('autoviral_tracking_events', merged);
          return merged;
        });
      }

      if (applied.customerLeads.length > 0) {
        setCustomerLeads((prev) => {
          const seen = new Set(prev.map((l) => l.id));
          const fresh = applied.customerLeads.filter((l: CustomerLead) => l?.id && !seen.has(l.id));
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      }

      return applied;
    },
    []
  );

  // Boot-time Cross-Browser & Incognito Auto-Hydration (?sync_code=AV-XXXXXX or blank browser/incognito vault)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    const runBootHydration = async () => {
      const params = new URLSearchParams(window.location.search);
      const syncCode = (params.get('sync_code') || '').trim().toUpperCase();

      if (syncCode) {
        let snapshot: any = null;
        try {
          const res = await fetch(`/api/workspace/vault/${encodeURIComponent(syncCode)}`, { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            if (json?.ok && json.snapshot) snapshot = json.snapshot;
          }
        } catch {}

        if (!snapshot) {
          snapshot = await pullTransferVaultFromFirebase(syncCode).catch(() => null);
        }

        if (active && snapshot) {
          const applied = hydrateFromSnapshotObject(snapshot, { mergeOnly: false });
          if (applied.hasSupabaseCredentials && getPrimaryCloudProvider() === 'supabase') {
            setCloudProvider('supabase');
            cloudProviderRef.current = 'supabase';
          }
          try {
            params.delete('sync_code');
            const nextSearch = params.toString();
            const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
            window.history.replaceState({}, '', cleanUrl);
          } catch {}
          setVaultRestoredBanner(
            `✅ Tudo restaurado pelo código ${syncCode}! (${applied.campaigns.length} campanhas + ${applied.restoredKeys} blocos de grupos, públicos, kits e copys ativos neste navegador)`
          );
          return;
        }
      }

      // If this is a blank browser or Incognito Window opened directly on the URL,
      // automatically hydrate saved vault + Firebase extras without ever touching existing work
      if (isBrowserStorageBlank()) {
        try {
          const latestRes = await fetch('/api/workspace/vault/latest', { cache: 'no-store' });
          if (latestRes.ok) {
            const latestJson = await latestRes.json();
            if (active && latestJson?.hasData && latestJson.snapshot) {
              const applied = hydrateFromSnapshotObject(latestJson.snapshot, { mergeOnly: true });
              if (applied.hasSupabaseCredentials && getPrimaryCloudProvider() === 'supabase') {
                setCloudProvider('supabase');
                cloudProviderRef.current = 'supabase';
              }
              setVaultRestoredBanner(
                `🔄 Navegador novo / Aba Anônima detectada — ${applied.restoredKeys} conjuntos de dados e ${applied.campaigns.length} campanhas restaurados automaticamente!`
              );
              return;
            }
          }
        } catch {}

        if (getPrimaryCloudProvider() !== 'supabase') {
          const extras = await pullExtrasWorkspaceFromFirebase().catch(() => null);
          if (active && extras) {
            const count = applyNonSecretExtraKeysToLocalStorage(extras, { mergeOnly: true });
            if (count > 0) {
              window.dispatchEvent(new CustomEvent('autoviral_full_state_restored'));
            }
          }
        }
      }
    };

    runBootHydration();
    return () => {
      active = false;
    };
  }, [hydrateFromSnapshotObject]);

  // Export 100% full cloud + local workspace backup (all autoviral_* keys)
  const handleExportBackup = (includeCredentials = true) => {
    const backupData = collectFullWorkspaceBackup(campaigns, trackingEvents, customerLeads, {
      includeCredentials,
      totalRevenue,
    });
    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autoviral_backup_completo_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Restore full backup from JSON file (merges non-destructively & syncs to Cloud + Server Vault)
  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const applied = hydrateFromSnapshotObject(parsed, { mergeOnly: false });

      if (applied.campaigns.length > 0) {
        applied.campaigns.forEach((c: Campaign) => saveCampaignToFirebase(c).catch(console.warn));
      }

      if (parsed.workspace && typeof parsed.workspace === 'object') {
        const w = parsed.workspace;
        saveWorkspaceSyncToFirebase({
          savedCopiesMap: w.savedCopiesMap || undefined,
          customCopyPresets: w.customCopyPresets || undefined,
          audiences: w.audiences || undefined,
          youtubeVideos: w.youtubeVideos || undefined,
          pinterestPins: w.pinterestPins || undefined,
          instaCampaigns: w.instaCampaigns || undefined,
          storyQueue: w.storyQueue || undefined,
          mappedInstaTargets: w.mappedInstaTargets || undefined,
          mappedGroups: w.mappedGroups || undefined,
          whatsappX1Flows: w.whatsappX1Flows || undefined,
        }).catch(console.warn);

        saveGlobalWorkspaceSyncToFirebase({
          globalAudiences: w.globalAudiences || undefined,
          globalTrashAudiences: w.globalTrashAudiences || undefined,
          globalGroups: w.globalGroups || undefined,
          globalOffers: w.globalOffers || undefined,
        }).catch(console.warn);
      }

      saveExtrasWorkspaceToFirebase(collectNonSecretExtraKeys()).catch(console.warn);
      if (isSupabaseConnected()) {
        pushLocalSnapshotToSupabase(campaigns, customerLeads).catch(console.warn);
      }
      fetch('/api/workspace/vault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: parsed }),
      }).catch(() => {});

      setBackupRestoreStatus(
        `✅ Backup 100% restaurado! (${applied.campaigns.length} campanhas + ${applied.restoredKeys} blocos de grupos, públicos, kits e copys preservados)`
      );
    } catch {
      setBackupRestoreStatus('⚠️ Arquivo inválido. Selecione um backup .json válido do AutoViral AI.');
    }
    e.target.value = '';
  };

  // Save EVERYTHING to Cloud + Server Vault and generate 1-click Magic Link for Incognito / Any Browser
  const handleSaveCloudAndGenerateLink = async (includeCredentials: boolean) => {
    const fullSnapshot = collectFullWorkspaceBackup(campaigns, trackingEvents, customerLeads, {
      includeCredentials,
      totalRevenue,
    });
    const nonSecretSnapshot = collectFullWorkspaceBackup(campaigns, trackingEvents, customerLeads, {
      includeCredentials: false,
      totalRevenue,
    });

    const randomChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'AV-';
    for (let i = 0; i < 6; i++) {
      code += randomChars[Math.floor(Math.random() * randomChars.length)];
    }

    let savedServer = false;
    let savedFirebaseVault = false;
    let savedSupabase = false;

    try {
      const vaultRes = await fetch('/api/workspace/vault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, snapshot: fullSnapshot }),
      });
      if (vaultRes.ok) {
        const json = await vaultRes.json();
        if (json?.ok && json.code) {
          code = json.code;
          savedServer = true;
        }
      }
    } catch {}

    // Always also sync extras + transfer code to Firebase (safe non-secret copy) and Supabase
    await Promise.all([
      saveTransferVaultToFirebase(code, nonSecretSnapshot)
        .then((r) => {
          if (r.ok) savedFirebaseVault = true;
        })
        .catch(() => {}),
      saveExtrasWorkspaceToFirebase(collectNonSecretExtraKeys()).catch(() => {}),
      isSupabaseConnected()
        ? pushLocalSnapshotToSupabase(campaigns, customerLeads)
            .then((r) => {
              if (r.ok) savedSupabase = true;
            })
            .catch(() => {})
        : Promise.resolve(),
    ]);

    if (!savedServer && !savedFirebaseVault && !savedSupabase) {
      return {
        ok: false,
        message: '⚠️ Não foi possível enviar para a nuvem agora. Use o botão "Baixar Backup Completo (.JSON)" abaixo — ele garante 100% offline.',
      };
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const magicUrl = `${origin}/?sync_code=${encodeURIComponent(code)}`;
    const targets: string[] = [];
    if (savedServer) targets.push('Cofre do Servidor (inclui Aba Anônima)');
    if (savedFirebaseVault) targets.push('Nuvem Firebase');
    if (savedSupabase) targets.push('Supabase');

    return {
      ok: true,
      code,
      magicUrl,
      message: `✅ Tudo salvo em: ${targets.join(' + ')}! Copie o link ou o código ${code} e abra em qualquer navegador ou Aba Anônima.`,
    };
  };

  const handleRestoreByCode = async (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) {
      return { ok: false, message: 'Digite um código válido (ex: AV-849201).' };
    }
    let snapshot: any = null;
    try {
      const res = await fetch(`/api/workspace/vault/${encodeURIComponent(cleanCode)}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.snapshot) snapshot = json.snapshot;
      }
    } catch {}

    if (!snapshot) {
      snapshot = await pullTransferVaultFromFirebase(cleanCode).catch(() => null);
    }

    if (!snapshot) {
      return {
        ok: false,
        message: `⚠️ Código "${cleanCode}" não encontrado. Confira se digitou exatamente igual ou restaure pelo arquivo .JSON.`,
      };
    }

    const applied = hydrateFromSnapshotObject(snapshot, { mergeOnly: false });
    if (applied.hasSupabaseCredentials && getPrimaryCloudProvider() === 'supabase') {
      setCloudProvider('supabase');
      cloudProviderRef.current = 'supabase';
    }
    setVaultRestoredBanner(
      `✅ Código ${cleanCode} restaurado com sucesso neste navegador! (${applied.campaigns.length} campanhas + ${applied.restoredKeys} blocos restaurados)`
    );
    return {
      ok: true,
      message: `✅ Tudo restaurado pelo código ${cleanCode}! (${applied.campaigns.length} campanhas + ${applied.restoredKeys} blocos de grupos, públicos, kits e copys).`,
    };
  };

  // Manual 2-way Cloud Sync (Desktop <-> Mobile <-> Incognito)
  const handleForceCloudSync = async () => {
    setIsSyncingCloud(true);
    setFirebaseQuotaExceeded(false);

    // Always also update Server Vault silently so an incognito window on same PC is 100% up-to-date
    try {
      const fullSnap = collectFullWorkspaceBackup(campaigns, trackingEvents, customerLeads, {
        includeCredentials: true,
        totalRevenue,
      });
      fetch('/api/workspace/vault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: fullSnap }),
      }).catch(() => {});
    } catch {}

    if (getPrimaryCloudProvider() === 'supabase' && isSupabaseConnected()) {
      try {
        const pushRes = await pushLocalSnapshotToSupabase(campaigns, customerLeads);
        await syncWithSupabaseNow();
        if (!pushRes.ok && pushRes.missingStoreTable) {
          setIsSupabaseModalOpen(true);
        }
        setFirebaseSyncStatus('synced');
      } catch (err) {
        console.warn('Manual Supabase sync error:', err);
        setFirebaseSyncStatus('error');
      } finally {
        setIsSyncingCloud(false);
      }
      return;
    }

    resetFirebaseQuotaPause();
    try {
      const safeParse = (k: string) => {
        try {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw) : undefined;
        } catch {
          return undefined;
        }
      };

      // Also mirror snapshot to Supabase if connected
      if (isSupabaseConnected()) {
        pushLocalSnapshotToSupabase(campaigns, customerLeads).catch(console.warn);
      }

      // 1. Push local workspace state to Firebase (deduplicated)
      const [wsRes, globalWsRes] = await Promise.all([
        saveWorkspaceSyncToFirebase({
          savedCopiesMap: safeParse('autoviral_saved_copies_v1'),
          customCopyPresets: safeParse('autoviral_custom_copy_presets_v1'),
          audiences: safeParse('autoviral_fb_audiences_v4') || safeParse('autoviral_fb_audiences_v3'),
          youtubeVideos: safeParse('autoviral_yt_videos_v2'),
          pinterestPins: safeParse('autoviral_pinterest_pins_v1'),
          instaCampaigns: safeParse('autoviral_insta_campaigns_v1'),
          storyQueue: safeParse('autoviral_insta_story_queue') || safeParse('autoviral_insta_story_queue_v2'),
          mappedInstaTargets: safeParse('autoviral_insta_mapped_targets_v2'),
          mappedGroups: safeParse('autoviral_fb_mapped_groups_v5_real') || safeParse('autoviral_fb_mapped_groups_v3'),
          whatsappX1Flows: safeParse('autoviral_whatsapp_x1_flows_v1'),
        }),
        saveGlobalWorkspaceSyncToFirebase({
          globalAudiences: safeParse('autoviral_global_audiences_v1'),
          globalTrashAudiences: safeParse('autoviral_global_audiences_trash_v1'),
          globalGroups: safeParse('autoviral_global_fb_groups_v1'),
          globalOffers: safeParse('autoviral_global_offers_v1'),
        }),
        saveExtrasWorkspaceToFirebase(collectNonSecretExtraKeys()),
      ]);
      if (wsRes.quotaExceeded || globalWsRes.quotaExceeded) {
        setFirebaseQuotaExceeded(true);
      }

      // 2. Pull fresh snapshot directly from Firestore server
      const [snap, globalSnap, extrasSnap] = await Promise.all([
        pullFullCloudSnapshotFromFirebase(),
        pullGlobalWorkspaceSyncFromFirebase(),
        pullExtrasWorkspaceFromFirebase(),
      ]);
      const cloudDelSet = new Set(snap.deletedIds);
      setDeletedCampaignIds(cloudDelSet);
      try {
        localStorage.setItem('autoviral_deleted_campaign_ids', JSON.stringify(snap.deletedIds));
      } catch {}

      const validCloud = snap.campaigns.filter((c) => !cloudDelSet.has(c.id));
      setCloudCampaignsCount(validCloud.length);
      setFirebaseSyncStatus('synced');

      if (validCloud.length > 0) {
        setCampaigns((prev) => {
          const cloudIds = new Set(validCloud.map((c) => c.id));
          const localExtra = prev.filter((p) => !cloudIds.has(p.id) && !cloudDelSet.has(p.id));
          const merged = [...validCloud, ...localExtra];
          safeSetLocalStorageJson('autoviral_campaigns', merged);
          return merged;
        });
      }

      if (extrasSnap) {
        applyNonSecretExtraKeysToLocalStorage(extrasSnap, { mergeOnly: true });
      }
      if (snap.workspace) {
        mergeWorkspaceIntoLocalStorage(snap.workspace);
      }
      if (globalSnap) {
        mergeGlobalWorkspaceIntoLocalStorage(globalSnap);
      }
      window.dispatchEvent(new CustomEvent('autoviral_full_state_restored'));
    } catch (err) {
      console.warn('Manual cloud sync error:', err);
      setFirebaseSyncStatus('error');
    } finally {
      setIsSyncingCloud(false);
    }
  };

  // Restore single or all archived cloud campaigns
  const handleRestoreArchivedCampaign = async (camp: Campaign) => {
    setDeletedCampaignIds((prev) => {
      const next = new Set(prev);
      next.delete(camp.id);
      try {
        localStorage.setItem('autoviral_deleted_campaign_ids', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
    setCampaigns((prev) => {
      if (prev.some((p) => p.id === camp.id)) return prev;
      return [camp, ...prev];
    });
    setRecoverableCampaigns((prev) => prev.filter((r) => r.id !== camp.id));
    await restoreArchivedCampaignToFirebase(camp).catch(console.warn);
  };

  const handleRestoreAllArchivedCampaigns = async () => {
    const toRestore = [...recoverableCampaigns];
    for (const camp of toRestore) {
      await handleRestoreArchivedCampaign(camp);
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  if (isShortManyChatMode && campaigns.length > 0) {
    const rawPath = typeof window !== 'undefined' ? window.location.pathname : '/z/';
    const shortSlugParam = decodeURIComponent(rawPath.replace(/^\/z\//, '').split('/')[0] || '')
      .trim()
      .toLowerCase();

    let matchedCamp =
      campaigns.find((c) => getShortFunnelSlug(c).toLowerCase() === shortSlugParam) ||
      campaigns.find((c) => getCampaignSlug(c).toLowerCase() === shortSlugParam) ||
      campaigns.find((c) => c.id.toLowerCase() === shortSlugParam || c.id.toLowerCase().replace('camp-', '') === shortSlugParam) ||
      campaigns.find((c) => c.title.toLowerCase().includes(shortSlugParam.replace(/-/g, ' '))) ||
      campaigns[0];

    return (
      <ManyChatPreChatPage
        campaign={matchedCamp}
        onTrackAction={(type, amount) => {
          handleAddTrackingEvent({
            campaignId: matchedCamp.id,
            campaignTitle: matchedCamp.title,
            niche: matchedCamp.niche,
            type,
            source: 'facebook_groups',
            adCreativeName: `Link Curto /z/${shortSlugParam || getShortFunnelSlug(matchedCamp)}`,
            geo: { city: 'Brasil', state: 'BR', country: 'Brasil' },
            isSimulation: false,
            ...(typeof amount === 'number'
              ? { amount }
              : type === 'conversion'
              ? { amount: matchedCamp.price }
              : {}),
          });
        }}
        onCaptureLead={async (leadData) => {
          const newLead: CustomerLead = {
            id: `lead-${Date.now()}`,
            campaignId: matchedCamp.id,
            campaignTitle: matchedCamp.title,
            name: leadData.name || 'Visitante ManyChat',
            phone: (leadData.phone || '5541998778348').replace(/\D/g, ''),
            status: leadData.status || 'duvida_whatsapp',
            source: 'landing_page_whatsapp',
            createdAt: new Date().toISOString(),
            isReal: true,
            notes: leadData.notes || `Link Curto /z/${shortSlugParam}`,
          };
          setCustomerLeads((prev) => [newLead, ...prev]);
          saveCustomerLeadToFirebase(newLead).catch(console.warn);
          try {
            await fetch('/api/customers', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(newLead),
            });
          } catch {}
        }}
        onGoToDashboard={() => {
          try {
            window.history.replaceState({}, '', '/');
          } catch {}
          setIsShortManyChatMode(false);
        }}
      />
    );
  }

  if (isPublicLeadMode) {
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    const campParam = (params.get('camp') || params.get('id') || '').trim().toLowerCase();
    const pParam = (params.get('p') || params.get('prod') || '').trim().toLowerCase();

    // 1. Exact campaign ID match (highest priority)
    let featuredCampaign: Campaign | undefined;
    if (campParam) {
      featuredCampaign = campaigns.find(
        (c) =>
          c.id.toLowerCase() === campParam ||
          c.id.toLowerCase() === `camp-${campParam}` ||
          c.id.toLowerCase().replace('camp-', '') === campParam
      );
    }

    // 2. Exact slug match
    if (!featuredCampaign && pParam) {
      featuredCampaign = campaigns.find(
        (c) => getCampaignSlug(c).toLowerCase() === pParam || c.id.toLowerCase() === pParam || c.id.toLowerCase().replace('camp-', '') === pParam
      );
    }

    // 3. Title keyword match
    if (!featuredCampaign && pParam) {
      featuredCampaign = campaigns.find((c) => {
        const normTitle = c.title.toLowerCase();
        const cSlug = getCampaignSlug(c).toLowerCase();
        return normTitle.includes(pParam) || pParam.includes(cSlug) || cSlug.includes(pParam);
      });
    }

    // 4. Fallback to actively selected landing campaign in localStorage
    if (!featuredCampaign) {
      try {
        const savedActiveId = localStorage.getItem('autoviral_selected_landing_id');
        if (savedActiveId) {
          featuredCampaign = campaigns.find((c) => c.id === savedActiveId);
        }
      } catch {}
    }

    // 5. Fallback to first campaign if none matched
    featuredCampaign = featuredCampaign || campaigns[0];

    const srcParam = (params.get('src') || params.get('utm_source') || 'instagram').toLowerCase();
    const mappedSource: TrackingEvent['source'] =
      srcParam.includes('fb') || srcParam.includes('facebook')
        ? 'facebook_groups'
        : srcParam.includes('insta') || srcParam.includes('story')
        ? 'instagram'
        : srcParam.includes('whats')
        ? 'whatsapp'
        : srcParam.includes('pin')
        ? 'pinterest'
        : srcParam.includes('tik')
        ? 'tiktok'
        : 'instagram';
    const cityParam = params.get('city') || 'Curitiba';
    const stateParam = params.get('state') || 'PR';

    return (
      <PublicLeadLanding
        campaign={featuredCampaign}
        onTrackAction={(type, amount) => {
          handleAddTrackingEvent({
            campaignId: featuredCampaign.id,
            campaignTitle: featuredCampaign.title,
            niche: featuredCampaign.niche,
            type,
            source: mappedSource,
            geo: { city: cityParam, state: stateParam, country: 'Brasil' },
            isSimulation: false,
            amount: amount || (type === 'conversion' ? featuredCampaign.price : undefined),
          });
        }}
        onGoToDashboard={() => setIsPublicLeadMode(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-slate-950">
      {/* Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        totalRevenue={totalRevenue}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenNotifications={() => setIsNotificationsModalOpen(true)}
        onOpen2FA={() => setIs2FAModalOpen(true)}
        is2FAEnabled={is2FAEnabled}
        onPreviewBridge={() => {
          try {
            const activeLandingId = localStorage.getItem('autoviral_selected_landing_id');
            const targetCamp = (activeLandingId && campaigns.find((c) => c.id === activeLandingId)) || campaigns[0];
            setBridgeModalCampaign(targetCamp);
          } catch {
            setBridgeModalCampaign(campaigns[0]);
          }
        }}
        onOpenSupabase={() => setIsSupabaseModalOpen(true)}
        onOpenVercel={() => setIsVercelModalOpen(true)}
        onResetAllMetrics={handleResetToRealMode}
        onOpenPWAInstall={() => setIsPWAInstallModalOpen(true)}
        onOpenBackupTransfer={() => setIsBackupModalOpen(true)}
        firebaseSyncStatus={firebaseSyncStatus}
        cloudProvider={cloudProvider}
        cloudCampaignsCount={cloudCampaignsCount || campaigns.length}
        isSyncingCloud={isSyncingCloud}
        onForceCloudSync={handleForceCloudSync}
      />


      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {vaultRestoredBanner && (
          <div className="mb-5 rounded-2xl border border-indigo-500/60 bg-indigo-950/60 px-4 py-3 text-xs text-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-semibold">{vaultRestoredBanner}</p>
            <button
              type="button"
              onClick={() => setVaultRestoredBanner(null)}
              className="px-3 py-1 rounded-lg bg-indigo-800/80 hover:bg-indigo-700 text-white font-semibold whitespace-nowrap self-start sm:self-center cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
        {autoSwitchedBanner && cloudProvider === 'supabase' && (
          <div className="mb-5 rounded-2xl border border-emerald-600/60 bg-emerald-950/60 px-4 py-3 text-xs text-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-bold text-emerald-300">
                ⚡ Cota do Firebase atingida — Supabase ativado AUTOMATICAMENTE!
              </p>
              <p className="text-emerald-100/85">
                Seus dados continuam salvando na nuvem do projeto Supabase sem limite diário do Spark.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoSwitchedBanner(false)}
              className="px-3 py-1.5 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap self-start sm:self-center cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
        {firebaseQuotaExceeded && cloudProvider !== 'supabase' && (
          <div className="mb-5 rounded-2xl border border-amber-700/60 bg-amber-950/60 px-4 py-3 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-bold text-amber-300">
                Limite diário gratuito de gravações do Firestore atingido (Cota Spark)
              </p>
              <p className="text-amber-100/90">
                Suas campanhas e alterações continuam sendo salvas localmente sem perda de dados. Conecte seu Supabase em 1 clique para trocar de banco agora e ativar a troca automática sempre que a cota atingir o limite.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setIsSupabaseModalOpen(true)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap cursor-pointer"
              >
                Trocar para Supabase agora →
              </button>
              <button
                type="button"
                onClick={() => setFirebaseQuotaExceeded(false)}
                className="px-3 py-1.5 rounded-lg bg-amber-900/80 hover:bg-amber-800 text-amber-100 font-semibold whitespace-nowrap cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
        {activeTab === 'dashboard' && (
          <DashboardOverview
            campaigns={campaigns}
            trackingEvents={trackingEvents}
            customers={customerLeads}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onSimulateConversion={handleSimulateQuickConversion}
            onResetAllMetrics={handleResetToRealMode}
            onOpenCustomerModal={() => setIsCustomerModalOpen(true)}
          />
        )}

        {activeTab === 'chrome_fb_groups' && (
          <ChromeFbGroupsTab
            campaigns={campaigns}
            initialCampaignId={selectedCampaignForDispatches || undefined}
            onAddCampaign={handleAddCampaign}
            onUpdateCampaign={handleUpdateCampaign}
            onDeleteCampaign={handleDeleteCampaign}
            onAddTrackingEvent={handleAddTrackingEvent}
            onSimulateSale={(customerName, city, amount) => {
              const notif: PushNotification = {
                id: `notif-${Date.now()}`,
                title: '🎉 Venda em Grupo do Facebook!',
                message: `Comprador: ${customerName} (${city}) • R$ ${amount.toFixed(2).replace('.', ',')}. Link da Kiwify acessado via post!`,
                time: 'Agora mesmo',
                type: 'sale',
                read: false,
              };
              setNotifications((prev) => [notif, ...prev]);
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'global_mediascalers' && (
          <GlobalMediaScalersTab campaigns={campaigns} onUpdateCampaign={handleUpdateCampaign} />
        )}

        {activeTab === 'traffic_hub' && <OrganicTrafficHubTab campaigns={campaigns} />}

        {activeTab === 'robo_cidades' && (
          <RoboDivulgadorCidades
            campaigns={campaigns}
            onAddTrackingEvent={handleAddTrackingEvent}
            onSimulateSale={(customerName, city, amount) => {
              const notif: PushNotification = {
                id: `notif-${Date.now()}`,
                title: '🎉 1ª Venda Aprovada no Pix!',
                message: `Comprador: ${customerName} (${city}) • R$ ${amount.toFixed(2).replace('.', ',')}. Material enviado!`,
                time: 'Agora mesmo',
                type: 'sale',
                read: false,
              };
              setNotifications((prev) => [notif, ...prev]);
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'whatsapp_x1' && (
          <WhatsAppFunnelX1Tab
            campaigns={campaigns}
            customers={customerLeads}
            trackingEvents={trackingEvents}
            onAddTrackingEvent={handleAddTrackingEvent}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'brevo_disparador' && (
          <BrevoEmailWhatsAppTab
            campaigns={campaigns}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'meta_ads' && (
          <MetaAdsBoosterTab
            campaigns={campaigns}
            onAddTrackingEvent={handleAddTrackingEvent}
            onSimulateMetaSale={handleSimulateMetaAdSale}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'landing_builder' && (
          <LandingPageBuilderTab
            campaigns={campaigns}
            onUpdateCampaign={handleUpdateCampaign}
            onAddCampaign={handleAddCampaign}
            onPreviewBridge={(c) => setBridgeModalCampaign(c)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'lead_finder' && (
          <LeadFinderTab
            campaigns={campaigns}
            onAddTrackingEvent={handleAddTrackingEvent}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'pain_finder' && (
          <PainFinderTab onSelectPainForCreative={handleSelectPainForCreative} />
        )}

        {activeTab === 'creatives' && (
          <CreativeStudioTab
            initialPain={selectedPainForCreative}
            initialNiche={selectedNicheForCreative}
            campaigns={campaigns}
            onAddCampaign={handleAddCampaign}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'sales_bot' && (
          <SalesBotTab
            campaigns={campaigns}
            onSimulateConversion={handleSimulateQuickConversion}
          />
        )}

        {activeTab === 'tracking' && (
          <RealtimeTrackingTab
            trackingEvents={trackingEvents}
            campaigns={campaigns}
            customers={customerLeads}
            onAddTrackingEvent={handleAddTrackingEvent}
            onOpenCustomerModal={() => setIsCustomerModalOpen(true)}
            onSimulateSale={handleSimulateQuickConversion}
            onSelectPainForCreative={(pain, niche) => {
              handleSelectPainForCreative(pain, niche || 'renda_extra');
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'campaigns' && (
          <CampaignManagerTab
            campaigns={campaigns}
            onAddCampaign={handleAddCampaign}
            onUpdateCampaign={handleUpdateCampaign}
            onToggleStatus={handleToggleCampaignStatus}
            onPreviewBridge={(c) => setBridgeModalCampaign(c)}
            onDeleteCampaign={handleDeleteCampaign}
            onResetAllMetrics={handleResetToRealMode}
            recoverableCampaigns={recoverableCampaigns}
            onRestoreArchivedCampaign={handleRestoreArchivedCampaign}
            onRestoreAllArchivedCampaigns={handleRestoreAllArchivedCampaigns}
            onForceCloudSync={handleForceCloudSync}
            isSyncingCloud={isSyncingCloud}
            onNavigateToDispatches={(camp) => {
              try {
                localStorage.setItem('autoviral_selected_product_id', camp.id);
              } catch {}
              setSelectedCampaignForDispatches(camp.id);
              setActiveTab('chrome_fb_groups');
            }}
          />
        )}

        {activeTab === 'reports' && (
          <AIReportsTab campaigns={campaigns} trackingEvents={trackingEvents} />
        )}

        {activeTab === 'security' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
            <h2 className="text-xl font-bold text-white">Painel de Segurança & Infraestrutura</h2>
            <p className="text-xs text-slate-400">
              Arquitetura serverless gratuita e escalável, sem custos de servidor para você começar com lucro total para sua família.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-white">Status da Autenticação de 2 Fatores</h3>
                <p className="text-xs text-slate-300">
                  {is2FAEnabled ? '✅ 2FA Ativado com sucesso.' : '⚠️ 2FA Desativado.'}
                </p>
                <button
                  onClick={() => setIs2FAModalOpen(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold text-white"
                >
                  Configurar 2FA
                </button>
              </div>

              <div className="p-5 bg-slate-800/50 border border-slate-700 rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-white">Backup e Redundância na Nuvem</h3>
                <p className="text-xs text-slate-300">
                  Exporte ou restaure em 1 clique todas as suas campanhas, grupos mapeados, públicos, copys, stories e dados do Instagram/YouTube.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsBackupModalOpen(true)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    Gerar Link p/ Aba Anônima / Outro Navegador
                  </button>
                  <button
                    onClick={() => handleExportBackup(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    Baixar Backup Completo (JSON)
                  </button>
                  <label className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center">
                    <span>Restaurar Backup (.JSON)</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                </div>
                {backupRestoreStatus && (
                  <p className="text-xs font-semibold text-emerald-300">{backupRestoreStatus}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900/80 border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>AutoViral AI © 2026 • Plataforma de Renda Familiar & Tráfego Orgânico Autônomo</span>
          <span className="text-emerald-400 font-medium">
            Seguro • Sem Custos de Anúncios • Anti-Bloqueio
          </span>
        </div>
      </footer>

      {/* Modals */}
      {bridgeModalCampaign && (
        <BridgePageModal
          campaign={bridgeModalCampaign}
          onClose={() => setBridgeModalCampaign(null)}
          onTrackAction={(type, amount) => {
            handleAddTrackingEvent({
              campaignId: bridgeModalCampaign.id,
              campaignTitle: bridgeModalCampaign.title,
              niche: bridgeModalCampaign.niche,
              type,
              amount: amount || (type === 'conversion' ? bridgeModalCampaign.price : 0),
              source: 'tiktok',
              geo: { city: 'São Paulo', state: 'SP', country: 'Brasil' },
              device: 'mobile',
              ageBracket: '25-34',
              leadScore: type === 'conversion' ? 99 : 85,
            });
          }}
        />
      )}

      <Security2FAModal
        isOpen={is2FAModalOpen}
        onClose={() => setIs2FAModalOpen(false)}
        is2FAEnabled={is2FAEnabled}
        onToggle2FA={(en) => setIs2FAEnabled(en)}
        onExportBackup={handleExportBackup}
      />

      <NotificationsModal
        isOpen={isNotificationsModalOpen}
        onClose={() => setIsNotificationsModalOpen(false)}
        notifications={notifications}
        onMarkAllAsRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearDemoNotifications={() => {
          setNotifications((prev) => prev.filter((n) => n.isReal === true));
        }}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      <SupabaseModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
        campaigns={campaigns}
        trackingEvents={trackingEvents}
        onSyncFromSupabase={syncWithSupabaseNow}
      />

      <VercelModal
        isOpen={isVercelModalOpen}
        onClose={() => setIsVercelModalOpen(false)}
      />

      <CustomerLeadsModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        customers={customerLeads}
        onSimulateSale={handleSimulateQuickConversion}
        onDeleteCustomer={handleDeleteCustomer}
      />

      <PWAInstallModal
        isOpen={isPWAInstallModalOpen}
        onClose={() => setIsPWAInstallModalOpen(false)}
        firebaseSyncStatus={firebaseSyncStatus}
        cloudCampaignsCount={cloudCampaignsCount || campaigns.length}
        isSyncingCloud={isSyncingCloud}
        onForceCloudSync={handleForceCloudSync}
      />

      <BackupTransferModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        campaigns={campaigns}
        trackingEvents={trackingEvents}
        customerLeads={customerLeads}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onSaveCloudAndGenerateLink={handleSaveCloudAndGenerateLink}
        onRestoreByCode={handleRestoreByCode}
        backupRestoreStatus={backupRestoreStatus}
      />

      <OfflineIndicator />
    </div>
  );
}

