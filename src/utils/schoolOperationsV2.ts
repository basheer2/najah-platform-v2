import type {
  AcademicSemester,
  AttendanceLogEntry,
  ContinuousAssessmentWeights,
  DailyDiaryEntry,
  HomeworkItem,
  HomeworkSubmission,
  IdCardThemePreset,
  MonthlyAssessmentBreakdown,
  School,
  StaffAttendanceLog,
  StaffCompensationProfile,
  StaffPayrollAdjustment,
  StaffPayrollCalculation,
  StaffSalaryVoucher,
  StudentIdCardTemplate,
  StudentPromotionPreviewItem,
  StudentRecord,
  StudentTransferRequest,
  SubscriptionPlanConfig,
} from '../types.ts';

/**
 * Formats an amount in Yemeni Riyal (ر.ي) using Western numerals cleanly.
 */
export function formatYerCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} ر.ي`;
}

/**
 * Generates sequential salary disbursement voucher code: SAL-YYYY-NNNN.
 */
export function formatSalaryVoucherNumber(sequence: number, year = new Date().getUTCFullYear()): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `SAL-${year}-${String(safeSeq).padStart(4, '0')}`;
}

/**
 * Checks whether a student has any entered academic grades yet.
 */
export function studentHasGrades(student: Pick<StudentRecord, 'subjects' | 'gradesPending'>): boolean {
  if (student.gradesPending && (!Array.isArray(student.subjects) || student.subjects.length === 0)) {
    return false;
  }
  return Array.isArray(student.subjects) && student.subjects.length > 0;
}

/**
 * Calculates a single staff member's automated monthly payroll in Yemeni Riyal (YER):
 * Net = (Base + Overtime/Extra Classes + Bonuses) - (Absence Deductions + Advances/Loans + Manual Deductions)
 */
export function computeMonthlyPayrollRow(params: {
  profile: StaffCompensationProfile;
  month: string; // YYYY-MM
  attendanceLogs: StaffAttendanceLog[];
  adjustment?: StaffPayrollAdjustment | null;
}): StaffPayrollCalculation {
  const { profile, month, attendanceLogs, adjustment } = params;
  const monthLogs = attendanceLogs.filter(
    (l) => l.staffId === profile.staffId && l.date.startsWith(month)
  );

  const presentDays = monthLogs.filter((l) => l.status === 'حاضر').length;
  const lateDays = monthLogs.filter((l) => l.status === 'تأخر').length;
  const excusedLeaveDays = monthLogs.filter((l) => l.status === 'إجازة بعذر').length;
  const unexcusedAbsenceDays = monthLogs.filter((l) => l.status === 'غياب بدون عذر').length;

  const baseSalaryYer =
    profile.payType === 'hourly_class'
      ? Math.max(0, Math.round(profile.hourlyOrClassRateYer * Math.max(0, profile.standardClassesPerMonth)))
      : Math.max(0, Math.round(profile.baseMonthlySalaryYer));

  const overtimeCount = Math.max(0, Number(adjustment?.extraClassesCount ?? 0));
  const overtimeRate =
    profile.overtimeRateYer > 0
      ? profile.overtimeRateYer
      : profile.hourlyOrClassRateYer > 0
        ? profile.hourlyOrClassRateYer
        : Math.round(baseSalaryYer / 30 / 4);
  const overtimeAmountYer = Math.round(overtimeCount * overtimeRate);
  const bonusesYer = Math.max(0, Math.round(Number(adjustment?.bonusesYer ?? 0)));

  const perDayAbsenceRate =
    profile.absenceDeductionPerDayYer > 0
      ? profile.absenceDeductionPerDayYer
      : Math.round(baseSalaryYer / 30);
  const absenceDeductionYer = Math.round(unexcusedAbsenceDays * perDayAbsenceRate);
  const advancesLoansYer = Math.max(0, Math.round(Number(adjustment?.advancesLoansYer ?? 0)));
  const manualDeductionYer = Math.max(0, Math.round(Number(adjustment?.manualDeductionYer ?? 0)));

  const grossSalaryYer = baseSalaryYer + overtimeAmountYer + bonusesYer;
  const totalDeductionsYer = absenceDeductionYer + advancesLoansYer + manualDeductionYer;
  const netPayableYer = Math.max(0, grossSalaryYer - totalDeductionsYer);

  return {
    staffId: profile.staffId,
    staffName: profile.staffName,
    roleTitle: profile.roleTitle,
    month,
    payType: profile.payType,
    baseSalaryYer,
    overtimeCount,
    overtimeAmountYer,
    bonusesYer,
    grossSalaryYer,
    presentDays,
    lateDays,
    excusedLeaveDays,
    unexcusedAbsenceDays,
    absenceDeductionYer,
    advancesLoansYer,
    manualDeductionYer,
    totalDeductionsYer,
    netPayableYer,
  };
}

/**
 * Builds an official Arabic WhatsApp message for a disbursed Salary Payment Voucher.
 */
export function buildSalaryVoucherWhatsAppText(voucher: StaffSalaryVoucher): string {
  return [
    `إشعار صرف راتب — ${voucher.schoolName}`,
    `رقم السند: ${voucher.voucherNumber}`,
    `الاسم: ${voucher.staffName} (${voucher.roleTitle})`,
    `الشهر: ${voucher.month}`,
    `الراتب الأساسي: ${formatYerCurrency(voucher.baseSalaryYer)}`,
    voucher.overtimeAmountYer > 0 ? `إضافي / حصص: ${formatYerCurrency(voucher.overtimeAmountYer)}` : '',
    voucher.bonusesYer > 0 ? `مكافآت: ${formatYerCurrency(voucher.bonusesYer)}` : '',
    voucher.absenceDeductionYer > 0 ? `خصم غياب: ${formatYerCurrency(voucher.absenceDeductionYer)}` : '',
    voucher.advancesLoansYer > 0 ? `سلف / أقساط: ${formatYerCurrency(voucher.advancesLoansYer)}` : '',
    `الصافي المصروف: ${formatYerCurrency(voucher.netPaidYer)}`,
    `طريقة الصرف: ${voucher.paymentMethod}`,
    `مدعوم بواسطة منصة نجاح التعليمية`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Automatically computes the Attendance & Behavior component (out of 5 marks)
 * from Smart Attendance records (up to 2.5 marks) and Daily Follow-Up Diary (up to 2.5 marks).
 */
export function computeAutoAttendanceBehaviorScore(params: {
  seatNumber: string;
  attendanceLogs: AttendanceLogEntry[];
  diaryEntries: DailyDiaryEntry[];
  fallbackAttendanceRate?: number;
}): {
  attendanceScore: number; // 0..2.5
  behaviorScore: number; // 0..2.5
  totalOutOfFive: number; // 0..5
  presentCount: number;
  absentCount: number;
  lateCount: number;
  meritPoints: number;
  negativeCount: number;
} {
  const { seatNumber, attendanceLogs, diaryEntries, fallbackAttendanceRate = 100 } = params;
  const studentLogs = attendanceLogs.filter((l) => l.seatNumber === seatNumber);

  const presentCount = studentLogs.filter((l) => l.status === 'حاضر' || l.status === 'بعذر مقبول').length;
  const lateCount = studentLogs.filter((l) => l.status === 'متأخر').length;
  const absentCount = studentLogs.filter((l) => l.status === 'غائب').length;

  let attendanceScore = 2.5;
  if (studentLogs.length > 0) {
    const weighted = presentCount + lateCount * 0.7;
    const rate = Math.max(0, Math.min(1, weighted / studentLogs.length));
    attendanceScore = Math.round(rate * 2.5 * 10) / 10;
  } else {
    const rate = Math.max(0, Math.min(1, fallbackAttendanceRate / 100));
    attendanceScore = Math.round(rate * 2.5 * 10) / 10;
  }

  const studentDiary = diaryEntries.filter((e) => e.seatNumber === seatNumber);
  const meritPoints = studentDiary.reduce((sum, e) => sum + (Number(e.meritPoints) || 0), 0);
  const negativeCount = studentDiary.filter((e) =>
    e.tags.some((t) => t === 'لم يحل الواجب' || t === 'ملاحظة سلوكية' || t === 'تأخر صباحي')
  ).length;

  // Baseline 2.0/2.5; merit points push up to 2.5, negative notes deduct softly
  const behaviorRaw = 2.0 + Math.min(0.5, meritPoints * 0.1) - Math.min(1.5, negativeCount * 0.3);
  const behaviorScore = Math.round(Math.max(0, Math.min(2.5, behaviorRaw)) * 10) / 10;

  const totalOutOfFive = Math.round(Math.max(0, Math.min(5, attendanceScore + behaviorScore)) * 10) / 10;
  return {
    attendanceScore,
    behaviorScore,
    totalOutOfFive,
    presentCount,
    absentCount,
    lateCount,
    meritPoints,
    negativeCount,
  };
}

/**
 * Computes hybrid 20-mark continuous assessment:
 * Monthly Exams (0..10) + Homework (0..5) + Auto Attendance & Behavior (0..5), rounded cleanly.
 */
export function computeHybridContinuousAssessment(params: {
  monthlyExamsOutOf10: number;
  homeworkOutOf5: number;
  autoAttendanceBehaviorOutOf5: number;
}): {
  exams: number;
  homework: number;
  autoAttBehavior: number;
  netOutOf20: number;
} {
  const exams = Math.max(0, Math.min(10, Number(params.monthlyExamsOutOf10) || 0));
  const homework = Math.max(0, Math.min(5, Number(params.homeworkOutOf5) || 0));
  const autoAttBehavior = Math.max(0, Math.min(5, Number(params.autoAttendanceBehaviorOutOf5) || 0));
  const netOutOf20 = Math.max(0, Math.min(20, Math.round(exams + homework + autoAttBehavior)));
  return { exams, homework, autoAttBehavior, netOutOf20 };
}

/**
 * Strictly evaluates every student in a completed grade & academic year for End-of-Year promotion:
 * Promote ONLY IF student has entered grades AND passed ALL subjects (no failing subject below termPassThreshold).
 */
export function evaluatePromotionCohort(params: {
  students: StudentRecord[];
  completedAcademicYear: string;
  sourceGrade: string;
  termPassThreshold?: number;
}): StudentPromotionPreviewItem[] {
  const { students, completedAcademicYear, sourceGrade, termPassThreshold = 25 } = params;
  const cohort = students.filter(
    (s) => s.academicYear === completedAcademicYear && s.grade === sourceGrade
  );

  return cohort.map((st) => {
    if (!studentHasGrades(st)) {
      return {
        seatNumber: st.seatNumber,
        name: st.name,
        currentGrade: st.grade,
        classSection: st.classSection,
        eligible: false,
        reasonAr: 'لم يتم رصد الدرجات بعد — باقٍ للإعادة لحين اعتماد النتائج',
        percentage: 0,
        failedSubjects: [],
      };
    }

    const failedSubjects: string[] = [];
    let totalScore = 0;
    const maxScore = st.subjects.length * 100;

    for (const subj of st.subjects) {
      const t1Total = (Number(subj.term1Coursework) || 0) + (Number(subj.term1Exam) || 0);
      const t2Total = (Number(subj.term2Coursework) || 0) + (Number(subj.term2Exam) || 0);
      totalScore += t1Total + t2Total;

      // Strict pass-all-subjects rule: failing Term 2 or annual average below threshold blocks promotion
      const annualPassThreshold = termPassThreshold * 2;
      const failedTerm2 = Boolean(subj.term2Absent) || t2Total < termPassThreshold;
      const failedAnnual = Boolean(subj.term1Absent) || t1Total + t2Total < annualPassThreshold;
      if (failedTerm2 || failedAnnual) {
        failedSubjects.push(subj.name);
      }
    }

    const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(1)) : 0;
    const eligible = failedSubjects.length === 0;

    return {
      seatNumber: st.seatNumber,
      name: st.name,
      currentGrade: st.grade,
      classSection: st.classSection,
      eligible,
      reasonAr: eligible
        ? `ناجح في جميع المواد (${st.subjects.length}/${st.subjects.length}) — مستحق للترحيل`
        : `باقٍ للإعادة / دور ثانٍ (رسوب في ${failedSubjects.length} مادة: ${failedSubjects.join('، ')})`,
      percentage,
      failedSubjects,
    };
  });
}

export interface CertificateNominee {
  seatNumber: string;
  studentName: string;
  grade: string;
  academicYear: string;
  category: 'academic' | 'behavior';
  badgeLabel: string;
  reasonText: string;
  metricScore: number;
}

/**
 * Automatically nominates students for Luxury Golden Appreciation Certificates
 * based on Top Academic Ranks and Highest Daily Diary Merit Points.
 */
export function nominateStudentsForCertificates(params: {
  students: StudentRecord[];
  diaryEntries: DailyDiaryEntry[];
  limitPerCategory?: number;
}): {
  topAcademic: CertificateNominee[];
  topBehavior: CertificateNominee[];
} {
  const { students, diaryEntries, limitPerCategory = 5 } = params;

  const topAcademic: CertificateNominee[] = students
    .filter((s) => studentHasGrades(s))
    .map((s) => {
      const total = s.subjects.reduce(
        (acc, subj) =>
          acc +
          (Number(subj.term1Coursework) || 0) +
          (Number(subj.term1Exam) || 0) +
          (Number(subj.term2Coursework) || 0) +
          (Number(subj.term2Exam) || 0),
        0
      );
      const max = s.subjects.length * 100;
      const pct = max > 0 ? Number(((total / max) * 100).toFixed(1)) : 0;
      return { student: s, pct };
    })
    .filter((item) => item.pct >= 80)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, limitPerCategory)
    .map((item, idx) => ({
      seatNumber: item.student.seatNumber,
      studentName: item.student.name,
      grade: item.student.grade,
      academicYear: item.student.academicYear,
      category: 'academic' as const,
      badgeLabel: idx === 0 ? 'المركز الأول' : `تفوق علمي (${item.pct}%)`,
      reasonText: `لتفوقه العلمي وتميزه الدراسي وحصوله على نسبة ${item.pct}% للعام الدراسي ${item.student.academicYear}.`,
      metricScore: item.pct,
    }));

  const meritMap = new Map<string, { points: number; badges: Set<string> }>();
  for (const entry of diaryEntries) {
    const prev = meritMap.get(entry.seatNumber) || { points: 0, badges: new Set<string>() };
    prev.points += Number(entry.meritPoints) || 0;
    if (entry.badge) prev.badges.add(entry.badge);
    meritMap.set(entry.seatNumber, prev);
  }

  const topBehavior: CertificateNominee[] = students
    .map((s) => {
      const stats = meritMap.get(s.seatNumber);
      const points = stats?.points || 0;
      const badges = stats ? Array.from(stats.badges) : [];
      return { student: s, points, badges };
    })
    .filter((item) => item.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, limitPerCategory)
    .map((item) => ({
      seatNumber: item.student.seatNumber,
      studentName: item.student.name,
      grade: item.student.grade,
      academicYear: item.student.academicYear,
      category: 'behavior' as const,
      badgeLabel: item.badges[0] || `${item.points} نقطة تميز`,
      reasonText: `لانضباطه المثالي وتميزه السلوكي ومشاركته الفاعلة برصيد ${item.points} نقطة تميز في دفتر المتابعة اليومي.`,
      metricScore: item.points,
    }));

  return { topAcademic, topBehavior };
}

/**
 * Resolves whether a school is permitted to build & publish a custom Android APK app.
 * Per-school override (boolean) always takes precedence over the plan flag; otherwise
 * falls back to the school's matching SubscriptionPlanConfig.allowCustomMobileApp.
 */
export function canSchoolUseCustomMobileApp(
  school: Pick<School, 'plan' | 'allowCustomMobileAppOverride'>,
  plans: Array<Pick<SubscriptionPlanConfig, 'name' | 'allowCustomMobileApp'>>
): boolean {
  if (typeof school.allowCustomMobileAppOverride === 'boolean') {
    return school.allowCustomMobileAppOverride;
  }
  const matchedPlan = plans.find((p) => p.name === school.plan);
  if (matchedPlan && typeof matchedPlan.allowCustomMobileApp === 'boolean') {
    return matchedPlan.allowCustomMobileApp;
  }
  // Safe default: only highest tier ('المؤسسية') if no explicit plan record matches
  return school.plan === 'المؤسسية';
}

/**
 * Strict visibility rule for the school homepage "Download Android App" button.
 */
export function shouldShowSchoolApkDownloadButton(params: {
  allowCustomMobileApp: boolean;
  androidApkUrl?: string | null;
}): boolean {
  const url = typeof params.androidApkUrl === 'string' ? params.androidApkUrl.trim() : '';
  if (!params.allowCustomMobileApp || !url) return false;
  return /^https?:\/\//i.test(url) || url.startsWith('/');
}

/**
 * Generates sequential official Student Transfer Certificate number: TRF-YYYY-NNNN.
 */
export function formatTransferCertificateNumber(
  sequence: number,
  year = new Date().getUTCFullYear()
): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `TRF-${year}-${String(safeSeq).padStart(4, '0')}`;
}

/**
 * Evaluates financial clearance for a student transfer request in Yemeni Riyal (ر.ي).
 */
export function evaluateFinancialClearance(
  unpaidBalanceYer: number,
  waivedByPrincipal = false
): {
  cleared: boolean;
  statusLabelAr: string;
} {
  const safeBalance = Math.max(0, Math.round(Number(unpaidBalanceYer) || 0));
  if (safeBalance === 0) {
    return { cleared: true, statusLabelAr: 'بريء الذمة مالياً — لا توجد مستحقات غير مسددة' };
  }
  if (waivedByPrincipal) {
    return {
      cleared: true,
      statusLabelAr: `تم الإعفاء / التأجيل بقرار مدير المدرسة (الرصيد السابق: ${formatYerCurrency(safeBalance)})`,
    };
  }
  return {
    cleared: false,
    statusLabelAr: `عليه مستحقات غير مسددة بقيمة ${formatYerCurrency(safeBalance)}`,
  };
}

/**
 * Builds verification QR payload for an approved official Transfer Certificate.
 */
export function buildTransferQrPayload(
  req: Pick<
    StudentTransferRequest,
    'certificateNumber' | 'studentSeatNumber' | 'schoolName' | 'targetSchoolName' | 'academicYear'
  >
): string {
  return [
    'NAJAH-TRANSFER',
    req.certificateNumber || 'PENDING',
    req.studentSeatNumber,
    req.schoolName,
    `-> ${req.targetSchoolName}`,
    req.academicYear,
  ].join(' | ');
}

// ────────────────────────────────────────────────────────────
// Part 1: 100% Automated 4-Source Continuous Assessment Engine
// ────────────────────────────────────────────────────────────
export const DEFAULT_CONTINUOUS_ASSESSMENT_WEIGHTS: ContinuousAssessmentWeights = {
  monthlyExamsWeight: 10,
  homeworkWeight: 4,
  attendanceWeight: 3,
  behaviorWeight: 3,
};

export function normalizeAssessmentWeights(
  input?: Partial<ContinuousAssessmentWeights> | null
): ContinuousAssessmentWeights {
  if (!input) return { ...DEFAULT_CONTINUOUS_ASSESSMENT_WEIGHTS };
  const monthlyExamsWeight = Math.max(0, Math.min(20, Number(input.monthlyExamsWeight ?? 10) || 0));
  const homeworkWeight = Math.max(0, Math.min(20, Number(input.homeworkWeight ?? 4) || 0));
  const attendanceWeight = Math.max(0, Math.min(20, Number(input.attendanceWeight ?? 3) || 0));
  const behaviorWeight = Math.max(0, Math.min(20, Number(input.behaviorWeight ?? 3) || 0));
  const sum = monthlyExamsWeight + homeworkWeight + attendanceWeight + behaviorWeight;
  if (sum <= 0) return { ...DEFAULT_CONTINUOUS_ASSESSMENT_WEIGHTS };
  return {
    monthlyExamsWeight: Math.round(monthlyExamsWeight * 10) / 10,
    homeworkWeight: Math.round(homeworkWeight * 10) / 10,
    attendanceWeight: Math.round(attendanceWeight * 10) / 10,
    behaviorWeight: Math.round(behaviorWeight * 10) / 10,
  };
}

export interface AutomatedContinuousAssessmentResult {
  monthlyExamsScore: number;
  homeworkScore: number;
  attendanceScore: number;
  behaviorScore: number;
  rawTotal: number;
  netOutOf20: number;
  weights: ContinuousAssessmentWeights;
  sources: {
    monthlyExamCount: number;
    monthlyExamAverageOutOf20: number;
    onlineHomeworkCount: number;
    diaryHomeworkDone: number;
    diaryHomeworkMissed: number;
    attendanceLogCount: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    meritPoints: number;
    positiveDiaryCount: number;
    negativeDiaryCount: number;
  };
  breakdownLabelAr: string;
}

/**
 * 100% Automated Continuous Assessment Calculation Engine (`صافي المحصلة التلقائي من 20`):
 * Pulls and scales 4 sources per student & subject:
 *  1. Monthly Exams (month1/month2/month3 recorded out of 20)
 *  2. Homework (online HomeworkSubmission + Daily Follow-Up Diary homework tags)
 *  3. Attendance (Smart Attendance logs, falling back to student.attendanceRate)
 *  4. Behavior & Participation (Daily Follow-Up Diary merit points & positive/negative tags)
 * Scales cleanly to configurable school weights (default 10 + 4 + 3 + 3 = 20) and rounds .5 up.
 */
export function computeAutomatedContinuousAssessment(params: {
  student: Pick<StudentRecord, 'seatNumber' | 'attendanceRate'>;
  subjectId: string;
  semester: AcademicSemester;
  assessmentBreakdown?: Partial<MonthlyAssessmentBreakdown> | null;
  fallbackCourseworkOutOf20?: number;
  homeworks?: HomeworkItem[];
  homeworkSubmissions?: HomeworkSubmission[];
  attendanceLogs?: AttendanceLogEntry[];
  diaryEntries?: DailyDiaryEntry[];
  weights?: Partial<ContinuousAssessmentWeights> | null;
}): AutomatedContinuousAssessmentResult {
  const {
    student,
    subjectId,
    semester,
    assessmentBreakdown,
    fallbackCourseworkOutOf20 = 0,
    homeworks = [],
    homeworkSubmissions = [],
    attendanceLogs = [],
    diaryEntries = [],
    weights: rawWeights,
  } = params;

  const weights = normalizeAssessmentWeights(rawWeights);
  const weightSum =
    weights.monthlyExamsWeight +
    weights.homeworkWeight +
    weights.attendanceWeight +
    weights.behaviorWeight;

  // 1) Monthly Exams (average of recorded Month 1, Month 2, Month 3 out of 20)
  const monthCandidates: number[] = [];
  if (assessmentBreakdown) {
    for (const key of ['month1', 'month2', 'month3'] as const) {
      const val = assessmentBreakdown[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        monthCandidates.push(Math.max(0, Math.min(20, val)));
      }
    }
  }
  const hasMonthlyValues = monthCandidates.length > 0 && monthCandidates.some((n) => n > 0);
  const monthlyExamAverageOutOf20 = hasMonthlyValues
    ? monthCandidates.reduce((sum, v) => sum + v, 0) / monthCandidates.length
    : Math.max(0, Math.min(20, Number(fallbackCourseworkOutOf20) || 0));
  const monthlyExamCount = hasMonthlyValues
    ? monthCandidates.filter((n) => n > 0).length
    : monthCandidates.length;
  const monthlyExamsScore =
    Math.round(((monthlyExamAverageOutOf20 / 20) * weights.monthlyExamsWeight) * 10) / 10;

  // 2) Homework (online HomeworkSubmissions for this subject & semester + Daily Diary homework tags)
  const matchingHomeworkIds = new Set(
    homeworks
      .filter((hw) => hw.subjectId === subjectId && (!hw.semester || hw.semester === semester))
      .map((hw) => hw.id)
  );
  const subjectSubmissions = homeworkSubmissions.filter(
    (sub) =>
      sub.seatNumber === student.seatNumber &&
      (matchingHomeworkIds.size > 0
        ? matchingHomeworkIds.has(sub.homeworkId)
        : false) &&
      sub.maxScore > 0
  );
  const onlineHomeworkRatio =
    subjectSubmissions.length > 0
      ? subjectSubmissions.reduce(
          (acc, sub) => acc + Math.max(0, Math.min(1, sub.score / sub.maxScore)),
          0
        ) / subjectSubmissions.length
      : null;

  const studentDiary = diaryEntries.filter((e) => e.seatNumber === student.seatNumber);
  const diaryHomeworkDone = studentDiary.filter((e) => e.tags.includes('أنجز الواجب')).length;
  const diaryHomeworkMissed = studentDiary.filter((e) => e.tags.includes('لم يحل الواجب')).length;
  const totalDiaryHwTags = diaryHomeworkDone + diaryHomeworkMissed;
  const diaryHomeworkRatio =
    totalDiaryHwTags > 0 ? diaryHomeworkDone / totalDiaryHwTags : null;

  let combinedHomeworkRatio = 1.0;
  if (onlineHomeworkRatio !== null && diaryHomeworkRatio !== null) {
    combinedHomeworkRatio = onlineHomeworkRatio * 0.65 + diaryHomeworkRatio * 0.35;
  } else if (onlineHomeworkRatio !== null) {
    combinedHomeworkRatio = onlineHomeworkRatio;
  } else if (diaryHomeworkRatio !== null) {
    combinedHomeworkRatio = diaryHomeworkRatio;
  } else if (matchingHomeworkIds.size > 0) {
    // Homework assigned for this subject, student hasn't submitted yet -> baseline 50% until submitted
    combinedHomeworkRatio = 0.5;
  } else {
    // No homework logged yet -> fair neutral baseline 80%
    combinedHomeworkRatio = 0.8;
  }
  const homeworkScore =
    Math.round((Math.max(0, Math.min(1, combinedHomeworkRatio)) * weights.homeworkWeight) * 10) / 10;

  // 3) Attendance (Smart Attendance logs for student)
  const studentLogs = attendanceLogs.filter((l) => l.seatNumber === student.seatNumber);
  const presentCount = studentLogs.filter((l) => l.status === 'حاضر' || l.status === 'بعذر مقبول').length;
  const lateCount = studentLogs.filter((l) => l.status === 'متأخر').length;
  const absentCount = studentLogs.filter((l) => l.status === 'غائب').length;

  let attendanceRateRatio = 1;
  if (studentLogs.length > 0) {
    attendanceRateRatio = Math.max(0, Math.min(1, (presentCount + lateCount * 0.7) / studentLogs.length));
  } else {
    const fallbackRate = Number.isFinite(Number(student.attendanceRate))
      ? Number(student.attendanceRate)
      : 100;
    attendanceRateRatio = Math.max(0, Math.min(1, fallbackRate / 100));
  }
  const attendanceScore = Math.round((attendanceRateRatio * weights.attendanceWeight) * 10) / 10;

  // 4) Behavior & Participation (Daily Follow-Up Diary merit points & tags)
  const meritPoints = studentDiary.reduce((sum, e) => sum + (Number(e.meritPoints) || 0), 0);
  const positiveDiaryCount = studentDiary.filter((e) => e.tags.includes('متميز ومشارك')).length;
  const negativeDiaryCount = studentDiary.filter((e) =>
    e.tags.some((t) => t === 'ملاحظة سلوكية' || t === 'تأخر صباحي')
  ).length;
  // Baseline 80% of behavior weight; positive participation & merits push to 100%, negative notes deduct
  const behaviorRatio = Math.max(
    0,
    Math.min(
      1,
      0.8 +
        Math.min(0.2, meritPoints * 0.04 + positiveDiaryCount * 0.08) -
        Math.min(0.7, negativeDiaryCount * 0.15)
    )
  );
  const behaviorScore = Math.round((behaviorRatio * weights.behaviorWeight) * 10) / 10;

  const rawSum = monthlyExamsScore + homeworkScore + attendanceScore + behaviorScore;
  const scaledTo20 = weightSum > 0 && Math.abs(weightSum - 20) > 0.01 ? (rawSum / weightSum) * 20 : rawSum;
  const netOutOf20 = Math.max(0, Math.min(20, Math.round(scaledTo20)));

  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const breakdownLabelAr = `شهري: ${fmt(monthlyExamsScore)} + واجبات: ${fmt(homeworkScore)} + حضور: ${fmt(attendanceScore)} + سلوك: ${fmt(behaviorScore)} = صافي المحصلة: ${netOutOf20} / 20`;

  return {
    monthlyExamsScore,
    homeworkScore,
    attendanceScore,
    behaviorScore,
    rawTotal: Math.round(rawSum * 10) / 10,
    netOutOf20,
    weights,
    sources: {
      monthlyExamCount,
      monthlyExamAverageOutOf20: Math.round(monthlyExamAverageOutOf20 * 10) / 10,
      onlineHomeworkCount: subjectSubmissions.length,
      diaryHomeworkDone,
      diaryHomeworkMissed,
      attendanceLogCount: studentLogs.length,
      presentCount,
      lateCount,
      absentCount,
      meritPoints,
      positiveDiaryCount,
      negativeDiaryCount,
    },
    breakdownLabelAr,
  };
}

// ────────────────────────────────────────────────────────────
// Part 2: Smart Student ID Card Visual Template Engine
// ────────────────────────────────────────────────────────────
export const ID_CARD_THEME_PRESETS: Record<
  IdCardThemePreset,
  {
    labelAr: string;
    labelEn: string;
    primary: string;
    secondary: string;
    accent: string;
    surfaceBg: string;
  }
> = {
  royal_blue: {
    labelAr: 'الأزرق الملكي الكلاسيكي',
    labelEn: 'Classic Royal Blue',
    primary: '#1E3A8A',
    secondary: '#1E40AF',
    accent: '#D97706',
    surfaceBg: '#F8FAFC',
  },
  emerald_teal: {
    labelAr: 'الأخضر الزمردي الحديث',
    labelEn: 'Modern Emerald Teal',
    primary: '#0F4C5C',
    secondary: '#0F766E',
    accent: '#14B8A6',
    surfaceBg: '#F0FDFA',
  },
  prestige_gold: {
    labelAr: 'الذهبي الفاخر والأردوازي',
    labelEn: 'Prestige Gold & Slate',
    primary: '#1E293B',
    secondary: '#334155',
    accent: '#B45309',
    surfaceBg: '#FFFBEB',
  },
  school_brand: {
    labelAr: 'ألوان هوية المدرسة المخصصة',
    labelEn: 'Custom School Brand Colors',
    primary: '#0F766E',
    secondary: '#115E59',
    accent: '#D97706',
    surfaceBg: '#F8FAFC',
  },
};

export const DEFAULT_STUDENT_ID_CARD_TEMPLATE: StudentIdCardTemplate = {
  orientation: 'horizontal',
  themePreset: 'emerald_teal',
  borderStyle: 'solid',
  cornerRadius: 'rounded',
  patternStyle: 'dots',
  showSchoolLogoAndName: true,
  showStudentPhoto: true,
  femalePhotoPrivacyEmblem: true,
  showStudentName: true,
  showGradeAndSection: true,
  showSeatNumber: true,
  showAcademicId: true,
  showAcademicYear: true,
  showGuardianPhone: true,
  showQrCode: true,
  showPrincipalStamp: true,
  principalStampLabel: 'اعتماد إدارة المدرسة',
  footerNotice: 'بطاقة رسمية معتمدة — يرجى إبرازها عند بوابة المدرسة وقاعات الاختبارات',
};

export function normalizeIdCardTemplate(
  input?: Partial<StudentIdCardTemplate> | null
): StudentIdCardTemplate {
  const base = { ...DEFAULT_STUDENT_ID_CARD_TEMPLATE };
  if (!input || typeof input !== 'object') return base;
  const validOrientations = new Set(['horizontal', 'vertical']);
  const validThemes = new Set(['royal_blue', 'emerald_teal', 'prestige_gold', 'school_brand']);
  const validBorders = new Set(['solid', 'double', 'minimal', 'gradient']);
  const validRadii = new Set(['sharp', 'rounded', 'soft']);
  const validPatterns = new Set(['none', 'dots', 'grid', 'diamond']);

  return {
    orientation: validOrientations.has(String(input.orientation))
      ? (input.orientation as StudentIdCardTemplate['orientation'])
      : base.orientation,
    themePreset: validThemes.has(String(input.themePreset))
      ? (input.themePreset as StudentIdCardTemplate['themePreset'])
      : base.themePreset,
    borderStyle: validBorders.has(String(input.borderStyle))
      ? (input.borderStyle as StudentIdCardTemplate['borderStyle'])
      : base.borderStyle,
    cornerRadius: validRadii.has(String(input.cornerRadius))
      ? (input.cornerRadius as StudentIdCardTemplate['cornerRadius'])
      : base.cornerRadius,
    patternStyle: validPatterns.has(String(input.patternStyle))
      ? (input.patternStyle as StudentIdCardTemplate['patternStyle'])
      : base.patternStyle,
    customPrimaryColor:
      typeof input.customPrimaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.customPrimaryColor)
        ? input.customPrimaryColor
        : undefined,
    customAccentColor:
      typeof input.customAccentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.customAccentColor)
        ? input.customAccentColor
        : undefined,
    showSchoolLogoAndName:
      typeof input.showSchoolLogoAndName === 'boolean'
        ? input.showSchoolLogoAndName
        : base.showSchoolLogoAndName,
    showStudentPhoto:
      typeof input.showStudentPhoto === 'boolean' ? input.showStudentPhoto : base.showStudentPhoto,
    femalePhotoPrivacyEmblem:
      typeof input.femalePhotoPrivacyEmblem === 'boolean'
        ? input.femalePhotoPrivacyEmblem
        : base.femalePhotoPrivacyEmblem,
    showStudentName:
      typeof input.showStudentName === 'boolean' ? input.showStudentName : base.showStudentName,
    showGradeAndSection:
      typeof input.showGradeAndSection === 'boolean'
        ? input.showGradeAndSection
        : base.showGradeAndSection,
    showSeatNumber:
      typeof input.showSeatNumber === 'boolean' ? input.showSeatNumber : base.showSeatNumber,
    showAcademicId:
      typeof input.showAcademicId === 'boolean' ? input.showAcademicId : base.showAcademicId,
    showAcademicYear:
      typeof input.showAcademicYear === 'boolean' ? input.showAcademicYear : base.showAcademicYear,
    showGuardianPhone:
      typeof input.showGuardianPhone === 'boolean'
        ? input.showGuardianPhone
        : base.showGuardianPhone,
    showQrCode: typeof input.showQrCode === 'boolean' ? input.showQrCode : base.showQrCode,
    showPrincipalStamp:
      typeof input.showPrincipalStamp === 'boolean'
        ? input.showPrincipalStamp
        : base.showPrincipalStamp,
    principalStampLabel:
      typeof input.principalStampLabel === 'string' && input.principalStampLabel.trim()
        ? input.principalStampLabel.trim().slice(0, 60)
        : base.principalStampLabel,
    principalSignatureUrl:
      typeof input.principalSignatureUrl === 'string' && input.principalSignatureUrl.trim()
        ? input.principalSignatureUrl.trim()
        : undefined,
    footerNotice:
      typeof input.footerNotice === 'string'
        ? input.footerNotice.trim().slice(0, 140)
        : base.footerNotice,
  };
}

/**
 * Resolves the portrait photo for a student ID card with privacy fallback:
 * - Female students with privacy emblem enabled display the school crest emblem.
 * - Otherwise picks student.avatarUrl || student.photo || student.photoDataUrl.
 */
export function resolveStudentCardPhoto(
  student: Pick<StudentRecord, 'gender' | 'avatarUrl' | 'photo' | 'photoDataUrl'>,
  template: Pick<StudentIdCardTemplate, 'femalePhotoPrivacyEmblem'>
): { src: string | null; mode: 'photo' | 'crest_privacy' | 'default_avatar' } {
  if (student.gender === 'أنثى' && template.femalePhotoPrivacyEmblem) {
    return { src: null, mode: 'crest_privacy' };
  }
  const candidate = [student.avatarUrl, student.photo, student.photoDataUrl]
    .find((v) => typeof v === 'string' && v.trim().length > 0);
  if (candidate) {
    return { src: candidate.trim(), mode: 'photo' };
  }
  return { src: null, mode: 'default_avatar' };
}


