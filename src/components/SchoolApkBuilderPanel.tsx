import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import { emitSaveFeedback } from '../utils/feedbackBus';
import {
  normalizePrimaryColor,
  sanitizeSchoolSlug,
  type ApkBuildStatusState,
} from '../utils/apkBuilderUtils';

export interface ApkBuilderSchoolOption {
  id: string;
  name: string;
  subdomain: string;
  primaryColor?: string;
  logoUrl?: string;
}

export interface SchoolApkBuilderPanelProps {
  token: string;
  schools: ApkBuilderSchoolOption[];
  lockedToSingleSchool?: boolean;
  onAuthError?: (status: number, message: string) => void;
}

interface BuildTriggerResponse {
  ok: boolean;
  runId: string | null;
  status: ApkBuildStatusState;
  progressPct: number;
  labelAr: string;
  htmlUrl?: string | null;
}

interface BuildStatusResponse {
  runId: string;
  status: ApkBuildStatusState;
  progressPct: number;
  labelAr: string;
  artifactId?: string | null;
  artifactName?: string | null;
  downloadUrl?: string | null;
  htmlUrl?: string | null;
}

const BRAND_PRESETS = ['#0F766E', '#0D9488', '#0284C7', '#1D4ED8', '#7C3AED', '#B45309'];

export const SchoolApkBuilderPanel: React.FC<SchoolApkBuilderPanelProps> = ({
  token,
  schools,
  lockedToSingleSchool = false,
  onAuthError,
}) => {
  const defaultSchool = schools[0] || {
    id: 'default-school',
    name: 'مدرسة النور النموذجية',
    subdomain: 'alnoor.najah-edu.sa',
    primaryColor: '#0F766E',
    logoUrl: '',
  };

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(defaultSchool.id);
  const [customName, setCustomName] = useState<string>(defaultSchool.name);
  const [customSlug, setCustomSlug] = useState<string>(
    sanitizeSchoolSlug(defaultSchool.subdomain) || 'school'
  );
  const [primaryColor, setPrimaryColor] = useState<string>(
    normalizePrimaryColor(defaultSchool.primaryColor, '#0F766E')
  );
  const [logoUrl, setLogoUrl] = useState<string>(defaultSchool.logoUrl || '');

  const [isTriggering, setIsTriggering] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [buildState, setBuildState] = useState<ApkBuildStatusState | 'idle'>('idle');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [artifactName, setArtifactName] = useState<string | null>(null);
  const [htmlUrl, setHtmlUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [missingTokenWarning, setMissingTokenWarning] = useState<boolean>(false);

  const pollTimerRef = useRef<number | null>(null);

  const activeSchool = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) || defaultSchool,
    [schools, selectedSchoolId, defaultSchool]
  );

  useEffect(() => {
    setCustomName(activeSchool.name);
    setCustomSlug(sanitizeSchoolSlug(activeSchool.subdomain) || 'school');
    setPrimaryColor(normalizePrimaryColor(activeSchool.primaryColor, '#0F766E'));
    setLogoUrl(activeSchool.logoUrl || '');
  }, [activeSchool.id, activeSchool.name, activeSchool.subdomain, activeSchool.primaryColor, activeSchool.logoUrl]);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const pollBuildStatus = async (targetRunId: string) => {
    try {
      const res = await apiFetch<BuildStatusResponse>(
        `/api/apps/build-status/${encodeURIComponent(targetRunId)}`,
        {},
        token
      );
      setBuildState(res.status);
      setProgressPct(res.progressPct);
      setStatusLabel(res.labelAr);
      if (res.htmlUrl) setHtmlUrl(res.htmlUrl);
      if (res.downloadUrl) setDownloadUrl(res.downloadUrl);
      if (res.artifactName) setArtifactName(res.artifactName);

      if (res.status === 'completed' || res.status === 'failed') {
        stopPolling();
        if (res.status === 'completed') {
          emitSaveFeedback('success', 'اكتمل بناء تطبيق الأندرويد (APK) وأصبح جاهزاً للتحميل!');
        } else {
          setErrorMsg(res.labelAr);
          emitSaveFeedback('error', res.labelAr);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && onAuthError) {
        stopPolling();
        onAuthError(err.status, err.message);
        return;
      }
      // Keep polling gently for transient hiccups
      setErrorMsg(err instanceof Error ? err.message : 'تعذر فحص حالة البناء حالياً.');
    }
  };

  const handleStartBuild = async () => {
    stopPolling();
    setErrorMsg('');
    setMissingTokenWarning(false);
    setDownloadUrl(null);
    setArtifactName(null);
    setHtmlUrl(null);
    setRunId(null);

    const safeSlug = sanitizeSchoolSlug(customSlug);
    if (!safeSlug) {
      setErrorMsg('المعرّف المختصر يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط (مثل: alnoor).');
      return;
    }

    setIsTriggering(true);
    setBuildState('queued');
    setProgressPct(12);
    setStatusLabel('جاري تجميع وبناء حزمة الأندرويد الخاصة بالمدرسة...');

    try {
      const res = await apiFetch<BuildTriggerResponse>(
        '/api/apps/build-school-apk',
        {
          method: 'POST',
          body: JSON.stringify({
            schoolId: activeSchool.id,
            schoolName: customName.trim(),
            schoolSlug: safeSlug,
            primaryColor: normalizePrimaryColor(primaryColor, '#0F766E'),
            logoUrl: logoUrl.trim().startsWith('data:') ? '' : logoUrl.trim(),
          }),
        },
        token
      );

      setBuildState(res.status);
      setProgressPct(res.progressPct);
      setStatusLabel(res.labelAr);
      if (res.htmlUrl) setHtmlUrl(res.htmlUrl);

      if (res.runId) {
        setRunId(res.runId);
        pollTimerRef.current = window.setInterval(() => {
          void pollBuildStatus(res.runId!);
        }, 5000);
      }
      emitSaveFeedback('success', 'تم إرسال طلب بناء تطبيق الأندرويد إلى السحابة.');
    } catch (err) {
      setBuildState('idle');
      setProgressPct(0);
      if (err instanceof ApiError) {
        if (err.status === 401 && onAuthError) {
          onAuthError(err.status, err.message);
          return;
        }
        if (err.status === 503) {
          setMissingTokenWarning(true);
        }
        setErrorMsg(err.message);
        emitSaveFeedback('error', err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'تعذر إطلاق بناء التطبيق السحابي.';
        setErrorMsg(msg);
        emitSaveFeedback('error', msg);
      }
    } finally {
      setIsTriggering(false);
    }
  };

  const handleDownloadApk = async () => {
    if (!downloadUrl) return;
    setIsDownloading(true);
    setErrorMsg('');
    try {
      const res = await fetch(downloadUrl, {
        headers: token && token !== '__cookie_session__' ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('تعذر تحميل حزمة التطبيق من الخادم.');
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `najah-${sanitizeSchoolSlug(customSlug) || 'school'}-apk.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      emitSaveFeedback('success', 'بدأ تحميل ملف تطبيق الأندرويد بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'فشل تنزيل ملف التطبيق.');
    } finally {
      setIsDownloading(false);
    }
  };

  const safeColor = normalizePrimaryColor(primaryColor, '#0F766E');
  const safeSlugPreview = sanitizeSchoolSlug(customSlug) || 'school';
  const isBuilding = buildState === 'queued' || buildState === 'in_progress' || isTriggering;

  return (
    <section
      className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col gap-6"
      dir="rtl"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ backgroundColor: safeColor }}
          >
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-headline text-lg sm:text-xl font-bold text-slate-900">
              إصدار وتحميل تطبيق الأندرويد (APK) للمدرسة
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              أنشئ تطبيق أندرويد مخصصاً باسم المدرسة وشعارها وألوانها عبر البناء السحابي المباشر دون مغادرة لوحة التحكم.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-semibold whitespace-nowrap self-start sm:self-center">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>حزمة موثّقة ومربوطة ببوابة المدرسة</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form & Build Controls */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {!lockedToSingleSchool && schools.length > 1 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-700">اختر المدرسة المستهدفة</span>
              <select
                value={selectedSchoolId}
                onChange={(e) => {
                  stopPolling();
                  setBuildState('idle');
                  setDownloadUrl(null);
                  setErrorMsg('');
                  setSelectedSchoolId(e.target.value);
                }}
                disabled={isBuilding}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.subdomain})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-700">اسم التطبيق على هاتف الطالب</span>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                disabled={isBuilding}
                maxLength={80}
                placeholder="مدرسة النور النموذجية"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-700">المعرّف المختصر (App Slug)</span>
              <input
                type="text"
                dir="ltr"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                disabled={isBuilding}
                maxLength={40}
                placeholder="alnoor"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 text-left"
              />
              <span className="text-[11px] text-slate-500 font-mono" dir="ltr">
                com.najah.school.{safeSlugPreview.replace(/-/g, '_')}
              </span>
            </label>
          </div>

          {/* Primary Color Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              <span>اللون الأساسي لهوية التطبيق</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {BRAND_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  disabled={isBuilding}
                  onClick={() => setPrimaryColor(hex)}
                  aria-label={`اختيار اللون ${hex}`}
                  className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer ${
                    safeColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-slate-900 scale-110'
                      : 'border-white shadow-xs hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={safeColor}
                disabled={isBuilding}
                onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                className="w-9 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                aria-label="اختيار لون مخصص"
              />
              <span className="text-xs font-mono text-slate-600 tabular-nums" dir="ltr">
                {safeColor}
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-slate-700">رابط شعار المدرسة (اختياري — PNG/JPG)</span>
            <input
              type="url"
              dir="ltr"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              disabled={isBuilding}
              placeholder="https://example.com/school-logo.png"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 text-left"
            />
          </label>

          {/* Build URL preview */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex flex-col gap-1 text-xs text-slate-600">
            <span className="font-semibold text-slate-700">الرابط المربوط داخل التطبيق:</span>
            <code className="font-mono text-[12px] text-teal-800 break-all" dir="ltr">
              https://schools1.ai.studio/?school={safeSlugPreview}
            </code>
          </div>

          {/* Alerts / Warnings */}
          {missingTokenWarning && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1">
                <span className="font-bold">يلزم تفعيل مفتاح الربط السحابي (GITHUB_TOKEN)</span>
                <span>
                  أضف متغير البيئة <code className="font-mono bg-amber-100 px-1 rounded">GITHUB_TOKEN</code> بصلاحية{' '}
                  <code className="font-mono bg-amber-100 px-1 rounded">workflow</code> ضمن إعدادات الأسرار في الخادم لتشغيل البناء الفعلي.
                </span>
              </div>
            </div>
          )}

          {errorMsg && !missingTokenWarning && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Live Progress Card */}
          {buildState !== 'idle' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-bold text-slate-800 inline-flex items-center gap-2">
                  {buildState === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : buildState === 'failed' ? (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-teal-600 animate-spin shrink-0" />
                  )}
                  <span>{statusLabel || 'جاري تجميع وبناء حزمة الأندرويد الخاصة بالمدرسة...'}</span>
                </span>
                <span className="font-mono text-xs font-bold text-slate-600 tabular-nums shrink-0">
                  {progressPct}%
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    buildState === 'completed'
                      ? 'bg-emerald-600'
                      : buildState === 'failed'
                        ? 'bg-rose-500'
                        : 'bg-teal-600 animate-pulse'
                  }`}
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>{runId ? `رقم العملية: #${runId}` : 'قيد الانتظار على خادم البناء السحابي'}</span>
                <div className="flex items-center gap-3">
                  {runId && isBuilding && (
                    <button
                      type="button"
                      onClick={() => void pollBuildStatus(runId)}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>تحديث الحالة</span>
                    </button>
                  )}
                  {htmlUrl && (
                    <a
                      href={htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <span>عرض السجل</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleStartBuild()}
              disabled={isBuilding || !customName.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white text-sm font-bold shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
              style={{ backgroundColor: safeColor }}
            >
              {isBuilding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {isBuilding
                  ? 'جاري تجميع وبناء حزمة الأندرويد الخاصة بالمدرسة...'
                  : 'بدء بناء ملف التطبيق (APK) الآن'}
              </span>
            </button>

            {buildState === 'completed' && downloadUrl && (
              <button
                type="button"
                onClick={() => void handleDownloadApk()}
                disabled={isDownloading}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>تحميل ملف APK جاهز للتثبيت</span>
                {artifactName && <span className="text-[11px] opacity-90">({artifactName})</span>}
              </button>
            )}
          </div>
        </div>

        {/* Live Phone Mockup Preview */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
          <div className="w-[268px] rounded-[36px] bg-slate-900 p-2.5 shadow-[0_24px_50px_-20px_rgba(15,23,42,0.45)] ring-1 ring-slate-700">
            {/* Notch */}
            <div className="w-24 h-4 bg-slate-900 rounded-b-xl mx-auto -mb-2 relative z-10 flex items-center justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-700" />
            </div>

            {/* Screen */}
            <div className="rounded-[28px] bg-slate-50 overflow-hidden flex flex-col min-h-[430px]">
              {/* Android Status Bar */}
              <div
                className="px-4 pt-3 pb-2 text-white flex items-center justify-between text-[10px] font-mono"
                style={{ backgroundColor: safeColor }}
              >
                <span>09:41</span>
                <span>5G · 98%</span>
              </div>

              {/* School App Header */}
              <div
                className="px-4 pb-5 pt-2 text-white flex flex-col items-center text-center gap-2"
                style={{ backgroundColor: safeColor }}
              >
                <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center overflow-hidden shadow-xs">
                  {logoUrl && !logoUrl.startsWith('javascript:') ? (
                    <img
                      src={logoUrl}
                      alt={customName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <Smartphone className="w-7 h-7 text-white" />
                  )}
                </div>
                <div className="font-bold text-sm leading-snug line-clamp-2">
                  {customName.trim() || 'اسم المدرسة'}
                </div>
                <span className="text-[10px] bg-white/20 px-2.5 py-0.5 rounded-full">
                  تطبيق المدرسة الرسمي
                </span>
              </div>

              {/* Simulated App Cards */}
              <div className="p-3.5 flex flex-col gap-2.5 flex-1">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'نتائج الطلاب', icon: 'grade' },
                    { label: 'التحضير الذكي', icon: 'qr_code_2' },
                    { label: 'الحصص المباشرة', icon: 'video_camera_front' },
                    { label: 'إشعارات ولي الأمر', icon: 'notifications' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl bg-white border border-slate-200/80 p-2.5 flex flex-col items-center gap-1.5 text-center shadow-2xs"
                    >
                      <span
                        className="material-symbols-outlined text-lg"
                        style={{ color: safeColor }}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span className="text-[10px] font-bold text-slate-700 leading-tight">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-white border border-slate-200/80 p-3 flex flex-col gap-1.5 mt-1">
                  <div className="h-2.5 w-2/3 rounded bg-slate-200" />
                  <div className="h-2 w-full rounded bg-slate-100" />
                  <div className="h-2 w-4/5 rounded bg-slate-100" />
                </div>

                <div
                  className="mt-auto rounded-xl py-2.5 text-center text-white text-xs font-bold"
                  style={{ backgroundColor: safeColor }}
                >
                  تسجيل الدخول للبوابة
                </div>
              </div>
            </div>
          </div>
          <span className="text-xs text-slate-500 mt-3 font-medium">
            معاينة حيّة لشاشة تطبيق الأندرويد المخصص
          </span>
        </div>
      </div>
    </section>
  );
};
