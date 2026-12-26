import { useEffect, useState } from 'react';
import { ArrowLeftRight, Building2, CheckCircle2, Clock3, Printer, Send, X } from 'lucide-react';
import QRCode from 'qrcode';
import { apiFetch } from '../api/client';
import type { StudentTransferRequest } from '../types';
import { formatYerCurrency } from '../utils/schoolOperationsV2';

interface TargetSchool {
  id: string;
  name: string;
  subdomain: string;
}

interface StudentTransferRequestModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  seatNumber: string;
  studentName: string;
  academicYear: string;
  schoolName: string;
}

export function StudentTransferRequestModal({
  open,
  onClose,
  token,
  seatNumber,
  studentName,
  academicYear,
  schoolName,
}: StudentTransferRequestModalProps) {
  const [targets, setTargets] = useState<TargetSchool[]>([]);
  const [existingRequests, setExistingRequests] = useState<StudentTransferRequest[]>([]);
  const [targetType, setTargetType] = useState<'najah' | 'external'>('najah');
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [externalName, setExternalName] = useState('');
  const [reqYear, setReqYear] = useState(academicYear || '2025 - 2026');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [printCert, setPrintCert] = useState<StudentTransferRequest | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccessMsg('');
    Promise.all([
      apiFetch<{ schools: TargetSchool[] }>('/api/schools/transfer-targets', {}, token),
      apiFetch<{ requests: StudentTransferRequest[] }>('/api/student/transfer-requests', {}, token),
    ])
      .then(([tRes, rRes]) => {
        setTargets(tRes.schools || []);
        if (tRes.schools?.length > 0) {
          setSelectedSchoolId((prev) => prev || tRes.schools[0].id);
        } else {
          setTargetType('external');
        }
        setExistingRequests(
          (rRes.requests || []).filter((r) => r.studentSeatNumber === seatNumber)
        );
      })
      .catch(() => {
        setTargets([]);
      });
  }, [open, token, seatNumber]);

  useEffect(() => {
    if (!printCert?.qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(printCert.qrPayload, { width: 160, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [printCert]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const chosenTarget =
      targetType === 'najah'
        ? targets.find((s) => s.id === selectedSchoolId)?.name || ''
        : externalName.trim();
    if (!chosenTarget) {
      setError('يرجى تحديد المدرسة المنقول إليها.');
      return;
    }
    if (!reason.trim()) {
      setError('يرجى كتابة سبب طلب النقل.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ request: StudentTransferRequest }>(
        '/api/student/transfer-request',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber,
            targetSchoolType: targetType,
            targetSchoolId: targetType === 'najah' ? selectedSchoolId : undefined,
            targetSchoolName: chosenTarget,
            academicYear: reqYear,
            reason: reason.trim(),
          }),
        },
        token
      );
      setExistingRequests((prev) => [res.request, ...prev]);
      setSuccessMsg('تم إرسال طلب النقل إلى إدارة المدرسة بنجاح، وسيتم فحص براءة الذمة والدرجات.');
      setReason('');
      setExternalName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال طلب النقل.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 p-4" dir="rtl">
      <div className="mx-auto max-w-2xl rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 print:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">طلب نقل من المدرسة وبراءة الذمة</h2>
              <p className="text-xs text-slate-500">
                الطالب: {studentName} — رقم الجلوس: <span className="tabular-nums">{seatNumber}</span>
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

        {printCert ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border-2 border-slate-900 bg-white p-6 text-right">
              <div className="flex items-center justify-between border-b border-slate-300 pb-4">
                <div>
                  <h3 className="text-xl font-black text-slate-900">{printCert.schoolName}</h3>
                  <p className="text-xs font-bold text-slate-600">وثيقة انتقال طالب رسمية وبراءة ذمة مالية</p>
                </div>
                <div className="text-left">
                  <span className="inline-block rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white tabular-nums">
                    {printCert.certificateNumber}
                  </span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-500">اسم الطالب:</span> <strong className="text-slate-900">{printCert.studentName}</strong></div>
                <div><span className="text-slate-500">رقم الجلوس:</span> <strong className="tabular-nums">{printCert.studentSeatNumber}</strong></div>
                <div><span className="text-slate-500">الصف والشعبة:</span> <strong>{printCert.studentGrade} ({printCert.studentClassSection})</strong></div>
                <div><span className="text-slate-500">العام الدراسي:</span> <strong className="tabular-nums">{printCert.academicYear}</strong></div>
                <div><span className="text-slate-500">المدرسة المنقول إليها:</span> <strong className="text-teal-800">{printCert.targetSchoolName}</strong></div>
                <div>
                  <span className="text-slate-500">الموقف المالي:</span>{' '}
                  <strong className="text-emerald-700">
                    {printCert.waivedByPrincipal ? 'معفى بقرار مدير المدرسة' : 'بريء الذمة مالياً'}
                  </strong>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-dashed border-slate-300 pt-4">
                <div className="text-xs text-slate-600">
                  <div>
                    ملخص الدرجات:{' '}
                    <strong>
                      {printCert.gradeSummarySnapshot?.hasGrades
                        ? `${printCert.gradeSummarySnapshot.percentage}% (${printCert.gradeSummarySnapshot.subjectsCount} مواد)`
                        : 'لم يتم رصد الدرجات بعد'}
                    </strong>
                  </div>
                  <div className="mt-1">اعتماد: <strong>{printCert.decidedBy || 'مدير المدرسة'}</strong></div>
                </div>
                {qrDataUrl && <img src={qrDataUrl} alt="رمز التحقق" className="h-24 w-24 rounded-lg border border-slate-200 p-1" />}
              </div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => setPrintCert(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">
                رجوع
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                <Printer className="h-3.5 w-3.5" />
                طباعة الوثيقة A4
              </button>
            </div>
          </div>
        ) : (
          <>
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetType('najah')}
                  className={`rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                    targetType === 'najah'
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <Building2 className="mx-auto mb-1 h-4 w-4" />
                  مدرسة على منصة نجاح ({targets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType('external')}
                  className={`rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                    targetType === 'external'
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <ArrowLeftRight className="mx-auto mb-1 h-4 w-4" />
                  مدرسة خارجية (كتابة الاسم)
                </button>
              </div>

              {targetType === 'najah' ? (
                <label className="block">
                  <span className="text-xs font-bold text-slate-700">اختر المدرسة المستهدفة</span>
                  <select
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold"
                  >
                    {targets.length === 0 ? (
                      <option value="">لا توجد مدارس أخرى مفعلة حالياً</option>
                    ) : (
                      targets.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              ) : (
                <label className="block">
                  <span className="text-xs font-bold text-slate-700">اسم المدرسة الخارجية المنقول إليها *</span>
                  <input
                    type="text"
                    required
                    value={externalName}
                    onChange={(e) => setExternalName(e.target.value)}
                    placeholder="مثال: مدرسة الوحدة النموذجية — تعز"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-xs font-bold text-slate-700">العام الدراسي</span>
                <input
                  type="text"
                  value={reqYear}
                  onChange={(e) => setReqYear(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">سبب طلب النقل *</span>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="مثال: انتقال سكن الأسرة إلى محافظة أخرى..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </label>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}
              {successMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {successMsg}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? 'جاري الإرسال...' : 'إرسال طلب النقل'}
                </button>
              </div>
            </form>

            {existingRequests.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-extrabold text-slate-700">سجل طلبات النقل السابقة ({schoolName})</h3>
                <div className="mt-2 space-y-2">
                  {existingRequests.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">إلى: {r.targetSchoolName}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <Clock3 className="h-3 w-3" /> قيد المراجعة — رصيد غير مسدد: {formatYerCurrency(r.unpaidBalanceYer)}
                            </span>
                          )}
                          {r.status === 'approved' && (
                            <span className="text-emerald-700 font-bold">
                              تمت الموافقة — وثيقة #{r.certificateNumber}
                            </span>
                          )}
                          {r.status === 'rejected' && (
                            <span className="text-rose-700 font-bold">مرفوض: {r.decisionNote}</span>
                          )}
                        </div>
                      </div>
                      {r.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => setPrintCert(r)}
                          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          <Printer className="h-3 w-3" />
                          طباعة الوثيقة
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
