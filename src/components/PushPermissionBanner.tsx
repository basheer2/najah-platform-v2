import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Volume2, X } from 'lucide-react';
import { useLocale } from '../contexts/LocaleContext';
import {
  buildNotificationScopeKey,
  checkEffectiveNotificationPermission,
  dispatchUnifiedNotification,
  enableBackgroundPushNotifications,
  getNotificationPermissionState,
  initCapacitorPushBridge,
  isNativeCapacitorApp,
  pushLocalFeedNotification,
  triggerTestNotificationWithSound,
  type PushPermissionState,
} from '../utils/pushNotifications';

interface PushPermissionBannerProps {
  token: string | null;
  role: 'student' | 'parent';
  userId?: string;
  schoolName?: string;
  seatNumbers?: string[];
  parentId?: string;
  onNavigateTab?: (tabId: string) => void;
}

export const PushPermissionBanner: React.FC<PushPermissionBannerProps> = ({
  token,
  role,
  userId,
  schoolName,
  seatNumbers,
  parentId,
  onNavigateTab,
}) => {
  const { isEn } = useLocale();
  const [permission, setPermission] = useState<PushPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [busy, setBusy] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const seatNumbersKey = (seatNumbers || []).filter(Boolean).sort().join(',');
  const stableSeats = useMemo(
    () => (seatNumbersKey ? seatNumbersKey.split(',') : []),
    [seatNumbersKey]
  );

  const scopeKey = useMemo(
    () => buildNotificationScopeKey({ role, userId: userId || parentId || stableSeats[0], schoolName }),
    [role, userId, parentId, stableSeats, schoolName]
  );

  useEffect(() => {
    let active = true;

    // Accurately check native Android LocalNotifications permission or Web permission
    void checkEffectiveNotificationPermission().then((state) => {
      if (active) setPermission(state);
    });

    // Initialize native Capacitor push/local listeners safely if running inside Android APK
    if (isNativeCapacitorApp() && token) {
      void initCapacitorPushBridge(token, onNavigateTab).then((ok) => {
        if (active && ok) setPermission('granted');
      });
    }

    // Listen to Service Worker push-received and notification-click messages
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NAJAH_NOTIFICATION_NAVIGATE' && typeof event.data.url === 'string') {
        const match = event.data.url.match(/[?&]tab=([a-zA-Z0-9_-]+)/);
        if (match?.[1] && onNavigateTab) onNavigateTab(match[1]);
      } else if (event.data?.type === 'NAJAH_NOTIFICATION_RECEIVED' && event.data?.payload) {
        const p = event.data.payload as { title?: string; body?: string };
        pushLocalFeedNotification(scopeKey, {
          id: `sw-${Date.now()}`,
          targetRole: role,
          schoolName,
          targetSeatNumbers: seatNumbers,
          titleAr: p.title || 'إشعار جديد',
          titleEn: p.title || 'New Notification',
          bodyAr: p.body || '',
          bodyEn: p.body || '',
          category: 'system',
          priority: 'priority',
          read: false,
          createdAt: new Date().toISOString(),
          isLocalTest: true,
        });
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => {
        active = false;
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      };
    }
    return () => {
      active = false;
    };
  }, [token, onNavigateTab]);

  // Inside native Android APK always allow enabling/testing even if WebView reports unsupported
  if (!isNativeCapacitorApp() && permission === 'unsupported') return null;
  if (dismissed) return null;

  const isGranted = permission === 'granted';

  const handleEnable = async () => {
    setBusy(true);
    setErrorMsg(null);
    const result = await enableBackgroundPushNotifications(token, onNavigateTab);
    setPermission(result.permission);
    if (!result.ok && result.error) {
      setErrorMsg(result.error);
    } else if (result.ok) {
      const titleAr = 'تم تفعيل إشعارات منصة نجاح 🔔';
      const bodyAr = 'ستصلك الآن تنبيهات الحضور والنتائج والأقساط والأخبار على شاشة هاتفك فوراً مع الصوت.';
      const titleEn = 'Najah Notifications Active';
      const bodyEn = 'You will now receive instant attendance, grades, and tuition alerts with sound.';
      pushLocalFeedNotification(scopeKey, {
        id: `local-test-${Date.now()}`,
        targetRole: role,
        schoolName,
        targetSeatNumbers: seatNumbers,
        titleAr,
        titleEn,
        bodyAr,
        bodyEn,
        category: 'system',
        priority: 'priority',
        read: false,
        createdAt: new Date().toISOString(),
        isLocalTest: true,
      });
      await triggerTestNotificationWithSound({
        title: isEn ? titleEn : titleAr,
        body: isEn ? bodyEn : bodyAr,
        url: `/?role=${role}`,
      });
    }
    setBusy(false);
  };

  const handleTestNotification = async () => {
    setErrorMsg(null);
    const titleAr = 'إشعار تجريبي — منصة نجاح 🔔';
    const bodyAr = 'ممتاز! تصلك الإشعارات بنجاح في شريط الجرس، وكإشعار منبثق، وعلى شاشة الهاتف مع الصوت.';
    const titleEn = 'Test Alert — Najah Platform';
    const bodyEn = 'Great! Notifications appear in your bell feed, as a heads-up popup, and on your device with sound.';
    const testId = `local-test-${Date.now()}`;

    // 1. Immediately play chime + show floating WhatsApp-style heads-up popup + Android/SW alert
    const shown = await triggerTestNotificationWithSound({
      id: testId,
      title: isEn ? titleEn : titleAr,
      body: isEn ? bodyEn : bodyAr,
      url: `/?role=${role}`,
    });

    // 2. Persist a single notification into unified najah_notifications_store + POST /api/notifications
    void dispatchUnifiedNotification(token, {
      targetRole: role,
      schoolName,
      targetSeatNumbers: stableSeats.length > 0 ? stableSeats : undefined,
      category: 'system',
      priority: 'priority',
      titleAr,
      titleEn,
      bodyAr,
      bodyEn,
    }).then((saved) => {
      pushLocalFeedNotification(scopeKey, saved);
    });

    setTestSent(true);
    if (!shown && permission !== 'granted') {
      setErrorMsg(
        isEn
          ? 'Popup alert & sound fired! Tap "Enable Instant Phone Notifications" to also receive lock-screen alerts when the app is closed.'
          : 'ظهر الإشعار المنبثق وصدر الصوت! اضغط "تفعيل إشعارات الهاتف الفورية 🔔" ليصلك أيضاً على شاشة القفل والتطبيق مغلق.'
      );
    }
    window.setTimeout(() => setTestSent(false), 4000);
  };

  if (isGranted) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>
            {isEn
              ? 'Phone notifications are active on this device.'
              : 'إشعارات الهاتف وشاشة القفل مفعّلة على هذا الجهاز.'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestNotification()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-[12px] font-bold hover:bg-emerald-100 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {testSent
                ? isEn
                  ? 'Alert Sent ✓'
                  : 'تم وصول الإشعار ✓'
                : isEn
                  ? 'Test Notification with Sound'
                  : 'تجربة وصول إشعار مع الصوت'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={isEn ? 'Dismiss' : 'إخفاء'}
            className="p-1 text-emerald-800/70 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={isEn ? 'Enable Phone Notifications' : 'تفعيل إشعارات الهاتف'}
      className="rounded-2xl border border-teal-200 bg-gradient-to-l from-teal-50 via-white to-sky-50 p-4 shadow-sm flex flex-col gap-3 no-print"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-title text-[14.5px] font-bold text-slate-900">
              {isEn ? 'Enable Instant Phone Notifications 🔔' : 'تفعيل إشعارات الهاتف الفورية 🔔'}
            </h3>
            <p className="font-body text-[13px] text-slate-700 leading-relaxed">
              {isEn
                ? 'Enable phone notifications to receive instant attendance, grades, tuition receipts, and school news alerts with sound even when the app is minimized or closed.'
                : 'فعّل إشعارات الهاتف لتصلك تنبيهات الحضور والنتائج والأقساط على شاشة هاتفك مع الصوت حتى والتطبيق في الخلفية أو مغلق'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={isEn ? 'Dismiss' : 'إغلاق'}
          className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0 p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {errorMsg && (
        <div className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={busy || permission === 'denied'}
          onClick={() => void handleEnable()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[13px] font-bold cursor-pointer disabled:opacity-60 transition-colors"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
          <span>
            {permission === 'denied'
              ? isEn
                ? 'Blocked in Phone Settings'
                : 'الإشعارات محظورة من إعدادات الهاتف'
              : busy
                ? isEn
                  ? 'Enabling...'
                  : 'جاري التفعيل...'
                : isEn
                  ? 'Enable Instant Phone Notifications 🔔'
                  : 'تفعيل إشعارات الهاتف الفورية 🔔'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleTestNotification()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-bold cursor-pointer transition-colors"
        >
          <Volume2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
          <span>
            {testSent
              ? isEn
                ? 'Alert Sent ✓'
                : 'تم وصول الإشعار ✓'
              : isEn
                ? 'Test Notification with Sound'
                : 'تجربة وصول إشعار مع الصوت'}
          </span>
        </button>
      </div>
    </section>
  );
};
