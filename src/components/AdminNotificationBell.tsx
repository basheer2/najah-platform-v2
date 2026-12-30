import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCheck,
  CreditCard,
  FileText,
  GraduationCap,
  MessageSquare,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type { NotificationCategory, PlatformNotificationItem } from '../types';
import { playNotificationChime } from '../utils/soundEffects';
import {
  buildNotificationScopeKey,
  getScopedNotificationsFromSharedStore,
  getSeenDeviceNotificationIds,
  markSeenDeviceNotificationIds,
  NOTIFICATIONS_UPDATED_EVENT,
  scheduleAndroidLocalNotification,
  SHARED_NOTIFICATIONS_STORAGE_KEY,
  showNotificationPopup,
  upsertSharedNotifications,
  type StoredLocalNotification,
} from '../utils/pushNotifications';

export interface ServerNotificationView extends PlatformNotificationItem {
  read: boolean;
}

interface AdminNotificationBellProps {
  token: string;
  role?: 'owner' | 'principal' | 'control' | 'teacher' | 'supervisor';
  schoolName?: string;
  userId?: string;
  onNavigateTab?: (tabId: string) => void;
  pollIntervalMs?: number;
}

type FilterTab = 'all' | 'unread' | 'priority';

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'registration':
    case 'admission':
      return <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'finance':
    case 'subscription':
      return <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'apk_build':
      return <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'ai_lead':
      return <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'grades':
      return <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'attendance':
      return <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'library':
      return <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'article_comment':
      return <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'transfer':
    default:
      return <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

function formatRelativeTime(iso: string, isEn: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return isEn ? 'Just now' : 'الآن';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return isEn ? `${min}m ago` : `منذ ${min} د`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `منذ ${hrs} س`;
  const days = Math.floor(hrs / 24);
  return isEn ? `${days}d ago` : `منذ ${days} ي`;
}

export const AdminNotificationBell: React.FC<AdminNotificationBellProps> = ({
  token,
  role,
  schoolName,
  userId,
  onNavigateTab,
  pollIntervalMs = 10000,
}) => {
  const { isEn, dir, t } = useLocale();
  const [open, setOpen] = useState(false);
  const scopeKey = useMemo(
    () => buildNotificationScopeKey({ role: role || 'admin', schoolName, userId }),
    [role, schoolName, userId]
  );
  const [items, setItems] = useState<ServerNotificationView[]>(() =>
    getScopedNotificationsFromSharedStore({ role, schoolName, userId }) as unknown as ServerNotificationView[]
  );
  const [filter, setFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const prevUnreadRef = useRef<number>(0);
  const hydratedRef = useRef<boolean>(false);

  const syncFromSharedStore = useCallback(() => {
    const localItems = getScopedNotificationsFromSharedStore({
      role,
      schoolName,
      userId,
    }) as unknown as ServerNotificationView[];
    if (localItems.length === 0) return;
    setItems((prev) => {
      const merged = [...localItems, ...prev]
        .filter((item, idx, arr) => item?.id && arr.findIndex((x) => x.id === item.id) === idx)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 80);
      const nextUnread = merged.filter((n) => !n.read).length;
      if (hydratedRef.current && nextUnread > prevUnreadRef.current) {
        playNotificationChime(merged.some((n) => !n.read && n.priority === 'urgent'));
      }
      prevUnreadRef.current = nextUnread;
      return merged;
    });
  }, [role, schoolName, userId]);

  useEffect(() => {
    const onLocalUpdate = () => syncFromSharedStore();
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === SHARED_NOTIFICATIONS_STORAGE_KEY || ev.key === scopeKey) {
        syncFromSharedStore();
      }
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onLocalUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onLocalUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, [syncFromSharedStore, scopeKey]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{
        notifications: ServerNotificationView[];
        unreadCount: number;
      }>('/api/notifications', {}, token, { silent: true });
      const list = Array.isArray(res?.notifications) ? res.notifications : [];
      upsertSharedNotifications(list as unknown as StoredLocalNotification[]);

      const seenIds = getSeenDeviceNotificationIds(scopeKey);
      const unreadItems = list.filter((n) => !n.read);
      const brandNew = unreadItems.filter((n) => !seenIds.has(n.id));
      if (brandNew.length > 0) {
        if (hydratedRef.current) {
          const newest = brandNew[0];
          const title = isEn ? newest.titleEn : newest.titleAr;
          const body = isEn ? newest.bodyEn : newest.bodyAr;
          playNotificationChime(brandNew.some((n) => n.priority === 'urgent'));
          showNotificationPopup({
            id: newest.id,
            title,
            body,
            priority: newest.priority,
            targetTab: newest.targetTab,
            onOpen: newest.targetTab && onNavigateTab ? () => onNavigateTab(newest.targetTab!) : undefined,
          });
          void scheduleAndroidLocalNotification({
            id: newest.id,
            title,
            body,
            targetTab: newest.targetTab,
            priority: newest.priority,
            url: `/?role=${role || 'principal'}${newest.targetTab ? `&tab=${encodeURIComponent(newest.targetTab)}` : ''}`,
          });
        }
        markSeenDeviceNotificationIds(
          scopeKey,
          brandNew.map((n) => n.id)
        );
      }

      const nextUnread = list.filter((n) => !n.read).length;
      if (hydratedRef.current && nextUnread > prevUnreadRef.current && brandNew.length === 0) {
        const hasUrgent = list.some((n) => !n.read && n.priority === 'urgent');
        playNotificationChime(hasUrgent);
      }
      prevUnreadRef.current = nextUnread;
      hydratedRef.current = true;
      setItems(list);
    } catch {
      syncFromSharedStore();
    }
  }, [token, scopeKey, isEn, role, syncFromSharedStore]);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [loadNotifications, pollIntervalMs]);

  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);
  const priorityCount = useMemo(
    () =>
      items.filter(
        (n) =>
          n.priority === 'urgent' ||
          n.priority === 'priority' ||
          n.category === 'finance' ||
          n.category === 'subscription' ||
          n.category === 'registration'
      ).length,
    [items]
  );

  const filtered = useMemo(() => {
    if (filter === 'unread') return items.filter((n) => !n.read);
    if (filter === 'priority') {
      return items.filter(
        (n) =>
          n.priority === 'urgent' ||
          n.priority === 'priority' ||
          n.category === 'finance' ||
          n.category === 'subscription' ||
          n.category === 'registration'
      );
    }
    return items;
  }, [items, filter]);

  const handleMarkRead = async (item: ServerNotificationView) => {
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    prevUnreadRef.current = Math.max(0, prevUnreadRef.current - (item.read ? 0 : 1));
    if (!item.id.startsWith('dyn-')) {
      try {
        await apiFetch(`/api/notifications/${encodeURIComponent(item.id)}/read`, { method: 'PATCH' }, token, {
          silent: true,
        });
      } catch {
        // ignore transient error
      }
    }
    if (item.targetTab && onNavigateTab) {
      onNavigateTab(item.targetTab);
    }
    setOpen(false);
  };

  const handleMarkAllRead = async () => {
    setLoading(true);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    prevUnreadRef.current = 0;
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' }, token, { silent: true });
    } finally {
      setLoading(false);
    }
  };

  const handleClearRead = async () => {
    setLoading(true);
    setItems((prev) => prev.filter((n) => !n.read));
    try {
      await apiFetch('/api/notifications/clear-read', { method: 'DELETE' }, token, { silent: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((p) => !p);
          if (!open) void loadNotifications();
        }}
        aria-label={t('notif.centerTitle')}
        className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low inline-flex items-center justify-center text-light-on-surface cursor-pointer transition-colors"
      >
        <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -end-1 flex h-5 min-w-[20px]">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-60" />
            <span className="relative inline-flex items-center justify-center rounded-full min-w-[20px] h-5 px-1 bg-error text-on-error text-[10px] font-bold tabular-nums shadow-sm">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notif.centerTitle')}
          className={`absolute top-full mt-2 w-[320px] sm:w-[390px] rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest shadow-2xl z-50 overflow-hidden ${
            dir === 'rtl' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
              <span className="font-title text-[14px] text-light-on-surface truncate">
                {t('notif.centerTitle')}
              </span>
            </div>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-error/10 text-error text-[11px] font-bold tabular-nums shrink-0">
                {unreadCount} {isEn ? 'new' : 'جديد'}
              </span>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="px-3 pt-2.5 pb-2 border-b border-light-outline-variant flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: t('notif.tabAll'), count: items.length },
                { id: 'unread', label: t('notif.tabUnread'), count: unreadCount },
                { id: 'priority', label: t('notif.tabPriority'), count: priorityCount },
              ] as Array<{ id: FilterTab; label: string; count: number }>
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="tabular-nums opacity-85">({tab.count})</span>
                </button>
              );
            })}
          </div>

          {/* Quick Actions */}
          <div className="px-3 py-1.5 bg-light-surface border-b border-light-outline-variant/60 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              disabled={loading || unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1 font-semibold text-light-primary hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('notif.markAllRead')}</span>
            </button>
            <button
              type="button"
              disabled={loading || items.filter((n) => n.read).length === 0}
              onClick={() => void handleClearRead()}
              className="inline-flex items-center gap-1 font-semibold text-light-on-surface-variant hover:text-error disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('notif.clearRead')}</span>
            </button>
          </div>

          {/* Notification List */}
          <div className="max-h-[340px] overflow-y-auto divide-y divide-light-outline-variant/60">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-light-on-surface-variant">
                {filter === 'unread'
                  ? t('notif.emptyUnread')
                  : filter === 'priority'
                  ? t('notif.emptyPriority')
                  : t('notif.empty')}
              </div>
            ) : (
              filtered.map((n) => {
                const isUrgent = n.priority === 'urgent';
                const isPriority = n.priority === 'priority';
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleMarkRead(n)}
                    className={`w-full px-3.5 py-3 flex items-start gap-2.5 transition-colors cursor-pointer hover:bg-light-surface-container-low ${
                      isEn ? 'text-left' : 'text-right'
                    } ${!n.read ? 'bg-light-primary-container/20' : ''}`}
                  >
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isUrgent
                          ? 'bg-error-container text-error'
                          : isPriority
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-light-primary-container text-light-primary'
                      }`}
                    >
                      {getCategoryIcon(n.category)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[12.5px] leading-snug ${
                            !n.read
                              ? 'font-bold text-light-on-surface'
                              : 'font-medium text-light-on-surface-variant'
                          }`}
                        >
                          {isEn ? n.titleEn : n.titleAr}
                        </span>
                        {!n.read && (
                          <span className="mt-1.5 w-2 h-2 rounded-full bg-light-primary shrink-0" />
                        )}
                      </div>
                      <p className="text-[11.5px] text-light-on-surface-variant mt-0.5 leading-relaxed line-clamp-2">
                        {isEn ? n.bodyEn : n.bodyAr}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-light-outline">
                        <span className="tabular-nums">{formatRelativeTime(n.createdAt, isEn)}</span>
                        {isUrgent && (
                          <span className="font-bold text-error">
                            {isEn ? 'URGENT' : 'عاجل'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
