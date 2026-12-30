import { Capacitor } from '@capacitor/core';
import { apiFetch } from '../api/client';
import { playNotificationChime } from './soundEffects';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export const ANDROID_ALERT_CHANNEL_ID = 'najah_alerts';
export const NOTIFICATIONS_UPDATED_EVENT = 'najah:notifications-updated';
export const NOTIFICATION_POPUP_EVENT = 'najah:notification-popup';
export const SHARED_NOTIFICATIONS_STORAGE_KEY = 'najah_notifications_store';

export interface NotificationPopupPayload {
  id: string;
  title: string;
  body?: string;
  priority?: 'normal' | 'priority' | 'urgent';
  targetTab?: string;
  onOpen?: () => void;
}

const recentPopupIds = new Set<string>();

/**
 * Triggers a visible WhatsApp-style floating heads-up banner inside the app
 * with optional gentle vibration so alerts always pop up even in iframes,
 * WebViews, or foreground Android APKs.
 */
export function showNotificationPopup(payload: NotificationPopupPayload): void {
  if (typeof window === 'undefined') return;
  const dedupeKey = payload.id || `${payload.title}-${payload.body}`;
  if (recentPopupIds.has(dedupeKey)) return;
  recentPopupIds.add(dedupeKey);
  if (recentPopupIds.size > 100) {
    const first = recentPopupIds.values().next().value;
    if (first) recentPopupIds.delete(first);
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([160, 80, 160]);
    }
  } catch {
    // ignore unsupported vibration API
  }
  window.dispatchEvent(new CustomEvent(NOTIFICATION_POPUP_EVENT, { detail: payload }));
}

export interface StoredLocalNotification {
  id: string;
  targetRole?: string;
  schoolName?: string;
  targetSeatNumbers?: string[];
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  category?: string;
  priority?: 'normal' | 'priority' | 'urgent';
  targetTab?: string;
  read?: boolean;
  readByUserIds?: string[];
  createdAt: string;
  isLocalTest?: boolean;
}

/**
 * Generates a deterministic positive 31-bit integer ID suitable for
 * Capacitor Android `LocalNotifications.schedule({ id })`.
 */
export function hashNotificationIdToInt(rawId: string): number {
  let hash = 0;
  const str = String(rawId || 'najah');
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash) % 2147483000;
  return positive > 0 ? positive : 1;
}

export function buildNotificationScopeKey(params: {
  role?: string;
  userId?: string;
  schoolName?: string;
}): string {
  const role = (params.role || 'user').trim().toLowerCase();
  const uid = (params.userId || 'default').trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  const school = (params.schoolName || 'global').trim().slice(0, 40).replace(/\s+/g, '_');
  return `najah_notif_feed_${role}_${school}_${uid}`;
}

/**
 * Checks whether a notification record in the shared store belongs to the given viewer scope.
 */
export function matchesNotificationScope(
  item: StoredLocalNotification,
  scope: {
    role?: string;
    schoolName?: string;
    seatNumbers?: string[];
  }
): boolean {
  if (scope.role && item.targetRole && item.targetRole !== scope.role) {
    return false;
  }
  if (
    scope.role !== 'owner' &&
    scope.schoolName &&
    item.schoolName &&
    item.schoolName !== scope.schoolName
  ) {
    return false;
  }
  if (Array.isArray(item.targetSeatNumbers) && item.targetSeatNumbers.length > 0) {
    if (!scope.seatNumbers || scope.seatNumbers.length === 0) {
      return false;
    }
    if (!item.targetSeatNumbers.some((s) => scope.seatNumbers!.includes(s))) {
      return false;
    }
  }
  return true;
}

export function getSharedNotificationsStore(): StoredLocalNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHARED_NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredLocalNotification[]) : [];
  } catch {
    return [];
  }
}

export function saveSharedNotificationsStore(items: StoredLocalNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    const deduped = items
      .filter((item, idx, arr) => item?.id && arr.findIndex((x) => x.id === item.id) === idx)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 120);
    window.localStorage.setItem(SHARED_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(deduped));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertSharedNotifications(
  incoming: StoredLocalNotification[]
): StoredLocalNotification[] {
  if (incoming.length === 0) return getSharedNotificationsStore();
  const existing = getSharedNotificationsStore();
  const byId = new Map<string, StoredLocalNotification>();
  for (const item of existing) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (item?.id) {
      const prev = byId.get(item.id);
      byId.set(item.id, prev ? { ...prev, ...item } : item);
    }
  }
  const merged = Array.from(byId.values())
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 120);
  saveSharedNotificationsStore(merged);
  return merged;
}

export function getScopedNotificationsFromSharedStore(scope: {
  role?: string;
  schoolName?: string;
  seatNumbers?: string[];
  userId?: string;
}): StoredLocalNotification[] {
  return getSharedNotificationsStore()
    .filter((item) => matchesNotificationScope(item, scope))
    .map((item) => {
      if (scope.userId && Array.isArray(item.readByUserIds)) {
        return { ...item, read: Boolean(item.read) || item.readByUserIds.includes(scope.userId) };
      }
      return item;
    });
}

export function getStoredFeedNotifications(scopeKey: string): StoredLocalNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(scopeKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredLocalNotification[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredFeedNotifications(
  scopeKey: string,
  items: StoredLocalNotification[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(scopeKey, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export function pushLocalFeedNotification(
  scopeKey: string,
  item: StoredLocalNotification
): StoredLocalNotification[] {
  const existing = getStoredFeedNotifications(scopeKey);
  const next = [item, ...existing.filter((x) => x.id !== item.id)].slice(0, 60);
  saveStoredFeedNotifications(scopeKey, next);
  upsertSharedNotifications([item]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, { detail: { scopeKey, item } })
    );
  }
  return next;
}

/**
 * Unified helper that writes a notification to `najah_notifications_store` immediately
 * (for instant cross-tab UI sync) and persists it to `POST /api/notifications` when online.
 */
export async function dispatchUnifiedNotification(
  token: string | null,
  input: {
    targetRole: string;
    schoolName?: string;
    targetSeatNumbers?: string[];
    category: string;
    priority?: 'normal' | 'priority' | 'urgent';
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    targetTab?: string;
    entityId?: string;
  }
): Promise<StoredLocalNotification> {
  const localRecord: StoredLocalNotification = {
    id: `notif-local-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    targetRole: input.targetRole,
    schoolName: input.schoolName,
    targetSeatNumbers: input.targetSeatNumbers,
    category: input.category,
    priority: input.priority || 'normal',
    titleAr: input.titleAr,
    titleEn: input.titleEn,
    bodyAr: input.bodyAr,
    bodyEn: input.bodyEn,
    targetTab: input.targetTab,
    read: false,
    readByUserIds: [],
    createdAt: new Date().toISOString(),
    isLocalTest: !token,
  };
  upsertSharedNotifications([localRecord]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, { detail: { item: localRecord } })
    );
  }
  if (token) {
    try {
      const res = await apiFetch<{ notification?: StoredLocalNotification }>(
        '/api/notifications',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        token,
        { silent: true }
      );
      if (res?.notification?.id) {
        const persisted = { ...res.notification, read: false };
        upsertSharedNotifications([persisted]);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, { detail: { item: persisted } })
          );
        }
        return persisted;
      }
    } catch {
      // Keep local fallback record in najah_notifications_store
    }
  }
  return localRecord;
}

function getSeenStorageKey(scopeKey: string): string {
  return `${scopeKey}_seen_device_ids`;
}

export function getSeenDeviceNotificationIds(scopeKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(getSeenStorageKey(scopeKey));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markSeenDeviceNotificationIds(scopeKey: string, ids: string[]): void {
  if (typeof window === 'undefined' || ids.length === 0) return;
  try {
    const current = getSeenDeviceNotificationIds(scopeKey);
    for (const id of ids) current.add(id);
    const trimmed = Array.from(current).slice(-200);
    window.localStorage.setItem(getSeenStorageKey(scopeKey), JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Pure helper to convert a base64url VAPID public key into a Uint8Array
 * suitable for `PushManager.subscribe({ applicationServerKey })`.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const clean = (base64String || '').trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof window !== 'undefined' && typeof window.atob === 'function'
      ? window.atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Sanitizes deep-link URLs to relative same-origin paths only.
 */
export function sanitizeDeepLinkUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/';
  const val = raw.trim();
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    if (typeof window !== 'undefined') {
      const parsed = new URL(val, window.location.origin);
      if (parsed.origin === window.location.origin) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    }
  } catch {
    // ignore invalid URL
  }
  return '/';
}

/**
 * Maps a notification deep link or tab hint to a dashboard tab identifier.
 */
export function extractTabFromNotificationData(data?: Record<string, unknown> | null): string | null {
  if (!data) return null;
  if (typeof data.targetTab === 'string' && data.targetTab.trim()) {
    return data.targetTab.trim();
  }
  if (typeof data.url === 'string') {
    const clean = data.url;
    const match = clean.match(/[?&]tab=([a-zA-Z0-9_-]+)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNotificationPermissionState(): PushPermissionState {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeCapacitorApp()) {
    return 'default';
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission as PushPermissionState;
}

/**
 * Accurately checks notification permission on both Android Capacitor APKs
 * (`LocalNotifications.checkPermissions()`) and web browsers (`Notification.permission`).
 */
export async function checkEffectiveNotificationPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeCapacitorApp()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission as PushPermissionState;
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (!isNativeCapacitorApp()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.createChannel({
      id: ANDROID_ALERT_CHANNEL_ID,
      name: 'تنبيهات منصة نجاح',
      description: 'إشعارات الحضور والنتائج والأقساط والأخبار المدرسية',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // ignore if unsupported (e.g., Android < 8 or mock web bridge)
  }
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (isNativeCapacitorApp()) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

let capacitorListenersReady = false;

/**
 * Initializes native Capacitor Local + optional Remote Push notifications on Android APKs
 * (`com.najah.school.*`). LocalNotifications are initialized FIRST so APKs work reliably
 * even without Firebase `google-services.json`.
 */
export async function initCapacitorPushBridge(
  token: string | null,
  onNavigateTab?: (tabId: string) => void
): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await ensureAndroidNotificationChannel();

    let localPerm = await LocalNotifications.checkPermissions();
    if (localPerm.display !== 'granted') {
      localPerm = await LocalNotifications.requestPermissions();
    }

    if (!capacitorListenersReady) {
      await LocalNotifications.removeAllListeners();
      LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        const tab = extractTabFromNotificationData(
          action.notification?.extra as Record<string, unknown> | undefined
        );
        if (tab && onNavigateTab) onNavigateTab(tab);
      });
      capacitorListenersReady = true;
    }

    // Attempt optional remote FCM push registration in an isolated block
    // so APKs without Firebase google-services.json still succeed with LocalNotifications.
    void (async () => {
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const permPush = await PushNotifications.checkPermissions();
        const grantedPush =
          permPush.receive === 'granted'
            ? permPush
            : await PushNotifications.requestPermissions();
        if (grantedPush.receive !== 'granted') return;

        await PushNotifications.removeAllListeners();
        PushNotifications.addListener('registration', async (fcm) => {
          if (!token || !fcm?.value) return;
          try {
            await apiFetch(
              '/api/notifications/subscribe',
              {
                method: 'POST',
                body: JSON.stringify({
                  platform: 'capacitor',
                  fcmToken: fcm.value,
                }),
              },
              token,
              { silent: true }
            );
          } catch {
            // ignore transient errors
          }
        });

        PushNotifications.addListener('pushNotificationReceived', async (notification) => {
          playNotificationChime(false);
          await scheduleAndroidLocalNotification({
            id: `fcm-${Date.now()}`,
            title: notification.title || 'منصة نجاح التعليمية',
            body: notification.body || '',
            targetTab: extractTabFromNotificationData(
              notification.data as Record<string, unknown> | undefined
            ) || undefined,
          });
        });

        PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          const tab = extractTabFromNotificationData(
            action.notification?.data as Record<string, unknown> | undefined
          );
          if (tab && onNavigateTab) onNavigateTab(tab);
        });

        await PushNotifications.register();
      } catch {
        // Remote FCM not configured in this APK build; local notifications remain active.
      }
    })();

    return localPerm.display === 'granted';
  } catch {
    return false;
  }
}

/**
 * Schedules a high-importance system notification on Android (Capacitor LocalNotifications)
 * or displays a browser/Service Worker notification on Web when permission is granted.
 */
export async function scheduleAndroidLocalNotification(options: {
  id: string;
  title: string;
  body: string;
  targetTab?: string;
  url?: string;
  priority?: 'normal' | 'priority' | 'urgent';
}): Promise<boolean> {
  const url = sanitizeDeepLinkUrl(options.url || (options.targetTab ? `/?tab=${encodeURIComponent(options.targetTab)}` : '/'));
  const title = options.title || 'منصة نجاح التعليمية';
  const body = options.body || '';

  if (isNativeCapacitorApp()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await ensureAndroidNotificationChannel();
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== 'granted') return false;
      }
      const baseNotification = {
        id: hashNotificationIdToInt(options.id),
        title,
        body,
        channelId: ANDROID_ALERT_CHANNEL_ID,
        sound: 'default',
        iconColor: '#0F766E',
        extra: { url, targetTab: options.targetTab },
      };
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              ...baseNotification,
              schedule: { at: new Date(Date.now() + 150) },
            },
          ],
        });
      } catch {
        // Immediate fallback without schedule timestamp (safe on Android 12-15 without exact alarm permission)
        await LocalNotifications.schedule({
          notifications: [baseNotification],
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const reg = await registerPushServiceWorker();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        icon: '/najah-badge.svg',
        badge: '/najah-badge.svg',
        tag: options.id.slice(0, 60),
        dir: 'rtl',
        lang: 'ar',
        requireInteraction: options.priority === 'urgent',
        silent: false,
        data: { url, targetTab: options.targetTab },
        ...({ vibrate: [200, 100, 200], renotify: true } as NotificationOptions),
      });
      return true;
    }
    new Notification(title, { body, icon: '/najah-badge.svg', dir: 'rtl', lang: 'ar' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Full one-tap subscription flow for both Native Android APK (Capacitor LocalNotifications first)
 * and Web/PWA (Service Worker + VAPID).
 */
export async function enableBackgroundPushNotifications(
  token: string | null,
  onNavigateTab?: (tabId: string) => void
): Promise<{
  ok: boolean;
  permission: PushPermissionState;
  channel: 'web' | 'capacitor' | 'none';
  error?: string;
}> {
  if (isNativeCapacitorApp()) {
    const ok = await initCapacitorPushBridge(token, onNavigateTab);
    return {
      ok,
      permission: ok ? 'granted' : 'denied',
      channel: ok ? 'capacitor' : 'none',
      error: ok
        ? undefined
        : 'يرجى السماح بإذن الإشعارات للتطبيق من إعدادات الهاتف ليصلك تنبيه الحضور والنتائج.',
    };
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      channel: 'none',
      error: 'المتصفح لا يدعم الإشعارات.',
    };
  }

  try {
    const permission = (await Notification.requestPermission()) as PushPermissionState;
    if (permission !== 'granted') {
      return { ok: false, permission, channel: 'none', error: 'لم يتم منح إذن الإشعارات.' };
    }

    const reg = await registerPushServiceWorker();
    if (!reg || !('pushManager' in reg)) {
      return { ok: true, permission: 'granted', channel: 'web' };
    }

    // Fetch public VAPID key from server
    const { publicKey } = await apiFetch<{ publicKey: string }>(
      '/api/notifications/vapid-public-key',
      {},
      null,
      { silent: true }
    );
    if (!publicKey) {
      return { ok: true, permission: 'granted', channel: 'web' };
    }

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    }

    if (token && subscription) {
      const json = subscription.toJSON();
      await apiFetch(
        '/api/notifications/subscribe',
        {
          method: 'POST',
          body: JSON.stringify({
            platform: 'web',
            endpoint: json.endpoint,
            keys: json.keys,
          }),
        },
        token,
        { silent: true }
      );
    }

    return { ok: true, permission: 'granted', channel: 'web' };
  } catch (err) {
    return {
      ok: false,
      permission: getNotificationPermissionState(),
      channel: 'none',
      error: err instanceof Error ? err.message : 'تعذر تفعيل الإشعارات.',
    };
  }
}

/**
 * Plays the notification chime and fires a real local/lock-screen test notification
 * on Android Capacitor APKs or Web browsers when permitted.
 */
export async function triggerTestNotificationWithSound(options?: {
  id?: string;
  title?: string;
  body?: string;
  url?: string;
  targetTab?: string;
}): Promise<boolean> {
  playNotificationChime(true);

  const notifId = options?.id || `test-${Date.now()}`;
  const title = options?.title || 'تجربة إشعار منصة نجاح 🔔';
  const body =
    options?.body ||
    'ممتاز! ستصلك تنبيهات الحضور والنتائج والأقساط والأخبار المدرسية مع صوت واضح حتى والتطبيق مغلق.';
  const url = sanitizeDeepLinkUrl(options?.url || '/');

  // Always show a floating heads-up banner inside the app immediately
  showNotificationPopup({
    id: notifId,
    title,
    body,
    priority: 'priority',
    targetTab: options?.targetTab,
  });

  return scheduleAndroidLocalNotification({
    id: notifId,
    title,
    body,
    targetTab: options?.targetTab,
    url,
    priority: 'priority',
  });
}
