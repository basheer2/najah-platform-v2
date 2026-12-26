import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Eye,
  LayoutGrid,
  Palette,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  IdCardBorderStyle,
  IdCardOrientation,
  IdCardPatternStyle,
  IdCardThemePreset,
  StudentIdCardTemplate,
  StudentRecord,
} from '../types';
import { buildStudentIdQrPayload } from '../utils/schoolUtilities';
import {
  DEFAULT_STUDENT_ID_CARD_TEMPLATE,
  ID_CARD_THEME_PRESETS,
  normalizeIdCardTemplate,
  resolveStudentCardPhoto,
} from '../utils/schoolOperationsV2';
import { useLocale } from '../contexts/LocaleContext';

function buildPatternStyle(pattern: IdCardPatternStyle, color: string): React.CSSProperties {
  if (pattern === 'dots') {
    return {
      backgroundImage: `radial-gradient(${color}18 1px, transparent 1px)`,
      backgroundSize: '12px 12px',
    };
  }
  if (pattern === 'grid') {
    return {
      backgroundImage: `linear-gradient(to right, ${color}12 1px, transparent 1px), linear-gradient(to bottom, ${color}12 1px, transparent 1px)`,
      backgroundSize: '16px 16px',
    };
  }
  if (pattern === 'diamond') {
    return {
      backgroundImage: `linear-gradient(135deg, ${color}0e 25%, transparent 25%), linear-gradient(225deg, ${color}0e 25%, transparent 25%)`,
      backgroundSize: '14px 14px',
    };
  }
  return {};
}

interface SingleStudentIdCardProps {
  student: StudentRecord;
  schoolName: string;
  schoolSubdomain?: string;
  academicYear?: string;
  schoolLogoUrl?: string;
  schoolPrimaryColor?: string;
  schoolAccentColor?: string;
  template?: Partial<StudentIdCardTemplate> | null;
  compact?: boolean;
  showPrintButton?: boolean;
}

export const SingleStudentIdCard: React.FC<SingleStudentIdCardProps> = ({
  student,
  schoolName,
  schoolSubdomain,
  academicYear = '2025 - 2026',
  schoolLogoUrl,
  schoolPrimaryColor = '#0F766E',
  schoolAccentColor = '#D97706',
  template: rawTemplate,
  compact = false,
  showPrintButton = false,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const tpl = useMemo(() => normalizeIdCardTemplate(rawTemplate), [rawTemplate]);
  const preset = ID_CARD_THEME_PRESETS[tpl.themePreset] || ID_CARD_THEME_PRESETS.emerald_teal;
  const primaryColor =
    tpl.themePreset === 'school_brand'
      ? tpl.customPrimaryColor || schoolPrimaryColor || preset.primary
      : preset.primary;
  const secondaryColor =
    tpl.themePreset === 'school_brand' ? primaryColor : preset.secondary;
  const accentColor =
    tpl.themePreset === 'school_brand'
      ? tpl.customAccentColor || schoolAccentColor || preset.accent
      : preset.accent;

  const isVertical = tpl.orientation === 'vertical';
  const radiusClass =
    tpl.cornerRadius === 'sharp'
      ? 'rounded-sm'
      : tpl.cornerRadius === 'soft'
        ? 'rounded-[22px]'
        : 'rounded-2xl';
  const borderClass =
    tpl.borderStyle === 'double'
      ? 'border-4 border-double'
      : tpl.borderStyle === 'minimal'
        ? 'border border-slate-200'
        : tpl.borderStyle === 'gradient'
          ? 'border-2'
          : 'border-2';

  const photoResolved = resolveStudentCardPhoto(student, tpl);

  const payload = buildStudentIdQrPayload({
    schoolSubdomain,
    schoolName,
    seatNumber: student.seatNumber,
    academicId: student.academicId,
    grade: student.grade,
  });

  useEffect(() => {
    if (!tpl.showQrCode) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#020617', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload, tpl.showQrCode]);

  const cardShellStyle: React.CSSProperties = {
    borderColor: tpl.borderStyle === 'minimal' ? undefined : `${primaryColor}66`,
    backgroundColor: '#FFFFFF',
    ...buildPatternStyle(tpl.patternStyle, primaryColor),
  };

  const renderPhotoFrame = (sizeClasses: string) => {
    if (!tpl.showStudentPhoto) return null;
    return (
      <div
        className={`${sizeClasses} shrink-0 overflow-hidden rounded-xl border-2 bg-white shadow-xs flex flex-col items-center justify-center`}
        style={{ borderColor: `${primaryColor}55` }}
      >
        {photoResolved.mode === 'photo' && photoResolved.src ? (
          <img
            src={photoResolved.src}
            alt={student.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
        ) : photoResolved.mode === 'crest_privacy' ? (
          <div
            className="w-full h-full flex flex-col items-center justify-center p-1.5 text-center"
            style={{ backgroundColor: `${primaryColor}10` }}
          >
            {schoolLogoUrl ? (
              <img
                src={schoolLogoUrl}
                alt={schoolName}
                className="w-9 h-9 object-contain opacity-90"
              />
            ) : (
              <span
                className="material-symbols-outlined text-[30px]"
                style={{ color: primaryColor }}
                aria-hidden="true"
              >
                shield_person
              </span>
            )}
            <span
              className="mt-1 text-[8px] font-bold leading-tight"
              style={{ color: primaryColor }}
            >
              {isEn ? 'Privacy Crest' : 'شعار المدرسة'}
            </span>
          </div>
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center text-slate-400"
            style={{ backgroundColor: `${primaryColor}08` }}
          >
            <User className="w-8 h-8" style={{ color: `${primaryColor}88` }} aria-hidden="true" />
            <span className="text-[8px] font-semibold mt-0.5 text-slate-500">
              {isEn ? 'Student' : 'صورة الطالب'}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderQrBox = (imgSize: string) => {
    if (!tpl.showQrCode) return null;
    return (
      <div className="flex flex-col items-center gap-0.5 shrink-0 p-1.5 rounded-lg border border-slate-300 bg-white shadow-2xs">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`${isEn ? 'QR Code for' : 'رمز QR للطالب'} ${student.name}`}
            className={`${imgSize} rounded-xs bg-white`}
          />
        ) : (
          <div className={`${imgSize} rounded-xs bg-slate-100 flex items-center justify-center`}>
            <QrCode className="w-6 h-6 text-slate-500" aria-hidden="true" />
          </div>
        )}
        <span className="text-[7px] font-extrabold text-slate-700 flex items-center gap-0.5 whitespace-nowrap">
          <ShieldCheck className="w-2.5 h-2.5 text-emerald-700" aria-hidden="true" />
          {isEn ? 'Gate QR' : 'مسح البوابة'}
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center gap-2 w-full">
      <article
        style={cardShellStyle}
        className={`break-inside-avoid ${radiusClass} ${borderClass} overflow-hidden shadow-md flex flex-col justify-between ${
          isVertical
            ? compact
              ? 'w-full max-w-[235px] min-h-[340px]'
              : 'w-full max-w-[260px] min-h-[370px]'
            : compact
              ? 'w-full max-w-[360px] min-h-[214px]'
              : 'w-full max-w-[420px] min-h-[236px]'
        }`}
      >
        {/* Executive Header Banner */}
        <div
          className="text-white px-3 py-2 flex items-center justify-between gap-2 relative"
          style={{
            background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 72%, ${accentColor} 100%)`,
          }}
        >
          {tpl.showSchoolLogoAndName ? (
            <div className="flex items-center gap-2 min-w-0">
              {schoolLogoUrl ? (
                <img
                  src={schoolLogoUrl}
                  alt={schoolName}
                  className="w-8 h-8 rounded-lg bg-white p-0.5 object-contain shrink-0 shadow-xs"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    school
                  </span>
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span className="text-[8px] text-white/85 font-semibold truncate">
                  {isEn ? 'Smart Student ID Card' : 'البطاقة المدرسية الذكية'}
                </span>
                <h3 className="text-[12px] font-black leading-tight truncate">{schoolName}</h3>
              </div>
            </div>
          ) : (
            <span className="text-[10px] font-bold">
              {isEn ? 'Student Identity Card' : 'بطاقة هوية طالب'}
            </span>
          )}
          {tpl.showAcademicYear && (
            <span className="px-1.5 py-0.5 rounded bg-black/25 border border-white/25 text-[8px] font-bold tabular-nums shrink-0 whitespace-nowrap">
              {academicYear}
            </span>
          )}
        </div>

        {/* Accent Bar */}
        <div className="h-[3px] w-full" style={{ backgroundColor: accentColor }} />

        {/* Body Content */}
        {isVertical ? (
          <div className="px-3 py-3 flex-1 flex flex-col items-center text-center gap-2">
            {renderPhotoFrame('w-20 h-24')}
            {tpl.showStudentName && (
              <div className="w-full">
                <span className="text-[8px] font-bold text-slate-500 block">
                  {isEn ? 'Student Name' : 'اسم الطالب'}
                </span>
                <div className="text-[13px] font-black text-slate-900 leading-tight truncate">
                  {student.name}
                </div>
              </div>
            )}
            <div className="w-full grid grid-cols-2 gap-1.5 bg-white/85 border border-slate-200/80 rounded-lg p-1.5 text-[10px]">
              {tpl.showSeatNumber && (
                <div>
                  <span className="text-[8px] text-slate-500 block">
                    {isEn ? 'Seat' : 'رقم الجلوس'}
                  </span>
                  <span className="font-black tabular-nums" style={{ color: primaryColor }}>
                    {student.seatNumber}
                  </span>
                </div>
              )}
              {tpl.showAcademicId && (
                <div>
                  <span className="text-[8px] text-slate-500 block">
                    {isEn ? 'ID Code' : 'الرقم الأكاديمي'}
                  </span>
                  <span className="font-bold text-slate-800 tabular-nums truncate block">
                    {student.academicId}
                  </span>
                </div>
              )}
              {tpl.showGradeAndSection && (
                <div className="col-span-2 border-t border-slate-100 pt-1">
                  <span className="text-[8px] text-slate-500 block">
                    {isEn ? 'Grade & Section' : 'الصف والشعبة'}
                  </span>
                  <span className="font-bold text-slate-800 text-[10px]">
                    {student.grade} — {student.classSection}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 w-full mt-auto">
              {renderQrBox('w-[64px] h-[64px]')}
              {tpl.showPrincipalStamp && (
                <div className="flex flex-col items-center justify-center px-1.5 py-1 rounded-lg border border-dashed border-slate-300 bg-white/90 max-w-[96px]">
                  {tpl.principalSignatureUrl ? (
                    <img
                      src={tpl.principalSignatureUrl}
                      alt={tpl.principalStampLabel}
                      className="h-7 max-w-[78px] object-contain"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-[7px] font-black"
                      style={{ borderColor: accentColor, color: primaryColor }}
                    >
                      ختم
                    </div>
                  )}
                  <span className="text-[7px] font-bold text-slate-600 truncate max-w-full mt-0.5">
                    {tpl.principalStampLabel}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="px-3 py-2.5 flex-1 flex items-center gap-2.5 justify-between">
            {renderPhotoFrame('w-[68px] h-[84px]')}

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              {tpl.showStudentName && (
                <div>
                  <span className="text-[8px] font-bold text-slate-500 block leading-none">
                    {isEn ? 'Student Full Name' : 'الاسم الرباعي للطالب'}
                  </span>
                  <div className="text-[13px] font-black text-slate-900 leading-snug truncate">
                    {student.name}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-x-2 gap-y-1 bg-white/85 rounded-lg border border-slate-200/70 px-2 py-1">
                {tpl.showSeatNumber && (
                  <div>
                    <span className="text-[8px] text-slate-500 block leading-none">
                      {isEn ? 'Seat No.' : 'رقم الجلوس'}
                    </span>
                    <span
                      className="text-[11px] font-black tabular-nums"
                      style={{ color: primaryColor }}
                    >
                      {student.seatNumber}
                    </span>
                  </div>
                )}
                {tpl.showAcademicId && (
                  <div>
                    <span className="text-[8px] text-slate-500 block leading-none">
                      {isEn ? 'Student ID' : 'الرقم الأكاديمي'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 tabular-nums truncate block">
                      {student.academicId}
                    </span>
                  </div>
                )}
                {tpl.showGradeAndSection && (
                  <div className="col-span-2">
                    <span className="text-[8px] text-slate-500 block leading-none">
                      {isEn ? 'Grade & Section' : 'الصف والشعبة'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 truncate block">
                      {student.grade} — {isEn ? 'Sec.' : 'شعبة'} ({student.classSection})
                    </span>
                  </div>
                )}
              </div>

              {tpl.showPrincipalStamp && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  {tpl.principalSignatureUrl ? (
                    <img
                      src={tpl.principalSignatureUrl}
                      alt={tpl.principalStampLabel}
                      className="h-5 max-w-[70px] object-contain"
                    />
                  ) : (
                    <span
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full border text-[7px] font-black"
                      style={{ borderColor: accentColor, color: primaryColor }}
                    >
                      {isEn ? 'OFFICIAL STAMP' : 'معتمدة رسمياً'}
                    </span>
                  )}
                  <span className="text-[8px] font-bold text-slate-600 truncate">
                    {tpl.principalStampLabel}
                  </span>
                </div>
              )}
            </div>

            {renderQrBox('w-[68px] h-[68px]')}
          </div>
        )}

        {/* Executive Footer Strip */}
        <div
          className="border-t px-3 py-1.5 flex items-center justify-between gap-2 text-[8.5px]"
          style={{
            backgroundColor: preset.surfaceBg,
            borderColor: `${primaryColor}25`,
            color: '#334155',
          }}
        >
          <span className="truncate font-semibold">
            {tpl.showGuardianPhone
              ? `${isEn ? 'Guardian:' : 'ولي الأمر:'} ${student.guardian?.phone || '—'}`
              : tpl.footerNotice}
          </span>
          <span className="font-black shrink-0" style={{ color: primaryColor }} dir="ltr">
            {schoolSubdomain || 'najah-edu'}
          </span>
        </div>
        {tpl.showGuardianPhone && tpl.footerNotice && (
          <div
            className="text-[7.5px] font-semibold text-center px-2 py-0.5 text-white truncate"
            style={{ backgroundColor: primaryColor }}
          >
            {tpl.footerNotice}
          </div>
        )}
      </article>

      {showPrintButton && (
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-95 cursor-pointer"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>{isEn ? 'Print ID Card' : 'طباعة البطاقة الذكية'}</span>
        </button>
      )}
    </div>
  );
};

interface StudentIdCardDirectoryProps {
  students: StudentRecord[];
  schoolName: string;
  schoolSubdomain?: string;
  academicYear?: string;
  schoolLogoUrl?: string;
  schoolPrimaryColor?: string;
  schoolAccentColor?: string;
  token?: string;
  template?: Partial<StudentIdCardTemplate> | null;
  onTemplateSaved?: (saved: StudentIdCardTemplate) => void;
}

export const StudentIdCardDirectory: React.FC<StudentIdCardDirectoryProps> = ({
  students,
  schoolName,
  schoolSubdomain,
  academicYear,
  schoolLogoUrl,
  schoolPrimaryColor = '#0F766E',
  schoolAccentColor = '#D97706',
  token,
  template: initialTemplate,
  onTemplateSaved,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';
  const [gradeFilter, setGradeFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [customizerOpen, setCustomizerOpen] = useState(true);
  const [draft, setDraft] = useState<StudentIdCardTemplate>(() =>
    normalizeIdCardTemplate(initialTemplate)
  );
  const [savingTpl, setSavingTpl] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [batchPrintMode, setBatchPrintMode] = useState(false);

  useEffect(() => {
    if (initialTemplate) {
      setDraft(normalizeIdCardTemplate(initialTemplate));
    }
  }, [initialTemplate]);

  const grades = Array.from(new Set(students.map((s) => s.grade)));
  const sections = Array.from(
    new Set(
      students
        .filter((s) => gradeFilter === 'all' || s.grade === gradeFilter)
        .map((s) => s.classSection)
    )
  );

  const filtered = students.filter((s) => {
    if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
    if (sectionFilter !== 'all' && s.classSection !== sectionFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.seatNumber.toLowerCase().includes(q) ||
        s.academicId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const previewStudent = filtered[0] || students[0];

  const handleSaveTemplate = async () => {
    if (!token) return;
    setSavingTpl(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      const res = await apiFetch<{ studentIdCardTemplate: StudentIdCardTemplate }>(
        '/api/principal/id-card-template',
        {
          method: 'PATCH',
          body: JSON.stringify({ template: draft }),
        },
        token
      );
      const saved = normalizeIdCardTemplate(res.studentIdCardTemplate);
      setDraft(saved);
      onTemplateSaved?.(saved);
      setSaveMsg('تم حفظ قالب البطاقة الذكية وتعميمه فوراً على لوحات الطلاب وأولياء الأمور.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'تعذر حفظ قالب البطاقة.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, principalSignatureUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const triggerBatchPrint = () => {
    setBatchPrintMode(true);
    window.setTimeout(() => {
      window.print();
      setBatchPrintMode(false);
    }, 120);
  };

  const toggleField = (
    key:
      | 'showSchoolLogoAndName'
      | 'showStudentPhoto'
      | 'femalePhotoPrivacyEmblem'
      | 'showStudentName'
      | 'showGradeAndSection'
      | 'showSeatNumber'
      | 'showAcademicId'
      | 'showAcademicYear'
      | 'showGuardianPhone'
      | 'showQrCode'
      | 'showPrincipalStamp',
    label: string
  ) => (
    <label
      key={key}
      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer hover:bg-slate-100"
    >
      <span>{label}</span>
      <input
        type="checkbox"
        checked={Boolean(draft[key])}
        onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.checked }))}
        className="w-4 h-4 accent-light-primary rounded"
      />
    </label>
  );

  return (
    <section className="flex flex-col gap-5 id-card-print-area" dir="rtl">
      {/* Top Toolbar */}
      <div className="no-print bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface flex items-center gap-2">
              <QrCode className="w-5 h-5 text-light-primary" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Smart Student ID Cards & Template Studio'
                  : 'استوديو البطاقة المدرسية الذكية والطباعة الجماعية'}
              </span>
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              تضمين تلقائي لصورة الطالب مع خصوصية الطالبات، وتخصيص كامل للتصميم والحقول، وطباعة شبكة A4 (8–10 بطاقات بالصفحة).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container-low font-label text-label-sm cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>{customizerOpen ? 'إخفاء المصمم' : 'تخصيص قالب البطاقة'}</span>
            </button>
            <button
              type="button"
              onClick={triggerBatchPrint}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-md cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>طباعة بطاقات صف كامل (Batch A4 Print)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute top-1/2 -translate-y-1/2 start-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الطالب أو رقم الجلوس أو الأكاديمي..."
              className="w-full ps-9 pe-3 py-2.5 min-h-[42px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>
          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value);
              setSectionFilter('all');
            }}
            aria-label="تصفية حسب الصف"
            className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-sm"
          >
            <option value="all">جميع الصفوف الدراسية</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label="تصفية حسب الشعبة"
            className="w-full px-3 py-2.5 min-h-[42px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-sm"
          >
            <option value="all">جميع الشعب</option>
            {sections.map((sec) => (
              <option key={sec} value={sec}>
                شعبة ({sec})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Visual Template Customizer Studio */}
      {customizerOpen && (
        <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Palette className="w-5 h-5 text-light-primary" />
                <h3 className="font-title text-title-md text-slate-900">
                  تخصيص تصميم وبيانات قالب البطاقة الذكية
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft({ ...DEFAULT_STUDENT_ID_CARD_TEMPLATE })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  استعادة الافتراضي
                </button>
                {token && (
                  <button
                    type="button"
                    disabled={savingTpl}
                    onClick={() => void handleSaveTemplate()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingTpl ? 'جاري الحفظ...' : 'حفظ وتعميم القالب'}
                  </button>
                )}
              </div>
            </div>

            {saveMsg && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {saveMsg}
              </div>
            )}
            {saveErr && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
                {saveErr}
              </div>
            )}

            {/* Layout, Border, Radius, Pattern */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>اتجاه البطاقة</span>
                <select
                  value={draft.orientation}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, orientation: e.target.value as IdCardOrientation }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                >
                  <option value="horizontal">أفقي — CR80 Standard</option>
                  <option value="vertical">عمودي (Portrait)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>زوايا البطاقة</span>
                <select
                  value={draft.cornerRadius}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      cornerRadius: e.target.value as StudentIdCardTemplate['cornerRadius'],
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                >
                  <option value="rounded">متوسطة مستديرة</option>
                  <option value="soft">ناعمة فاخرة</option>
                  <option value="sharp">حادة كلاسيكية</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>نمط الإطار</span>
                <select
                  value={draft.borderStyle}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, borderStyle: e.target.value as IdCardBorderStyle }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                >
                  <option value="solid">خط متصل أنيق</option>
                  <option value="double">إطار رسمي مزدوج</option>
                  <option value="gradient">تأثير ملون</option>
                  <option value="minimal">بسيط وخفيف</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>خلفية هندسية</span>
                <select
                  value={draft.patternStyle}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, patternStyle: e.target.value as IdCardPatternStyle }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                >
                  <option value="dots">نقاط دقيقة</option>
                  <option value="grid">شبكة هندسية</option>
                  <option value="diamond">زخرفة معينية</option>
                  <option value="none">سادة بدون نقش</option>
                </select>
              </label>
            </div>

            {/* 4 Executive Theme Presets */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                اختر ثيم الألوان التنفيذي:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(ID_CARD_THEME_PRESETS) as IdCardThemePreset[]).map((key) => {
                  const preset = ID_CARD_THEME_PRESETS[key];
                  const active = draft.themePreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, themePreset: key }))}
                      className={`p-2 rounded-xl border text-right transition cursor-pointer ${
                        active
                          ? 'border-slate-900 ring-2 ring-slate-900/15 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1 mb-1.5">
                        <span
                          className="w-5 h-3 rounded-xs"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <span
                          className="w-3 h-3 rounded-xs"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </div>
                      <div className="text-[10.5px] font-bold text-slate-800 leading-tight">
                        {preset.labelAr}
                      </div>
                    </button>
                  );
                })}
              </div>
              {draft.themePreset === 'school_brand' && (
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span>اللون الأساسي:</span>
                    <input
                      type="color"
                      value={draft.customPrimaryColor || schoolPrimaryColor}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, customPrimaryColor: e.target.value }))
                      }
                      className="w-8 h-8 rounded cursor-pointer border border-slate-300"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span>اللون المساند:</span>
                    <input
                      type="color"
                      value={draft.customAccentColor || schoolAccentColor}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, customAccentColor: e.target.value }))
                      }
                      className="w-8 h-8 rounded cursor-pointer border border-slate-300"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Toggleable Fields */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-light-primary" />
                إظهار / إخفاء الحقول والعناصر على البطاقة:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {toggleField('showSchoolLogoAndName', 'شعار واسم المدرسة')}
                {toggleField('showStudentPhoto', 'إطار صورة الطالب')}
                {toggleField('femalePhotoPrivacyEmblem', 'خصوصية الطالبات (شعار بدل الصورة)')}
                {toggleField('showStudentName', 'اسم الطالب الرباعي')}
                {toggleField('showGradeAndSection', 'الصف والشعبة')}
                {toggleField('showSeatNumber', 'رقم الجلوس')}
                {toggleField('showAcademicId', 'الرقم الأكاديمي')}
                {toggleField('showAcademicYear', 'العام الدراسي')}
                {toggleField('showGuardianPhone', 'هاتف ولي الأمر')}
                {toggleField('showQrCode', 'رمز QR عالي التباين')}
                {toggleField('showPrincipalStamp', 'توقيع وختم المدير')}
              </div>
            </div>

            {/* Stamp label, signature upload, footer notice */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>نص الختم / الاعتماد</span>
                <input
                  type="text"
                  value={draft.principalStampLabel}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, principalStampLabel: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>رفع صورة التوقيع / الختم (اختياري)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSignatureUpload}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px]"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-bold text-slate-700">
                <span>عبارة التذييل المخصصة</span>
                <input
                  type="text"
                  value={draft.footerNotice}
                  onChange={(e) => setDraft((p) => ({ ...p, footerNotice: e.target.value }))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </label>
            </div>
          </div>

          {/* Instant Live Preview Panel */}
          <div className="xl:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-4 gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <LayoutGrid className="w-4 h-4 text-light-primary" />
              معاينة مباشرة للتصميم ({draft.orientation === 'horizontal' ? 'أفقي CR80' : 'عمودي'})
            </span>
            {previewStudent ? (
              <SingleStudentIdCard
                student={previewStudent}
                schoolName={schoolName}
                schoolSubdomain={schoolSubdomain}
                academicYear={academicYear}
                schoolLogoUrl={schoolLogoUrl}
                schoolPrimaryColor={schoolPrimaryColor}
                schoolAccentColor={schoolAccentColor}
                template={draft}
                showPrintButton
              />
            ) : (
              <p className="text-xs text-slate-500">لا يوجد طلاب للمعاينة.</p>
            )}
          </div>
        </div>
      )}

      {/* Batch Printable A4 Grid (8–10 cards per page with dashed cut lines) */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center font-body text-body-md text-light-on-surface-variant">
          لا يوجد طلاب مطابقون لمعايير البحث الحالية.
        </div>
      ) : (
        <div
          className={`id-card-batch-grid grid grid-cols-1 md:grid-cols-2 gap-4 justify-items-center ${
            draft.orientation === 'vertical' ? 'is-vertical md:grid-cols-3' : ''
          } ${batchPrintMode ? 'is-printing' : ''}`}
        >
          {filtered.map((student) => (
            <div key={student.seatNumber} className="id-card-cut-cell w-full flex justify-center">
              <SingleStudentIdCard
                student={student}
                schoolName={schoolName}
                schoolSubdomain={schoolSubdomain}
                academicYear={academicYear}
                schoolLogoUrl={schoolLogoUrl}
                schoolPrimaryColor={schoolPrimaryColor}
                schoolAccentColor={schoolAccentColor}
                template={draft}
                compact
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
