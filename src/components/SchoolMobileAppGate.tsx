import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Save,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { SchoolApkBuilderPanel } from './SchoolApkBuilderPanel';

interface SchoolMobileAppGateProps {
  token: string;
  school: {
    id: string;
    name: string;
    subdomain: string;
    plan: string;
    primaryColor: string;
    logoUrl: string;
  };
  allowCustomMobileApp: boolean;
  initialApkUrl?: string;
  onApkUrlSaved?: (url: string) => void;
  onAuthError: (status: number, message: string) => void;
}

export function SchoolMobileAppGate({
  token,
  school,
  allowCustomMobileApp,
  initialApkUrl = '',
  onApkUrlSaved,
  onAuthError,
}: SchoolMobileAppGateProps) {
  const [apkUrl, setApkUrl] = useState(initialApkUrl);
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlNotice, setUrlNotice] = useState('');
  const [urlError, setUrlError] = useState('');

  const [requestNote, setRequestNote] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState('');

  const primary = school.primaryColor || '#0F766E';

  const handleSaveApkUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUrl(true);
    setUrlNotice('');
    setUrlError('');
    try {
      const res = await apiFetch<{ androidApkUrl: string }>(
        '/api/principal/mobile-app-url',
        { method: 'PATCH', body: JSON.stringify({ androidApkUrl: apkUrl.trim() }) },
        token
      );
      setApkUrl(res.androidApkUrl);
      onApkUrlSaved?.(res.androidApkUrl);
      setUrlNotice(
        res.androidApkUrl
          ? 'تم حفظ رابط تطبيق الأندرويد — سيظهر زر التحميل الآن مباشرة في الصفحة الرئيسية لبوابة المدرسة.'
          : 'تم إخفاء زر تحميل التطبيق من بوابة المدرسة.'
      );
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'تعذر حفظ رابط التطبيق.');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleRequestUpgrade = async () => {
    setRequestBusy(true);
    setRequestError('');
    try {
      await apiFetch(
        '/api/principal/app-upgrade-request',
        { method: 'POST', body: JSON.stringify({ note: requestNote.trim() }) },
        token
      );
      setRequestSent(true);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'تعذر إرسال طلب الترقية.');
    } finally {
      setRequestBusy(false);
    }
  };

  if (!allowCustomMobileApp) {
    return (
      <div
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        dir="rtl"
      >
        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:p-10 items-center">
          {/* Upgrade Copy & Request CTA */}
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1 text-xs font-extrabold text-amber-800">
              <Lock className="h-3.5 w-3.5" />
              ميزة متقدمة — غير مفعلة في باقتك الحالية ({school.plan})
            </div>

            <h2 className="text-2xl font-black leading-snug text-slate-900 sm:text-3xl">
              احصل على تطبيق أندرويد مستقل باسم وشعار{' '}
              <span style={{ color: primary }}>{school.name}</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              تتيح الباقات العليا بناء تطبيق أندرويد APK رسمي يحمل هوية مدرستك، ليثبّته الطلاب وأولياء الأمور مباشرة من بوابتك الإلكترونية لمتابعة النتائج والواجبات والحضور وإشعارات واتساب بضغطة واحدة.
            </p>

            <ul className="space-y-2 text-sm text-slate-700">
              {[
                'أيقونة واسم مخصص باسم وشعار مدرستك على هواتف أولياء الأمور.',
                'زر تحميل مباشر ومميز في الصفحة الرئيسية لبوابة مدرستك المستقلة.',
                'متابعة فورية للدرجات، الحضور الذكي، والرسوم من التطبيق.',
              ].map((line) => (
                <li key={line} className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                  <span className="font-semibold">{line}</span>
                </li>
              ))}
            </ul>

            {requestSent ? (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                تم إرسال طلب ترقية الباقة إلى مالك المنصة بنجاح! سيتم التواصل معكم وتفعيل الميزة فوراً.
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <input
                  type="text"
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="ملاحظة إضافية لمالك المنصة (اختياري)..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:bg-white"
                />
                {requestError && (
                  <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                    {requestError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={requestBusy}
                  onClick={() => void handleRequestUpgrade()}
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-black text-white shadow-md transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  <Smartphone className="h-4 w-4" />
                  {requestBusy
                    ? 'جاري إرسال الطلب...'
                    : 'طلب ترقية الباقة للحصول على تطبيق خاص'}
                </button>
              </div>
            )}
          </div>

          {/* Live Branded Phone Mockup */}
          <div className="flex justify-center lg:col-span-5">
            <div className="relative w-[250px] rounded-[38px] border-[10px] border-slate-900 bg-slate-100 shadow-2xl overflow-hidden">
              <div className="mx-auto mt-2 h-4 w-24 rounded-full bg-slate-900" />
              <div
                className="mx-3 mt-3 rounded-2xl p-4 text-center text-white shadow-sm"
                style={{ backgroundColor: primary }}
              >
                {school.logoUrl ? (
                  <img
                    src={school.logoUrl}
                    alt={school.name}
                    className="mx-auto h-12 w-12 rounded-2xl border-2 border-white/60 object-cover"
                  />
                ) : (
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
                    <Smartphone className="h-6 w-6 text-white" />
                  </div>
                )}
                <div className="mt-2 text-xs font-black truncate">{school.name}</div>
                <div className="mt-0.5 text-[10px] text-white/80">تطبيق المدرسة الرسمي</div>
              </div>
              <div className="space-y-2 p-3">
                {['نتائج الاختبارات والشهادات', 'الحضور الذكي والغياب', 'الرسوم والأقساط (ر.ي)', 'الواجبات والفصول المباشرة'].map((item) => (
                  <div
                    key={item}
                    className="flex items-center justify-between rounded-xl bg-white px-3 py-2.5 text-[11px] font-bold text-slate-700 shadow-2xs"
                  >
                    <span>{item}</span>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: primary }} />
                  </div>
                ))}
              </div>
              <div className="px-3 pb-4">
                <div className="flex items-center justify-center gap-1 rounded-xl bg-slate-900 py-2 text-[10px] font-bold text-white opacity-60">
                  <Lock className="h-3 w-3" />
                  معاينة التطبيق المخصص
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      <form
        onSubmit={(e) => void handleSaveApkUrl(e)}
        className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
              <Download className="h-4 w-4 text-emerald-700" />
              رابط تحميل تطبيق {school.name} للأندرويد (يظهر في بوابة المدرسة)
            </h3>
            <p className="text-xs text-emerald-800 mt-0.5">
              بعد بناء التطبيق أو رفعه، الصق رابط التحميل المباشر ليظهر زر التحميل للطلاب وأولياء الأمور في الصفحة الرئيسية للمدرسة.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            dir="ltr"
            value={apkUrl}
            onChange={(e) => setApkUrl(e.target.value)}
            placeholder="https://example.com/downloads/school-app.apk"
            className="flex-1 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-sm text-right outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={savingUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingUrl ? 'جاري الحفظ...' : 'حفظ ونشر زر التحميل'}
          </button>
        </div>
        {urlNotice && (
          <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {urlNotice}
          </div>
        )}
        {urlError && <div className="text-xs font-bold text-rose-700">{urlError}</div>}
      </form>

      <SchoolApkBuilderPanel
        token={token}
        lockedToSingleSchool
        schools={[
          {
            id: school.id,
            name: school.name,
            subdomain: school.subdomain,
            primaryColor: primary,
            logoUrl: school.logoUrl,
          },
        ]}
        onAuthError={onAuthError}
      />
    </div>
  );
}
