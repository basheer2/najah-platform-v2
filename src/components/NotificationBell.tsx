import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type { ServerNotificationView } from './AdminNotificationBell';
import { playNotificationChime } from '../utils/soundEffects';
import {
  buildNotificationScopeKey,
  getScopedNotificationsFromSharedStore,
  getSeenDeviceNotificationIds,
  getStoredFeedNotifications,
  markSeenDeviceNotificationIds,
  NOTIFICATIONS_UPDATED_EVENT,
  saveStoredFeedNotifications,
  scheduleAndroidLocalNotification,
  SHARED_NOTIFICATIONS_STORAGE_KEY,
  showNotificationPopup,
  upsertSharedNotifications,
  type StoredLocalNotification,
} from '../utils/pushNotifications';

interface NotificationBellProps {
  token: string;
  userId?: string;
  role?: 'student' | 'parent' | 'teacher' | 'principal' | 'owner' | 'control' | 'supervisor';
  schoolName?: string;
  seatNumbers?: string[];
  parentId?: string;
  onNavigateTab?: (tabId: string) => void;
  fallbackItems?: Array<{ id: string; title: string; subtitle?: string; onClick?: () => void }>;
}

const POLL_INTERVAL_MS = 10000;

export const NotificationBell: React.FC<NotificationBellProps> = ({
  token,
  userId,
  role,
  schoolName,
  seatNumbers,
  parentId,
  onNavigateTab,
  fallbackItems = [],
}) => {
  const { isEn, dir, t } = useLocale();
  const [open, setOpen] = useState(false);
  const seatNumbersKey = (seatNumbers || []).filter(Boolean).sort().join(',');
  const stableSeats = useMemo(
    () => (seatNumbersKey ? seatNumbersKey.split(',') : []),
    [seatNumbersKey]
  );
  const scopeKey = useMemo(
    () => buildNotificationScopeKey({ role, userId: userId || parentId || stableSeats[0], schoolName }),
    [role, userId, parentId, stableSeats, schoolName]
  );

  const [items, setItems] = useState<ServerNotificationView[]>(() =>
    getStoredFeedNotifications(scopeKey) as unknown as ServerNotificationView[]
  );
  const ref = useRef<HTMLDivElement>(null);
  const prevUnreadRef = useRef<number>(0);
  const hydratedRef = useRef<boolean>(false);

  const mergeLocalFeed = useCallback(() => {
    const fromScope = getStoredFeedNotifications(scopeKey);
    const fromShared = getScopedNotificationsFromSharedStore({
      role,
      schoolName,
      seatNumbers: stableSeats,
      userId,
    });
    return [...fromScope, ...fromShared]
      .filter((item, idx, arr) => item?.id && arr.findIndex((x) => x.id === item.id) === idx)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 60) as unknown as ServerNotificationView[];
  }, [scopeKey, role, schoolName, stableSeats, userId]);

  // Sync localStorage updates triggered by tests, other roles, or other tabs
  useEffect(() => {
    setItems(mergeLocalFeed());
    const onLocalUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ scopeKey?: string; item?: StoredLocalNotification }>).detail;
      if (!detail?.scopeKey || detail.scopeKey === scopeKey) {
        const next = mergeLocalFeed();
        const nextUnread = next.filter((n) => !n.read).length;
        if (hydratedRef.current && nextUnread > prevUnreadRef.current) {
          playNotificationChime(next.some((n) => !n.read && n.priority === 'urgent'));
        }
        prevUnreadRef.current = nextUnread;
        setItems(next);
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === scopeKey || ev.key === SHARED_NOTIFICATIONS_STORAGE_KEY) {
        const next = mergeLocalFeed();
        const nextUnread = next.filter((n) => !n.read).length;
        if (hydratedRef.current && nextUnread > prevUnreadRef.current) {
          const newest = next.find((n) => !n.read);
          playNotificationChime(next.some((n) => !n.read && n.priority === 'urgent'));
          if (newest) {
            const title = isEn ? newest.titleEn : newest.titleAr;
            const body = isEn ? newest.bodyEn : newest.bodyAr;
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
              url: `/?role=${role || 'student'}${newest.targetTab ? `&tab=${encodeURIComponent(newest.targetTab)}` : ''}`,
            });
          }
        }
        prevUnreadRef.current = nextUnread;
        setItems(next);
      }
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onLocalUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onLocalUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, [scopeKey, mergeLocalFeed, isEn, role, onNavigateTab]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const qs = new URLSearchParams();
      if (userId) qs.set('userId', userId);
      if (parentId) qs.set('parentId', parentId);
      const query = qs.toString();
      const res = await apiFetch<{ notifications: ServerNotificationView[] }>(
        `/api/notifications${query ? `?${query}` : ''}`,
        {},
        token,
        { silent: true }
      );
      const serverList = Array.isArray(res?.notifications) ? res.notifications : [];

      // Keep local test/device and shared cross-tab notifications merged alongside server feed
      const localStored = mergeLocalFeed().filter(
        (x) => (x as unknown as StoredLocalNotification).isLocalTest || String(x.id).startsWith('notif-local-')
      );
      const merged: ServerNotificationView[] = [
        ...serverList,
        ...localStored,
      ]
        .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 60);

      // Persist live feed to BOTH per-scope key and unified najah_notifications_store
      saveStoredFeedNotifications(scopeKey, merged as unknown as StoredLocalNotification[]);
      upsertSharedNotifications(serverList as unknown as StoredLocalNotification[]);

      // Detect genuinely NEW unread notifications and fire Android LocalNotifications / Web alert
      const seenIds = getSeenDeviceNotificationIds(scopeKey);
      const unreadItems = serverList.filter((n) => !n.read);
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
            url: `/?role=${role || 'student'}${newest.targetTab ? `&tab=${encodeURIComponent(newest.targetTab)}` : ''}`,
          });
        }
        markSeenDeviceNotificationIds(
          scopeKey,
          brandNew.map((n) => n.id)
        );
      }

      const unreadTotal = merged.filter((n) => !n.read).length;
      if (hydratedRef.current && unreadTotal > prevUnreadRef.current && brandNew.length === 0) {
        playNotificationChime(merged.some((n) => !n.read && n.priority === 'urgent'));
      }
      prevUnreadRef.current = unreadTotal;
      hydratedRef.current = true;
      setItems(merged);
    } catch {
      // Keep showing cached localStorage feed offline
    }
  }, [token, userId, parentId, scopeKey, isEn, role, mergeLocalFeed, onNavigateTab]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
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

  const unreadStored = items.filter((n) => !n.read).length;
  const totalUnread = unreadStored + fallbackItems.length;

  const markAllRead = async () => {
    const updated = items.map((n) => ({ ...n, read: true }));
    setItems(updated);
    saveStoredFeedNotifications(scopeKey, updated as unknown as StoredLocalNotification[]);
    upsertSharedNotifications(updated as unknown as StoredLocalNotification[]);
    prevUnreadRef.current = 0;
    await apiFetch('/api/notifications/read-all', { method: 'POST' }, token, { silent: true }).catch(
      () => undefined
    );
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((p) => !p);
          if (!open) void load();
        }}
        aria-label={t('notif.title')}
        data-testid="notification-bell-button"
        className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low inline-flex items-center justify-center text-light-on-surface cursor-pointer shrink-0"
      >
        <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        {totalUnread > 0 && (
          <span
            data-testid="notification-bell-badge"
            className="absolute -top-1 -end-1 min-w-[19px] h-[19px] px-1 rounded-full bg-error text-on-error text-[10px] font-bold inline-flex items-center justify-center tabular-nums shadow-sm"
          >
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`fixed sm:absolute top-[72px] sm:top-full mt-0 sm:mt-2 w-[calc(100vw-1.5rem)] max-w-80 sm:w-80 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xl p-2 z-50 ${
            dir === 'rtl' ? 'left-3 sm:left-0' : 'right-3 sm:right-0'
          }`}
        >
          <div className="px-2.5 py-2 border-b border-light-outline-variant flex items-center justify-between gap-2">
            <span className="font-title text-[13px] text-light-on-surface">
              {t('notif.title')}
            </span>
            {unreadStored > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-light-primary hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('notif.markAllRead')}</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-light-outline-variant/60">
            {items.length === 0 && fallbackItems.length === 0 ? (
              <div className="p-5 text-center text-[12px] text-light-on-surface-variant">
                {t('notif.empty')}
              </div>
            ) : (
              <>
                {items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.read) {
                        const updated = items.map((x) =>
                          x.id === n.id ? { ...x, read: true } : x
                        );
                        setItems(updated);
                        prevUnreadRef.current = updated.filter((x) => !x.read).length;
                        saveStoredFeedNotifications(
                          scopeKey,
                          updated as unknown as StoredLocalNotification[]
                        );
                        upsertSharedNotifications([
                          { ...n, read: true } as unknown as StoredLocalNotification,
                        ]);
                        if (!n.id.startsWith('local-test-') && !n.id.startsWith('notif-local-')) {
                          void apiFetch(
                            `/api/notifications/${encodeURIComponent(n.id)}/read`,
                            { method: 'PATCH' },
                            token,
                            { silent: true }
                          ).catch(() => undefined);
                        }
                      }
                      if (n.targetTab && onNavigateTab) onNavigateTab(n.targetTab);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 hover:bg-light-surface-container-low rounded-lg transition-colors cursor-pointer ${
                      isEn ? 'text-left' : 'text-right'
                    } ${!n.read ? 'bg-light-primary-container/15' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-label text-[12.5px] text-light-on-surface leading-snug">
                        {isEn ? n.titleEn : n.titleAr}
                      </span>
                      {!n.read && (
                        <span className="w-2 h-2 rounded-full bg-light-primary shrink-0 mt-1.5" />
                      )}
                    </div>
                    <div className="font-body text-[11px] text-light-on-surface-variant mt-0.5 line-clamp-2">
                      {isEn ? n.bodyEn : n.bodyAr}
                    </div>
                  </button>
                ))}
                {fallbackItems.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      n.onClick?.();
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 hover:bg-light-surface-container-low rounded-lg transition-colors cursor-pointer ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  >
                    <div className="font-label text-[12.5px] text-light-on-surface">{n.title}</div>
                    {n.subtitle && (
                      <div className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
                        {n.subtitle}
                      </div>
                    )}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
