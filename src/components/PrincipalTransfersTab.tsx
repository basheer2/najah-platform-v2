import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Printer,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import QRCode from 'qrcode';
import { apiFetch } from '../api/client';
import type { StudentTransferRequest } from '../types';
import { evaluateFinancialClearance, formatYerCurrency } from '../utils/schoolOperationsV2';

interface PrincipalTransfersTabProps {
  token: string;
  schoolName: string;
  schoolLogoUrl?: string;
  onUpdated?: () => void;
}

export function PrincipalTransfersTab({
  token,
  schoolName,
  schoolLogoUrl,
  onUpdated,
}: PrincipalTransfersTabProps) {
  const [requests, setRequests] = useState<StudentTransferRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [waiverMap, setWaiverMap] = useState<Record<string, { checked: boolean; reason: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeCert, setActiveCert] = useState<StudentTransferRequest | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ requests: StudentTransferRequest[] }>(
        '/api/principal/transfers',
        {},
        token
      );
      setRequests(res.requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل طلبات النقل.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadTransfers();
  }, [loadTransfers]);

  useEffect(() => {
    if (!activeCert?.qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(activeCert.qrPayload, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [activeCert]);

  const handleApprove = async (req: StudentTransferRequest) => {
    const waiver = waiverMap[req.id] || { checked: false, reason: '' };
    setBusyId(req.id);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ request: StudentTransferRequest }>(
        `/api/principal/transfers/${encodeURIComponent(req.id)}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({
            waiveClearance: waiver.checked,
            waiverReason: waiver.reason.trim(),
          }),
        },
        token
      );
      setActiveCert(res.request);
      setNotice(
        res.request.forwardedAdmissionId
          ? `تم اعتماد النقل وإصدار وثيقة ${res.request.certificateNumber} وإرسال ملف التحاق الطالب المنقول إلى ${res.request.targetSchoolName}.`
          : `تم اعتماد النقل وإصدار وثيقة ${res.request.certificateNumber}.`
      );
      await loadTransfers();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر اعتماد طلب النقل.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await apiFetch(
        `/api/principal/transfers/${encodeURIComponent(id)}/reject`,
        { method: 'POST', body: JSON.stringify({ decisionNote: 'تم الرفض من قبل إدارة المدرسة' }) },
        token
      );
      setNotice('تم رفض طلب النقل.');
      await loadTransfers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفض الطلب.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6" dir="rtl">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
              <ArrowLeftRight className="h-3.5 w-3.5" />
              نظام نقل الطلاب وبراءة الذمة المالية (ر.ي)
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
              صندوق طلبات نقل الطلاب ({pendingCount} قيد المراجعة)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              فحص تلقائي للرسوم المتبقية مع إمكانية الإعفاء بقرار مدير المدرسة، وإصدار وثيقة انتقال A4 رسمية مزودة برمز QR.
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          جاري تحميل طلبات النقل وفحص براءة الذمة...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm font-semibold text-slate-500">
          لا توجد طلبات نقل طلاب حالياً.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((r) => {
            const waiver = waiverMap[r.id] || { checked: false, reason: '' };
            const clearance = evaluateFinancialClearance(r.unpaidBalanceYer, waiver.checked);
            return (
              <div
                key={r.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">{r.studentName}</h3>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                        #{r.studentSeatNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          r.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'rejected'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {r.status === 'approved'
                          ? `معتمد (${r.certificateNumber})`
                          : r.status === 'rejected'
                            ? 'مرفوض'
                            : 'قيد المراجعة'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {r.studentGrade} ({r.studentClassSection}) · العام {r.academicYear} · مقدم الطلب:{' '}
                      <strong>{r.requestedByName}</strong>
                    </div>
                    <div className="mt-1 text-xs text-slate-700">
                      المدرسة المنقول إليها:{' '}
                      <strong className="text-teal-800">{r.targetSchoolName}</strong>{' '}
                      <span className="text-[11px] text-slate-500">
                        ({r.targetSchoolType === 'najah' ? 'على منصة نجاح — تحويل ملف تلقائي' : 'مدرسة خارجية'})
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">السبب: {r.reason}</div>
                  </div>

                  {/* Clearance & Grades Check Badges */}
                  <div className="flex flex-col gap-2 min-w-[230px]">
                    <div
                      className={`rounded-2xl border px-3 py-2 text-xs font-bold ${
                        r.unpaidBalanceYer === 0 || r.waivedByPrincipal
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {r.unpaidBalanceYer === 0 || r.waivedByPrincipal ? (
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                        )}
                        <span>فحص براءة الذمة المالية</span>
                      </div>
                      <div className="mt-1 tabular-nums">
                        {r.unpaidBalanceYer === 0
                          ? 'بريء الذمة — 0 ر.ي'
                          : `مستحقات متبقية: ${formatYerCurrency(r.unpaidBalanceYer)}`}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      ملخص الدرجات:{' '}
                      <strong className="tabular-nums">
                        {r.gradeSummarySnapshot?.hasGrades
                          ? `${r.gradeSummarySnapshot.percentage}% (${r.gradeSummarySnapshot.subjectsCount} مواد)`
                          : 'لم يتم رصد الدرجات بعد'}
                      </strong>
                    </div>
                  </div>
                </div>

                {r.status === 'pending' && (
                  <div className="border-t border-slate-100 pt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    {r.unpaidBalanceYer > 0 ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={waiver.checked}
                            onChange={(e) =>
                              setWaiverMap((prev) => ({
                                ...prev,
                                [r.id]: { ...waiver, checked: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 rounded"
                          />
                          <span>إعفاء / تأجيل المبلغ بقرار مدير المدرسة</span>
                        </label>
                        {waiver.checked && (
                          <input
                            type="text"
                            placeholder="سبب الإعفاء أو التعهد..."
                            value={waiver.reason}
                            onChange={(e) =>
                              setWaiverMap((prev) => ({
                                ...prev,
                                [r.id]: { ...waiver, reason: e.target.value },
                              }))
                            }
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-emerald-700">
                        جاهز للاعتماد وإصدار وثيقة الانتقال الرسمية.
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleReject(r.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        رفض
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id || !clearance.cleared}
                        onClick={() => void handleApprove(r)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        اعتماد النقل وإصدار وثيقة A4
                      </button>
                    </div>
                  </div>
                )}

                {r.status === 'approved' && (
                  <div className="flex justify-end border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setActiveCert(r)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      عرض وطباعة وثيقة انتقال طالب رسمية
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Official A4 Transfer Certificate Modal */}
      {activeCert && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 p-4" dir="rtl">
          <div className="mx-auto max-w-3xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between print:hidden">
              <h3 className="text-base font-black text-slate-900">
                وثيقة انتقال طالب رسمية — {activeCert.certificateNumber}
              </h3>
              <button
                type="button"
                onClick={() => setActiveCert(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border-2 border-slate-900 bg-white p-8">
              <div className="flex items-center justify-between border-b-2 border-slate-800 pb-5">
                <div className="flex items-center gap-3">
                  {schoolLogoUrl && (
                    <img
                      src={schoolLogoUrl}
                      alt={schoolName}
                      className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                    />
                  )}
                  <div>
                    <div className="text-xl font-black text-slate-900">{schoolName}</div>
                    <div className="text-xs font-bold text-slate-600">
                      إدارة القبول والتسجيل والشؤون المالية
                    </div>
                  </div>
                </div>
                <div className="text-left">
                  <div className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white tabular-nums">
                    رقم الوثيقة: {activeCert.certificateNumber}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    تاريخ الإصدار: {(activeCert.decidedAt || new Date().toISOString()).slice(0, 10)}
                  </div>
                </div>
              </div>

              <h2 className="mt-6 text-center text-2xl font-black text-slate-900">
                وثيقة انتقال طالب رسمية وبراءة ذمة
              </h2>
              <p className="mt-3 text-center text-sm leading-relaxed text-slate-700">
                تشهد إدارة <strong>{schoolName}</strong> بأن الطالب/ـة الموضح بياناته أدناه كان مقيداً لديها، وقد استكمل إجراءات الانتقال وبراءة الذمة المالية للانتقال إلى <strong>{activeCert.targetSchoolName}</strong>.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div><span className="text-slate-500">اسم الطالب الرباعي:</span> <strong className="text-slate-900">{activeCert.studentName}</strong></div>
                <div><span className="text-slate-500">رقم الجلوس / الأكاديمي:</span> <strong className="tabular-nums">{activeCert.studentSeatNumber} / {activeCert.studentAcademicId}</strong></div>
                <div><span className="text-slate-500">الصف الدراسي والشعبة:</span> <strong>{activeCert.studentGrade} ({activeCert.studentClassSection})</strong></div>
                <div><span className="text-slate-500">العام الدراسي:</span> <strong className="tabular-nums">{activeCert.academicYear}</strong></div>
                <div><span className="text-slate-500">حالة القيد السابقة:</span> <strong className="text-teal-800">منقول رسمياً</strong></div>
                <div>
                  <span className="text-slate-500">الموقف المالي (براءة الذمة):</span>{' '}
                  <strong className="text-emerald-700">
                    {activeCert.waivedByPrincipal
                      ? `إعفاء بقرار مدير المدرسة (${formatYerCurrency(activeCert.unpaidBalanceYer)})`
                      : 'بريء الذمة مالياً — 0 ر.ي'}
                  </strong>
                </div>
              </div>

              {activeCert.gradeSummarySnapshot?.hasGrades ? (
                <div className="mt-5">
                  <div className="mb-2 text-xs font-extrabold text-slate-800">
                    ملخص الدرجات المرصودة حتى تاريخ الانتقال (المعدل: {activeCert.gradeSummarySnapshot.percentage}%):
                  </div>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">المادة</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-center">ف1 (50)</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-center">ف2 (50)</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-center">المجموع (100)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeCert.gradeSummarySnapshot.subjects.map((s) => {
                        const t1 = (Number(s.term1Coursework) || 0) + (Number(s.term1Exam) || 0);
                        const t2 = (Number(s.term2Coursework) || 0) + (Number(s.term2Exam) || 0);
                        return (
                          <tr key={s.id}>
                            <td className="border border-slate-300 px-2 py-1 font-bold">{s.name}</td>
                            <td className="border border-slate-300 px-2 py-1 text-center tabular-nums">{t1}</td>
                            <td className="border border-slate-300 px-2 py-1 text-center tabular-nums">{t2}</td>
                            <td className="border border-slate-300 px-2 py-1 text-center font-bold tabular-nums">{t1 + t2}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-xs font-bold text-amber-800">
                  لم يتم رصد الدرجات بعد حتى تاريخ إصدار هذه الوثيقة.
                </div>
              )}

              <div className="mt-8 flex items-center justify-between border-t border-dashed border-slate-300 pt-5">
                <div className="text-xs text-slate-700 space-y-4">
                  <div>
                    <div className="font-bold">اعتماد مدير المدرسة</div>
                    <div className="mt-6 font-semibold">{activeCert.decidedBy || 'مدير المدرسة'}</div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="رمز التحقق من الوثيقة"
                      className="h-24 w-24 rounded-lg border border-slate-300 p-1"
                    />
                  )}
                  <span className="text-[10px] font-bold text-slate-500">رمز التحقق الرقمي</span>
                </div>
              </div>
              <div className="mt-4 text-center text-[10px] font-semibold text-slate-400">
                مدعوم بواسطة منصة نجاح التعليمية
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Printer className="h-4 w-4" />
                طباعة وثيقة الانتقال A4
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
