import { useMemo, useRef, useState } from 'react';
import {
  Award,
  Download,
  HeartHandshake,
  Printer,
  Share2,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { DailyDiaryEntry, StudentRecord } from '../types';
import {
  nominateStudentsForCertificates,
  type CertificateNominee,
} from '../utils/schoolOperationsV2';

interface AppreciationCertificatesModalProps {
  open: boolean;
  onClose: () => void;
  schoolName: string;
  schoolLogoUrl?: string;
  principalName?: string;
  activeAcademicYear: string;
  students: StudentRecord[];
  diaryEntries: DailyDiaryEntry[];
  initialCategory?: 'academic' | 'behavior' | 'manual';
}

export function AppreciationCertificatesModal({
  open,
  onClose,
  schoolName,
  schoolLogoUrl,
  principalName = 'مدير المدرسة',
  activeAcademicYear,
  students,
  diaryEntries,
  initialCategory = 'academic',
}: AppreciationCertificatesModalProps) {
  const [category, setCategory] = useState<'academic' | 'behavior' | 'manual'>(initialCategory);
  const [selectedSeat, setSelectedSeat] = useState<string>('');
  const [customTitle, setCustomTitle] = useState('شهادة شكر وتقدير وتفوق');
  const [customReason, setCustomReason] = useState('');
  const [exporting, setExporting] = useState(false);
  const certRef = useRef<HTMLDivElement | null>(null);

  const nominations = useMemo(
    () => nominateStudentsForCertificates({ students, diaryEntries, limitPerCategory: 10 }),
    [students, diaryEntries]
  );

  const activeNominee: CertificateNominee | null = useMemo(() => {
    if (category === 'academic') {
      return (
        nominations.topAcademic.find((n) => n.seatNumber === selectedSeat) ||
        nominations.topAcademic[0] ||
        null
      );
    }
    if (category === 'behavior') {
      return (
        nominations.topBehavior.find((n) => n.seatNumber === selectedSeat) ||
        nominations.topBehavior[0] ||
        null
      );
    }
    const student = students.find((s) => s.seatNumber === selectedSeat) || students[0];
    if (!student) return null;
    return {
      seatNumber: student.seatNumber,
      studentName: student.name,
      grade: student.grade,
      academicYear: student.academicYear || activeAcademicYear,
      category: 'academic',
      badgeLabel: 'تكريم خاص',
      reasonText:
        customReason.trim() ||
        `تقديراً لجهوده المتميزة وانضباطه وحرصه الدائم على التفوق والتميز خلال العام الدراسي ${
          student.academicYear || activeAcademicYear
        }.`,
      metricScore: 100,
    };
  }, [category, nominations, selectedSeat, students, activeAcademicYear, customReason]);

  if (!open) return null;

  const displayedReason = customReason.trim() || activeNominee?.reasonText || '';

  const renderCertificateCanvas = async (): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1130;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Cream parchment luxury backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 1600, 1130);
    bgGrad.addColorStop(0, '#fffdf5');
    bgGrad.addColorStop(0.5, '#fef9e7');
    bgGrad.addColorStop(1, '#fffaf0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1600, 1130);

    // Outer ornate gold border
    ctx.strokeStyle = '#b4831f';
    ctx.lineWidth = 22;
    ctx.strokeRect(44, 44, 1512, 1042);

    ctx.strokeStyle = '#e5c158';
    ctx.lineWidth = 6;
    ctx.strokeRect(72, 72, 1456, 986);

    ctx.strokeStyle = '#926612';
    ctx.lineWidth = 2;
    ctx.strokeRect(86, 86, 1428, 958);

    // Corner gold ornaments
    const corners = [
      [110, 110],
      [1490, 110],
      [110, 1020],
      [1490, 1020],
    ];
    ctx.fillStyle = '#c5962c';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.direction = 'rtl';

    // School Name
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 42px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(schoolName, 800, 195);

    ctx.fillStyle = '#926612';
    ctx.font = 'bold 26px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(`العام الدراسي: ${activeNominee?.academicYear || activeAcademicYear}`, 800, 245);

    // Divider
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(520, 280);
    ctx.lineTo(1080, 280);
    ctx.stroke();

    // Main title
    ctx.fillStyle = '#8a5a08';
    ctx.font = 'bold 74px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(customTitle || 'شهادة شكر وتقدير وتفوق', 800, 385);

    ctx.fillStyle = '#334155';
    ctx.font = '600 32px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText('تتشرف إدارة المدرسة بمنح هذه الشهادة للطالب/ـة المتميز/ـة', 800, 465);

    // Student Name
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 68px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(activeNominee?.studentName || 'اسم الطالب', 800, 565);

    // Grade Badge
    ctx.fillStyle = '#b4831f';
    ctx.font = 'bold 30px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText(
      `الصف: ${activeNominee?.grade || ''}  |  الوسام: ${activeNominee?.badgeLabel || ''}`,
      800,
      625
    );

    // Wrapped reason text
    ctx.fillStyle = '#334155';
    ctx.font = '500 30px Cairo, Tajawal, Arial, sans-serif';
    const words = displayedReason.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width > 1120) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, 800, 705 + idx * 52);
    });

    // Signatures
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 28px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText('مدير المدرسة', 420, 915);
    ctx.fillText('الختم الرسمي', 1180, 915);
    ctx.font = '600 24px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(principalName, 420, 958);
    ctx.fillText(new Date().toISOString().slice(0, 10), 1180, 958);

    // Subtle Najah co-branding footer
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillText('مدعوم بواسطة منصة نجاح التعليمية', 800, 1020);

    return canvas;
  };

  const handleDownloadPng = async () => {
    if (!activeNominee) return;
    setExporting(true);
    try {
      const canvas = await renderCertificateCanvas();
      const link = document.createElement('a');
      link.download = `شهادة-${activeNominee.studentName.replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setExporting(false);
    }
  };

  const shareText = activeNominee
    ? `مبارك! حصل الطالب/ـة ${activeNominee.studentName} (${activeNominee.grade}) في ${schoolName} على ${customTitle} — ${activeNominee.badgeLabel}. ${displayedReason} | مدعوم بواسطة منصة نجاح التعليمية`
    : '';

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?quote=${encodeURIComponent(shareText)}`;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 p-3 sm:p-6" dir="rtl">
      <div className="mx-auto max-w-5xl rounded-3xl bg-white p-4 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 sm:text-xl">
                مولّد شهادات الشكر والتفوق التلقائية
              </h2>
              <p className="text-xs text-slate-500">
                ترشيح تلقائي لأوائل الطلبة والمتميزين سلوكياً في دفتر المتابعة اليومي
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          {[
            {
              id: 'academic',
              label: `أوائل الطلبة (${nominations.topAcademic.length})`,
              icon: Trophy,
            },
            {
              id: 'behavior',
              label: `المتميزون سلوكياً (${nominations.topBehavior.length})`,
              icon: HeartHandshake,
            },
            { id: 'manual', label: 'اختيار يدوي لطالب', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategory(tab.id as 'academic' | 'behavior' | 'manual');
                  setSelectedSeat('');
                  setCustomReason('');
                }}
                className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Controls Column */}
          <div className="space-y-4 lg:col-span-4 print:hidden">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">اختيار الطالب المرشح</span>
              <select
                value={activeNominee?.seatNumber || ''}
                onChange={(e) => {
                  setSelectedSeat(e.target.value);
                  setCustomReason('');
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800"
              >
                {category === 'academic' &&
                  nominations.topAcademic.map((n) => (
                    <option key={n.seatNumber} value={n.seatNumber}>
                      {n.studentName} — {n.badgeLabel}
                    </option>
                  ))}
                {category === 'behavior' &&
                  nominations.topBehavior.map((n) => (
                    <option key={n.seatNumber} value={n.seatNumber}>
                      {n.studentName} — {n.badgeLabel}
                    </option>
                  ))}
                {category === 'manual' &&
                  students.map((s) => (
                    <option key={s.seatNumber} value={s.seatNumber}>
                      {s.name} ({s.grade})
                    </option>
                  ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">عنوان الشهادة</span>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">سبب التكريم (اختياري للتعديل)</span>
              <textarea
                rows={4}
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={activeNominee?.reasonText || 'أدخل نص التهنئة وسبب التكريم...'}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </label>

            <div className="space-y-2">
              <button
                type="button"
                disabled={!activeNominee}
                onClick={() => window.print()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                طباعة / حفظ PDF عالي الدقة
              </button>
              <button
                type="button"
                disabled={!activeNominee || exporting}
                onClick={() => void handleDownloadPng()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-500 bg-amber-50 py-2.5 text-sm font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {exporting ? 'جاري التجهيز...' : 'تحميل كصورة PNG'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  واتساب
                </a>
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  فيسبوك
                </a>
              </div>
            </div>
          </div>

          {/* Luxury Golden Certificate Preview */}
          <div className="lg:col-span-8">
            {!activeNominee ? (
              <div className="flex min-h-[360px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <Sparkles className="h-8 w-8 text-amber-500" />
                <p className="mt-3 text-sm font-bold text-slate-700">
                  لا يوجد مرشحون تلقائيون في هذه الفئة حالياً. يمكنك استخدام "اختيار يدوي لطالب".
                </p>
              </div>
            ) : (
              <div
                ref={certRef}
                className="relative overflow-hidden rounded-2xl border-[10px] border-amber-700 bg-gradient-to-br from-amber-50 via-[#fffdf4] to-amber-50 p-6 text-center shadow-lg sm:p-10"
              >
                <div className="rounded-xl border-2 border-amber-400 p-5 sm:p-8">
                  <div className="flex flex-col items-center gap-2">
                    {schoolLogoUrl ? (
                      <img
                        src={schoolLogoUrl}
                        alt={schoolName}
                        className="h-14 w-14 rounded-2xl border-2 border-amber-400 object-cover shadow-xs"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-400 bg-amber-100 text-amber-700">
                        <Award className="h-8 w-8" />
                      </div>
                    )}
                    <div className="text-lg font-black text-slate-900 sm:text-xl">{schoolName}</div>
                    <div className="text-xs font-bold text-amber-800">
                      العام الدراسي: {activeNominee.academicYear}
                    </div>
                  </div>

                  <div className="mx-auto my-4 h-0.5 w-36 bg-gradient-to-r from-transparent via-amber-500 to-transparent" />

                  <h3 className="text-2xl font-black text-amber-800 sm:text-4xl">{customTitle}</h3>
                  <p className="mt-3 text-xs font-semibold text-slate-600 sm:text-sm">
                    تتشرف إدارة المدرسة بمنح هذه الشهادة للطالب/ـة المتميز/ـة
                  </p>
                  <div className="mt-3 text-2xl font-black text-slate-900 sm:text-3xl">
                    {activeNominee.studentName}
                  </div>
                  <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-amber-300 bg-amber-100/70 px-4 py-1 text-xs font-bold text-amber-900">
                    <span>{activeNominee.grade}</span>
                    <span>•</span>
                    <span>{activeNominee.badgeLabel}</span>
                  </div>
                  <p className="mx-auto mt-4 max-w-xl text-xs leading-loose font-medium text-slate-700 sm:text-sm">
                    {displayedReason}
                  </p>

                  <div className="mt-8 grid grid-cols-2 gap-6 border-t border-amber-200 pt-4 text-xs">
                    <div>
                      <div className="font-black text-slate-800">مدير المدرسة</div>
                      <div className="mt-4 font-semibold text-slate-600">{principalName}</div>
                    </div>
                    <div>
                      <div className="font-black text-slate-800">الختم والتاريخ</div>
                      <div className="mt-4 font-semibold text-slate-600 tabular-nums">
                        {new Date().toISOString().slice(0, 10)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 text-[10px] font-bold tracking-wide text-slate-400">
                    مدعوم بواسطة منصة نجاح التعليمية
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
