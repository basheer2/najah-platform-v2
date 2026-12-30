import React, { useEffect, useState } from 'react';
import { Bell, BellRing, AlertTriangle, X } from 'lucide-react';
import { useLocale } from '../contexts/LocaleContext';
import { NOTIFICATION_POPUP_EVENT, type NotificationPopupPayload } from '../utils/pushNotifications';

interface ActivePopup extends NotificationPopupPayload {
  shownAt: number;
}

const POPUP_DURATION_MS = 6500;

export const NotificationPopupToast: React.FC = () => {
  const { isEn, dir } = useLocale();
  const [popups, setPopups] = useState<ActivePopup[]>([]);

  useEffect(() => {
    const onPopup = (ev: Event) => {
      const detail = (ev as CustomEvent<NotificationPopupPayload>).detail;
      if (!detail || (!detail.title && !detail.body)) return;
      const item: ActivePopup = { ...detail, shownAt: Date.now() };
      setPopups((prev) => {
        if (prev.some((p) => p.id === item.id)) return prev;
        return [item, ...prev].slice(0, 3);
      });

      window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== item.id));
      }, POPUP_DURATION_MS);
    };

    window.addEventListener(NOTIFICATION_POPUP_EVENT, onPopup);
    return () => window.removeEventListener(NOTIFICATION_POPUP_EVENT, onPopup);
  }, []);

  if (popups.length === 0) return null;

  const dismiss = (id: string) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div
      dir={dir}
      aria-live="assertive"
      aria-atomic="false"
      data-testid="notification-popup-container"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[10000] w-[calc(100vw-1.5rem)] max-w-md flex flex-col gap-2.5 pointer-events-none no-print"
    >
      {popups.map((popup) => {
        const isUrgent = popup.priority === 'urgent';
        const isPriority = popup.priority === 'priority';
        return (
          <div
            key={popup.id}
            role="alert"
            data-testid="notification-popup-card"
            className={`pointer-events-auto rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-md transition-all duration-200 ${
              isUrgent
                ? 'bg-red-950/95 border-red-400 text-white'
                : isPriority
                  ? 'bg-teal-950/95 border-teal-400 text-white'
                  : 'bg-slate-900/95 border-slate-600 text-white'
            }`}
          >
            <div className="p-3.5 flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isUrgent
                    ? 'bg-red-500 text-white'
                    : isPriority
                      ? 'bg-teal-500 text-white'
                      : 'bg-sky-500 text-white'
                }`}
              >
                {isUrgent ? (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                ) : isPriority ? (
                  <BellRing className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Bell className="w-5 h-5" aria-hidden="true" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                      isUrgent
                        ? 'bg-red-500/30 text-red-100'
                        : isPriority
                          ? 'bg-teal-400/25 text-teal-100'
                          : 'bg-sky-400/25 text-sky-100'
                    }`}
                  >
                    {isUrgent
                      ? isEn
                        ? 'Urgent Alert'
                        : 'تنبيه عاجل'
                      : isPriority
                        ? isEn
                          ? 'Instant Alert'
                          : 'إشعار فوري'
                        : isEn
                          ? 'New Alert'
                          : 'إشعار جديد'}
                  </span>
                </div>
                <p className="font-title text-[13.5px] font-bold leading-snug text-white">
                  {popup.title}
                </p>
                {popup.body && (
                  <p className="font-body text-[12px] text-white/85 mt-0.5 leading-relaxed line-clamp-3">
                    {popup.body}
                  </p>
                )}
                {popup.onOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      popup.onOpen?.();
                      dismiss(popup.id);
                    }}
                    className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white cursor-pointer transition-colors"
                  >
                    <span>{isEn ? 'Open Details' : 'عرض التفاصيل'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(popup.id)}
                aria-label={isEn ? 'Close notification' : 'إغلاق الإشعار'}
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="h-1 w-full bg-white/15 overflow-hidden">
              <div
                className={`h-full w-full ${
                  isUrgent ? 'bg-red-400' : isPriority ? 'bg-teal-400' : 'bg-sky-400'
                } animate-pulse`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
