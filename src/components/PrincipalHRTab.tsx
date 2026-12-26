import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Printer,
  QrCode,
  ReceiptText,
  Save,
  Search,
  Send,
  Settings2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  StaffAttendanceLog,
  StaffAttendanceStatus,
  StaffCompensationProfile,
  StaffPayType,
  StaffPayrollAdjustment,
  StaffPayrollCalculation,
  StaffSalaryVoucher,
} from '../types';
import {
  buildSalaryVoucherWhatsAppText,
  formatYerCurrency,
} from '../utils/schoolOperationsV2';

interface PayrollRowPayload extends StaffPayrollCalculation {
  adjustment: StaffPayrollAdjustment | null;
  voucher: StaffSalaryVoucher | null;
}

interface HRResponse {
  month: string;
  profiles: StaffCompensationProfile[];
  attendanceLogs: StaffAttendanceLog[];
  adjustments: StaffPayrollAdjustment[];
  payrollRows: PayrollRowPayload[];
  vouchers: StaffSalaryVoucher[];
}

interface PrincipalHRTabProps {
  schoolName: string;
  schoolLogoUrl?: string;
}

const ATTENDANCE_STATUSES: Array<{
  value: StaffAttendanceStatus;
  label: string;
  badgeClass: string;
}> = [
  { value: 'حاضر', label: 'حضور', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'تأخر', label: 'تأخر', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'إجازة بعذر', label: 'إجازة بعذر', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 'غياب بدون عذر', label: 'غياب بدون عذر', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
];

type SubTab = 'payroll' | 'attendance' | 'profiles' | 'vouchers';

export function PrincipalHRTab({ schoolName, schoolLogoUrl }: PrincipalHRTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('payroll');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [data, setData] = useState<HRResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickScanId, setQuickScanId] = useState('');
  const [activeVoucher, setActiveVoucher] = useState<StaffSalaryVoucher | null>(null);
  const [disbursingId, setDisbursingId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    'نقدي (صندوق المدرسة)' | 'تحويل بنكي' | 'محفظة إلكترونية'
  >('نقدي (صندوق المدرسة)');

  // Inline adjustment editor modal
  const [editingAdj, setEditingAdj] = useState<{
    staffId: string;
    staffName: string;
    extraClassesCount: string;
    bonusesYer: string;
    advancesLoansYer: string;
    manualDeductionYer: string;
    notes: string;
  } | null>(null);

  // Compensation profile editor modal
  const [editingProfile, setEditingProfile] = useState<{
    staffId: string;
    staffName: string;
    payType: StaffPayType;
    baseMonthlySalaryYer: string;
    hourlyOrClassRateYer: string;
    standardClassesPerMonth: string;
    overtimeRateYer: string;
    absenceDeductionPerDayYer: string;
    phone: string;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadHR = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<HRResponse>(`/api/principal/hr?month=${encodeURIComponent(targetMonth)}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات شؤون الموظفين والرواتب.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHR(month);
  }, [month, loadHR]);

  const filteredProfiles = useMemo(() => {
    const list = data?.profiles ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.staffName.toLowerCase().includes(q) ||
        p.roleTitle.toLowerCase().includes(q) ||
        p.staffId.toLowerCase().includes(q)
    );
  }, [data?.profiles, searchQuery]);

  const filteredPayroll = useMemo(() => {
    const list = data?.payrollRows ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) => p.staffName.toLowerCase().includes(q) || p.roleTitle.toLowerCase().includes(q)
    );
  }, [data?.payrollRows, searchQuery]);

  const stats = useMemo(() => {
    const rows = data?.payrollRows ?? [];
    const totalPayroll = rows.reduce((s, r) => s + r.netPayableYer, 0);
    const totalDeductions = rows.reduce((s, r) => s + r.totalDeductionsYer, 0);
    const disbursedCount = rows.filter((r) => Boolean(r.voucher)).length;
    const todayLogs = (data?.attendanceLogs ?? []).filter((l) => l.date === date);
    const presentToday = todayLogs.filter((l) => l.status === 'حاضر' || l.status === 'تأخر').length;
    return {
      staffCount: data?.profiles.length ?? 0,
      totalPayroll,
      totalDeductions,
      disbursedCount,
      presentToday,
    };
  }, [data, date]);

  const handleMarkAttendance = async (
    staffId: string,
    status: StaffAttendanceStatus,
    method: 'manual' | 'qr_scan' = 'manual'
  ) => {
    setError('');
    try {
      await apiFetch('/api/principal/hr/attendance', {
        method: 'POST',
        body: JSON.stringify({ staffId, date, status, method }),
      });
      showToast(`تم تسجيل (${status}) بنجاح.`);
      await loadHR(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل حضور الموظف.');
    }
  };

  const handleQuickScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = quickScanId.trim();
    if (!id) return;
    await handleMarkAttendance(id, 'حاضر', 'qr_scan');
    setQuickScanId('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile) return;
    setError('');
    try {
      await apiFetch(`/api/principal/hr/compensation/${encodeURIComponent(editingProfile.staffId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          payType: editingProfile.payType,
          baseMonthlySalaryYer: Number(editingProfile.baseMonthlySalaryYer) || 0,
          hourlyOrClassRateYer: Number(editingProfile.hourlyOrClassRateYer) || 0,
          standardClassesPerMonth: Number(editingProfile.standardClassesPerMonth) || 0,
          overtimeRateYer: Number(editingProfile.overtimeRateYer) || 0,
          absenceDeductionPerDayYer: Number(editingProfile.absenceDeductionPerDayYer) || 0,
          phone: editingProfile.phone.trim(),
        }),
      });
      setEditingProfile(null);
      showToast('تم تحديث ملف الراتب والتعويضات.');
      await loadHR(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ ملف الراتب.');
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdj) return;
    setError('');
    try {
      await apiFetch('/api/principal/hr/adjustments', {
        method: 'PUT',
        body: JSON.stringify({
          staffId: editingAdj.staffId,
          month,
          extraClassesCount: Number(editingAdj.extraClassesCount) || 0,
          bonusesYer: Number(editingAdj.bonusesYer) || 0,
          advancesLoansYer: Number(editingAdj.advancesLoansYer) || 0,
          manualDeductionYer: Number(editingAdj.manualDeductionYer) || 0,
          notes: editingAdj.notes.trim(),
        }),
      });
      setEditingAdj(null);
      showToast('تم حفظ الحوافز والسلف والخصومات لهذا الشهر.');
      await loadHR(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التسويات المالية.');
    }
  };

  const handleDisburseSalary = async (staffId: string) => {
    setDisbursingId(staffId);
    setError('');
    try {
      const res = await apiFetch<{ voucher: StaffSalaryVoucher }>('/api/principal/hr/disburse', {
        method: 'POST',
        body: JSON.stringify({ staffId, month, paymentMethod }),
      });
      setActiveVoucher(res.voucher);
      showToast(`تم صرف الراتب وإصدار سند صرف رقم ${res.voucher.voucherNumber}`);
      await loadHR(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إصدار سند صرف الراتب.');
    } finally {
      setDisbursingId(null);
    }
  };

  const getWhatsAppUrl = (voucher: StaffSalaryVoucher) => {
    const cleanPhone = (voucher.staffPhone || '').replace(/[^\d]/g, '');
    const text = encodeURIComponent(buildSalaryVoucherWhatsAppText(voucher));
    return cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Summary */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <BadgeDollarSign className="h-3.5 w-3.5" />
              شؤون الموظفين والرواتب — الريال اليمني (ر.ي)
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
              إدارة الكادر، التحضير اليومي، وكشف الرواتب الشهري
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              إعداد الرواتب الثابتة أو بالحصة، تسجيل الحضور والانصراف، واحتساب الصافي وإصدار سندات الصرف الرسمية.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
              <CalendarDays className="h-4 w-4 text-slate-500" />
              <span>الشهر:</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-transparent font-bold text-slate-900 outline-none tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>إجمالي الكادر الوظيفي</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums">{stats.staffCount}</div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
              <span>صافي كشف رواتب الشهر</span>
              <BadgeDollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-900 tabular-nums">
              {formatYerCurrency(stats.totalPayroll)}
            </div>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
              <span>الخصومات والسلف المسجلة</span>
              <UserMinus className="h-4 w-4 text-rose-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-rose-900 tabular-nums">
              {formatYerCurrency(stats.totalDeductions)}
            </div>
          </div>
          <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-700">
              <span>السندات المصروفة / حضور اليوم</span>
              <UserCheck className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 text-2xl font-black text-sky-900 tabular-nums">
              {stats.disbursedCount} / {stats.presentToday}
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Sub Navigation & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'payroll', label: 'كشف الرواتب الشهري', icon: BadgeDollarSign },
            { id: 'attendance', label: 'تحضير الموظفين اليومي', icon: Clock3 },
            { id: 'profiles', label: 'إعداد الرواتب والحصص', icon: Settings2 },
            { id: 'vouchers', label: `سندات الصرف (${data?.vouchers.length ?? 0})`, icon: ReceiptText },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id as SubTab)}
                className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-sm font-bold transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالاسم أو المسمى..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-500">
          جاري تحميل بيانات شؤون الموظفين والرواتب...
        </div>
      ) : subTab === 'payroll' ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold text-slate-900">
              كشف الرواتب الآلي لشهر <span className="tabular-nums">{month}</span>
            </h3>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <span>طريقة الصرف الافتراضية:</span>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as 'نقدي (صندوق المدرسة)' | 'تحويل بنكي' | 'محفظة إلكترونية'
                  )
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800"
              >
                <option value="نقدي (صندوق المدرسة)">نقدي (صندوق المدرسة)</option>
                <option value="تحويل بنكي">تحويل بنكي</option>
                <option value="محفظة إلكترونية">محفظة إلكترونية</option>
              </select>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="rounded-r-xl px-3 py-3">الموظف / الوظيفة</th>
                  <th className="px-3 py-3">الراتب الأساسي</th>
                  <th className="px-3 py-3">إضافي ومكافآت</th>
                  <th className="px-3 py-3">الغياب والخصم</th>
                  <th className="px-3 py-3">سلف / خصومات</th>
                  <th className="px-3 py-3">الصافي المستحق</th>
                  <th className="rounded-l-xl px-3 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayroll.map((row) => (
                  <tr key={row.staffId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-3">
                      <div className="font-bold text-slate-900">{row.staffName}</div>
                      <div className="text-xs text-slate-500">
                        {row.roleTitle} ·{' '}
                        {row.payType === 'hourly_class' ? 'بالحصة / بالساعة' : 'راتب شهري ثابت'}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-800 tabular-nums">
                      {formatYerCurrency(row.baseSalaryYer)}
                    </td>
                    <td className="px-3 py-3 text-emerald-700 tabular-nums">
                      <div className="font-semibold">
                        +{formatYerCurrency(row.overtimeAmountYer + row.bonusesYer)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        حصص إضافية: {row.overtimeCount}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-rose-700 tabular-nums">
                      <div className="font-semibold">-{formatYerCurrency(row.absenceDeductionYer)}</div>
                      <div className="text-[11px] text-slate-500">
                        غياب: {row.unexcusedAbsenceDays} · تأخر: {row.lateDays}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-amber-700 tabular-nums">
                      -{formatYerCurrency(row.advancesLoansYer + row.manualDeductionYer)}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-xl bg-emerald-50 px-2.5 py-1 font-black text-emerald-800 tabular-nums">
                        {formatYerCurrency(row.netPayableYer)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAdj({
                              staffId: row.staffId,
                              staffName: row.staffName,
                              extraClassesCount: String(row.adjustment?.extraClassesCount ?? 0),
                              bonusesYer: String(row.adjustment?.bonusesYer ?? 0),
                              advancesLoansYer: String(row.adjustment?.advancesLoansYer ?? 0),
                              manualDeductionYer: String(row.adjustment?.manualDeductionYer ?? 0),
                              notes: row.adjustment?.note ?? '',
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          تسويات
                        </button>
                        {row.voucher ? (
                          <button
                            type="button"
                            onClick={() => setActiveVoucher(row.voucher)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            <ReceiptText className="h-3.5 w-3.5" />
                            عرض السند
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={disbursingId === row.staffId}
                            onClick={() => void handleDisburseSalary(row.staffId)}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            <BadgeDollarSign className="h-3.5 w-3.5" />
                            {disbursingId === row.staffId
                              ? 'جاري الإصدار...'
                              : 'صرف الراتب وإصدار سند'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'attendance' ? (
        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
                <span>تاريخ التحضير:</span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums"
                />
              </label>

              <form onSubmit={(e) => void handleQuickScanSubmit(e)} className="flex flex-1 gap-2 md:max-w-md">
                <div className="relative flex-1">
                  <QrCode className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={quickScanId}
                    onChange={(e) => setQuickScanId(e.target.value)}
                    placeholder="مسح باركود الموظف أو إدخال الاسم / المعرّف..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  تحضير سريع
                </button>
              </form>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredProfiles.map((profile) => {
              const todayEntry = (data?.attendanceLogs ?? []).find(
                (l) => l.staffId === profile.staffId && l.date === date
              );
              return (
                <div
                  key={profile.staffId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-extrabold text-slate-900">{profile.staffName}</div>
                      <div className="text-xs text-slate-500">
                        {profile.roleTitle} · المعرف: <span className="tabular-nums">{profile.staffId}</span>
                      </div>
                    </div>
                    {todayEntry && (
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                          ATTENDANCE_STATUSES.find((s) => s.value === todayEntry.status)?.badgeClass ||
                          'border-slate-200 bg-slate-100 text-slate-700'
                        }`}
                      >
                        {todayEntry.status}
                        {todayEntry.checkInTime ? ` (${todayEntry.checkInTime})` : ''}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ATTENDANCE_STATUSES.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => void handleMarkAttendance(profile.staffId, st.value)}
                        className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                          todayEntry?.status === st.value
                            ? st.badgeClass
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : subTab === 'profiles' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProfiles.map((profile) => (
            <div
              key={profile.staffId}
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">{profile.staffName}</h4>
                  <p className="text-xs text-slate-500">{profile.roleTitle}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                  {profile.payType === 'hourly_class' ? 'بالحصة / بالساعة' : 'راتب ثابت'}
                </span>
              </div>
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">الأساسي الشهري:</dt>
                  <dd className="font-bold text-slate-900 tabular-nums">
                    {formatYerCurrency(profile.baseMonthlySalaryYer)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">سعر الحصة / الساعة:</dt>
                  <dd className="font-bold text-slate-900 tabular-nums">
                    {formatYerCurrency(profile.hourlyOrClassRateYer)} ({profile.standardClassesPerMonth}{' '}
                    حصة)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">بدل الحصة الإضافية:</dt>
                  <dd className="font-bold text-emerald-700 tabular-nums">
                    {formatYerCurrency(profile.overtimeRateYer)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">خصم اليوم الغياب:</dt>
                  <dd className="font-bold text-rose-700 tabular-nums">
                    {formatYerCurrency(profile.absenceDeductionPerDayYer)}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() =>
                  setEditingProfile({
                    staffId: profile.staffId,
                    staffName: profile.staffName,
                    payType: profile.payType,
                    baseMonthlySalaryYer: String(profile.baseMonthlySalaryYer),
                    hourlyOrClassRateYer: String(profile.hourlyOrClassRateYer),
                    standardClassesPerMonth: String(profile.standardClassesPerMonth),
                    overtimeRateYer: String(profile.overtimeRateYer),
                    absenceDeductionPerDayYer: String(profile.absenceDeductionPerDayYer),
                    phone: profile.phone || '',
                  })
                }
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Settings2 className="h-3.5 w-3.5" />
                تعديل نظام الراتب
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          {(data?.vouchers ?? []).length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              لم يتم إصدار سندات صرف رواتب بعد.
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.vouchers ?? []).map((v) => (
                <div
                  key={v.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                        {v.voucherNumber}
                      </span>
                      <span className="text-sm font-extrabold text-slate-900">{v.staffName}</span>
                      <span className="text-xs text-slate-500">({v.month})</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      الصافي المصروف:{' '}
                      <strong className="text-emerald-700 tabular-nums">
                        {formatYerCurrency(v.netPaidYer)}
                      </strong>{' '}
                      · {v.paymentMethod} · {v.issuedAt}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveVoucher(v)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      طباعة السند
                    </button>
                    <a
                      href={getWhatsAppUrl(v)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      واتساب
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compensation Profile Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                إعداد راتب: {editingProfile.staffName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block">
                <span className="text-xs font-bold text-slate-600">نوع الاحتساب</span>
                <select
                  value={editingProfile.payType}
                  onChange={(e) =>
                    setEditingProfile({ ...editingProfile, payType: e.target.value as StaffPayType })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold"
                >
                  <option value="fixed_monthly">راتب شهري ثابت</option>
                  <option value="hourly_class">بالحصة / بالساعة</option>
                </select>
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">الراتب الشهري الثابت (ر.ي)</span>
                  <input
                    type="number"
                    min="0"
                    value={editingProfile.baseMonthlySalaryYer}
                    onChange={(e) =>
                      setEditingProfile({ ...editingProfile, baseMonthlySalaryYer: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">سعر الحصة / الساعة (ر.ي)</span>
                  <input
                    type="number"
                    min="0"
                    value={editingProfile.hourlyOrClassRateYer}
                    onChange={(e) =>
                      setEditingProfile({ ...editingProfile, hourlyOrClassRateYer: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">النصاب الشهري (حصص/ساعات)</span>
                  <input
                    type="number"
                    min="0"
                    value={editingProfile.standardClassesPerMonth}
                    onChange={(e) =>
                      setEditingProfile({
                        ...editingProfile,
                        standardClassesPerMonth: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">أجر الحصة الإضافية (ر.ي)</span>
                  <input
                    type="number"
                    min="0"
                    value={editingProfile.overtimeRateYer}
                    onChange={(e) =>
                      setEditingProfile({ ...editingProfile, overtimeRateYer: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">خصم يوم الغياب بدون عذر (ر.ي)</span>
                  <input
                    type="number"
                    min="0"
                    value={editingProfile.absenceDeductionPerDayYer}
                    onChange={(e) =>
                      setEditingProfile({
                        ...editingProfile,
                        absenceDeductionPerDayYer: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-slate-600">رقم الهاتف (لواتساب السند)</span>
                  <input
                    type="text"
                    value={editingProfile.phone}
                    onChange={(e) =>
                      setEditingProfile({ ...editingProfile, phone: e.target.value })
                    }
                    placeholder="96777xxxxxxx"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  />
                </label>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                حفظ الإعدادات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Monthly Adjustments Modal */}
      {editingAdj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => void handleSaveAdjustment(e)}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                تسويات شهر {month} — {editingAdj.staffName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingAdj(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-bold text-slate-600">عدد الحصص الإضافية</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editingAdj.extraClassesCount}
                  onChange={(e) =>
                    setEditingAdj({ ...editingAdj, extraClassesCount: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-slate-600">مكافآت وحوافز (ر.ي)</span>
                <input
                  type="number"
                  min="0"
                  value={editingAdj.bonusesYer}
                  onChange={(e) => setEditingAdj({ ...editingAdj, bonusesYer: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-slate-600">سلف / قروض (ر.ي)</span>
                <input
                  type="number"
                  min="0"
                  value={editingAdj.advancesLoansYer}
                  onChange={(e) =>
                    setEditingAdj({ ...editingAdj, advancesLoansYer: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-slate-600">خصومات يدوية (ر.ي)</span>
                <input
                  type="number"
                  min="0"
                  value={editingAdj.manualDeductionYer}
                  onChange={(e) =>
                    setEditingAdj({ ...editingAdj, manualDeductionYer: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold text-slate-600">ملاحظة</span>
                <input
                  type="text"
                  value={editingAdj.notes}
                  onChange={(e) => setEditingAdj({ ...editingAdj, notes: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAdj(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
              >
                حفظ التسويات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Official Printable Salary Payment Voucher Modal */}
      {activeVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between print:hidden">
              <h3 className="text-base font-extrabold text-slate-900">
                سند صرف راتب رسمي #{activeVoucher.voucherNumber}
              </h3>
              <button
                type="button"
                onClick={() => setActiveVoucher(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white p-6">
              <div className="flex items-center justify-between border-b border-slate-300 pb-4">
                <div className="flex items-center gap-3">
                  {schoolLogoUrl && (
                    <img
                      src={schoolLogoUrl}
                      alt={schoolName}
                      className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                    />
                  )}
                  <div>
                    <div className="text-lg font-black text-slate-900">{schoolName}</div>
                    <div className="text-xs font-bold text-slate-600">إدارة الموارد البشرية والحسابات</div>
                  </div>
                </div>
                <div className="text-left">
                  <div className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white tabular-nums">
                    سند صرف #{activeVoucher.voucherNumber}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    التاريخ: {activeVoucher.issuedAt}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">يصرف إلى الموظف / الأستاذ:</span>
                  <div className="mt-0.5 text-sm font-black text-slate-900">
                    {activeVoucher.staffName}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">الصفة الوظيفية / عن شهر:</span>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {activeVoucher.roleTitle} — {activeVoucher.month}
                  </div>
                </div>
              </div>

              <table className="mt-4 w-full text-xs">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 text-slate-600">الراتب الأساسي</td>
                    <td className="py-2 text-left font-bold tabular-nums">
                      {formatYerCurrency(activeVoucher.baseSalaryYer)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">بدل حصص إضافية</td>
                    <td className="py-2 text-left font-bold text-emerald-700 tabular-nums">
                      +{formatYerCurrency(activeVoucher.overtimeAmountYer)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">مكافآت وحوافز</td>
                    <td className="py-2 text-left font-bold text-emerald-700 tabular-nums">
                      +{formatYerCurrency(activeVoucher.bonusesYer)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">خصم الغياب بدون عذر</td>
                    <td className="py-2 text-left font-bold text-rose-700 tabular-nums">
                      -{formatYerCurrency(activeVoucher.absenceDeductionYer)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">سلف / خصومات أخرى</td>
                    <td className="py-2 text-left font-bold text-rose-700 tabular-nums">
                      -{formatYerCurrency(activeVoucher.advancesLoansYer + activeVoucher.manualDeductionYer)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50">
                    <td className="px-2 py-3 text-sm font-black text-emerald-900">
                      صافي المبلغ المصروف ({activeVoucher.paymentMethod})
                    </td>
                    <td className="px-2 py-3 text-left text-base font-black text-emerald-900 tabular-nums">
                      {formatYerCurrency(activeVoucher.netPaidYer)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-6 grid grid-cols-2 gap-6 border-t border-dashed border-slate-300 pt-4 text-center text-xs text-slate-600">
                <div>
                  <div className="font-bold">توقيع المستلم</div>
                  <div className="mt-6 border-t border-slate-300 pt-1">{activeVoucher.staffName}</div>
                </div>
                <div>
                  <div className="font-bold">اعتماد مدير المدرسة</div>
                  <div className="mt-6 border-t border-slate-300 pt-1">{activeVoucher.issuedBy}</div>
                </div>
              </div>
              <div className="mt-4 text-center text-[10px] font-semibold text-slate-400">
                مدعوم بواسطة منصة نجاح التعليمية
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2 print:hidden">
              <a
                href={getWhatsAppUrl(activeVoucher)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" />
                إرسال عبر واتساب
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة / حفظ PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
