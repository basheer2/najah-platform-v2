import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type { StudentPromotionPreviewItem, StudentPromotionResult } from '../types';

interface StudentPromotionModalProps {
  open: boolean;
  onClose: () => void;
  academicYears: string[];
  gradeLevels: string[];
  activeAcademicYear: string;
  onPromoted: () => Promise<void> | void;
}

interface PreviewResponse {
  completedAcademicYear: string;
  sourceGrade: string;
  total: number;
  eligibleCount: number;
  retainedCount: number;
  items: StudentPromotionPreviewItem[];
}

export function StudentPromotionModal({
  open,
  onClose,
  academicYears,
  gradeLevels,
  activeAcademicYear,
  onPromoted,
}: StudentPromotionModalProps) {
  const defaultNextYear = (() => {
    const match = activeAcademicYear.match(/(\d{4})\s*-\s*(\d{4})/);
    if (match) return `${Number(match[1]) + 1} - ${Number(match[2]) + 1}`;
    return '2026 - 2027';
  })();

  const [completedYear, setCompletedYear] = useState(activeAcademicYear || academicYears[0] || '');
  const [sourceGrade, setSourceGrade] = useState(gradeLevels[0] || '');
  const [targetGrade, setTargetGrade] = useState(gradeLevels[1] || gradeLevels[0] || '');
  const [newYear, setNewYear] = useState(defaultNextYear);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<StudentPromotionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handlePreview = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await apiFetch<PreviewResponse>('/api/principal/promotion/preview', {
        method: 'POST',
        body: JSON.stringify({
          completedAcademicYear: completedYear,
          sourceGrade,
        }),
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر معاينة كشف الترحيل.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecute = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<StudentPromotionResult>('/api/principal/promotion/execute', {
        method: 'POST',
        body: JSON.stringify({
          completedAcademicYear: completedYear,
          sourceGrade,
          targetGrade,
          newAcademicYear: newYear,
        }),
      });
      setResult(res);
      setPreview(null);
      await onPromoted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ عملية الترحيل.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 p-4" dir="rtl">
      <div className="mx-auto max-w-4xl rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">
                ترحيل الطلاب للعام الدراسي الجديد
              </h2>
              <p className="text-xs text-slate-500">
                شرط الترحيل الصارم: النجاح في جميع المواد دون أي مادة رسوب، مع أرشفة درجات العام المنتهي نهائياً.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Controls */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-bold text-slate-600">العام الدراسي المنتهي</span>
            <select
              value={completedYear}
              onChange={(e) => {
                setCompletedYear(e.target.value);
                setPreview(null);
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold"
            >
              {Array.from(new Set([activeAcademicYear, ...academicYears].filter(Boolean))).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600">الصف الحالي</span>
            <select
              value={sourceGrade}
              onChange={(e) => {
                setSourceGrade(e.target.value);
                setPreview(null);
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold"
            >
              {gradeLevels.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600">الصف المستهدف (للناجحين)</span>
            <select
              value={targetGrade}
              onChange={(e) => setTargetGrade(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold"
            >
              {gradeLevels.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600">العام الدراسي الجديد</span>
            <input
              type="text"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              placeholder="2026 - 2027"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold tabular-nums"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            أي طالب راسب في مادة واحدة أو أكثر أو لم تُرصد درجاته بعد سيبقى في نفس الصف بحالة "باقٍ للإعادة / دور ثانٍ".
          </div>
          <button
            type="button"
            disabled={loading || !completedYear || !sourceGrade}
            onClick={() => void handlePreview()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'جاري الفحص...' : 'معاينة الطلاب المؤهلين'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
            {error}
          </div>
        )}

        {/* Preview Table */}
        {preview && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
                <div className="text-xs font-bold text-slate-500">إجمالي الصف</div>
                <div className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                  {preview.total}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                <div className="text-xs font-bold text-emerald-700">مستحق للترحيل (ناجح)</div>
                <div className="mt-1 text-2xl font-black text-emerald-800 tabular-nums">
                  {preview.eligibleCount}
                </div>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-center">
                <div className="text-xs font-bold text-rose-700">باقٍ للإعادة / دور ثانٍ</div>
                <div className="mt-1 text-2xl font-black text-rose-800 tabular-nums">
                  {preview.retainedCount}
                </div>
              </div>
            </div>

            {preview.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                لا يوجد طلاب مسجلون في {preview.sourceGrade} للعام {preview.completedAcademicYear}.
              </div>
            ) : (
              <>
                <div className="max-h-72 overflow-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[600px] text-right text-xs">
                    <thead className="sticky top-0 bg-slate-50 font-bold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">رقم الجلوس</th>
                        <th className="px-3 py-2.5">اسم الطالب</th>
                        <th className="px-3 py-2.5">النسبة</th>
                        <th className="px-3 py-2.5">القرار</th>
                        <th className="px-3 py-2.5">السبب / المواد المتعثرة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.items.map((item) => (
                        <tr key={item.seatNumber} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-bold tabular-nums">{item.seatNumber}</td>
                          <td className="px-3 py-2 font-bold text-slate-900">{item.name}</td>
                          <td className="px-3 py-2 font-bold tabular-nums">{item.percentage}%</td>
                          <td className="px-3 py-2">
                            {item.eligible ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                ترحيل
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-bold text-rose-700">
                                <XCircle className="h-3 w-3" />
                                باقٍ للإعادة
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{item.reasonAr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col items-stretch justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    سيتم أرشفة سجل العام {completedYear} ونقل {preview.eligibleCount} طالب إلى{' '}
                    {targetGrade} ({newYear}).
                  </div>
                  <button
                    type="button"
                    disabled={loading || !newYear.trim() || newYear.trim() === completedYear}
                    onClick={() => void handleExecute()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
                  >
                    <GraduationCap className="h-4 w-4" />
                    اعتماد وتنفيذ الترحيل الآن
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Final Execution Summary */}
        {result && (
          <div className="mt-5 space-y-4 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center gap-2 text-base font-black text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              تم تنفيذ الترحيل وأرشفة سجل العام {result.completedAcademicYear} بنجاح
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-white p-4 shadow-xs">
                <div className="text-xs font-extrabold text-emerald-700">
                  المرحّلون إلى {result.targetGrade} ({result.promotedCount})
                </div>
                <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-slate-700">
                  {result.promotedStudents.map((s) => (
                    <li key={s.seatNumber} className="flex justify-between">
                      <span className="font-bold">{s.name}</span>
                      <span className="tabular-nums text-emerald-700">{s.percentage}%</span>
                    </li>
                  ))}
                  {result.promotedStudents.length === 0 && (
                    <li className="text-slate-400">لا يوجد طلاب مستوفون لشرط الترحيل.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-xs">
                <div className="text-xs font-extrabold text-rose-700">
                  الباقون للإعادة / دور ثانٍ ({result.retainedCount})
                </div>
                <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-slate-700">
                  {result.retainedStudents.map((s) => (
                    <li key={s.seatNumber} className="space-y-0.5 border-b border-slate-100 pb-1">
                      <div className="font-bold">{s.name}</div>
                      <div className="text-[11px] text-rose-600">{s.reasonAr}</div>
                    </li>
                  ))}
                  {result.retainedStudents.length === 0 && (
                    <li className="text-slate-400">تم ترحيل جميع طلاب الصف بنجاح!</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
