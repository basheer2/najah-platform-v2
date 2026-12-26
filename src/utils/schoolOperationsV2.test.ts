import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AttendanceLogEntry,
  DailyDiaryEntry,
  HomeworkItem,
  HomeworkSubmission,
  StaffAttendanceLog,
  StaffCompensationProfile,
  StudentRecord,
} from '../types.ts';
import {
  buildTransferQrPayload,
  canSchoolUseCustomMobileApp,
  computeAutoAttendanceBehaviorScore,
  computeAutomatedContinuousAssessment,
  computeHybridContinuousAssessment,
  computeMonthlyPayrollRow,
  evaluateFinancialClearance,
  evaluatePromotionCohort,
  formatSalaryVoucherNumber,
  formatTransferCertificateNumber,
  formatYerCurrency,
  nominateStudentsForCertificates,
  normalizeAssessmentWeights,
  normalizeIdCardTemplate,
  resolveStudentCardPhoto,
  shouldShowSchoolApkDownloadButton,
  studentHasGrades,
} from './schoolOperationsV2.ts';

function makeStudent(overrides: Partial<StudentRecord>): StudentRecord {
  return {
    seatNumber: '1001',
    academicId: 'STU-1',
    name: 'طالب تجريبي',
    schoolName: 'مدرسة النور',
    grade: 'الصف السابع',
    classSection: 'أ',
    academicYear: '2025 - 2026',
    nationalId: '0101',
    birthDate: '2012-01-01',
    gender: 'ذكر',
    nationality: 'يمني',
    enrollmentStatus: 'active',
    admissionType: 'مستجد',
    behaviorScore: 100,
    attendanceRate: 100,
    guardian: {
      name: 'ولي أمر',
      relation: 'الأب',
      nationalId: '0102',
      phone: '770000000',
      email: 'p@example.com',
      address: 'صنعاء',
    },
    subjects: [],
    ...overrides,
  };
}

describe('schoolOperationsV2', () => {
  it('formats Yemeni Riyal and sequential salary voucher numbers', () => {
    assert.equal(formatYerCurrency(185000), '185,000 ر.ي');
    assert.equal(formatSalaryVoucherNumber(7, 2026), 'SAL-2026-0007');
  });

  it('calculates fixed monthly payroll net payable accurately with deductions and overtime', () => {
    const profile: StaffCompensationProfile = {
      staffId: 'usr-t1',
      schoolName: 'مدرسة النور',
      staffName: 'أ. طارق الحربي',
      roleTitle: 'معلم الفيزياء',
      roleKey: 'teacher',
      payType: 'fixed_monthly',
      baseMonthlySalaryYer: 150000,
      hourlyOrClassRateYer: 0,
      standardClassesPerMonth: 0,
      overtimeRateYer: 2500,
      absenceDeductionPerDayYer: 5000,
      updatedAt: '2026-01-01',
    };
    const logs: StaffAttendanceLog[] = [
      { id: '1', schoolName: 'مدرسة النور', staffId: 'usr-t1', staffName: 'أ. طارق الحربي', date: '2026-01-02', status: 'حاضر', recordedBy: 'المدير', createdAt: '' },
      { id: '2', schoolName: 'مدرسة النور', staffId: 'usr-t1', staffName: 'أ. طارق الحربي', date: '2026-01-03', status: 'غياب بدون عذر', recordedBy: 'المدير', createdAt: '' },
      { id: '3', schoolName: 'مدرسة النور', staffId: 'usr-t1', staffName: 'أ. طارق الحربي', date: '2026-01-04', status: 'غياب بدون عذر', recordedBy: 'المدير', createdAt: '' },
      { id: '4', schoolName: 'مدرسة النور', staffId: 'usr-t1', staffName: 'أ. طارق الحربي', date: '2026-01-05', status: 'إجازة بعذر', recordedBy: 'المدير', createdAt: '' },
    ];
    const row = computeMonthlyPayrollRow({
      profile,
      month: '2026-01',
      attendanceLogs: logs,
      adjustment: {
        id: 'adj-1',
        schoolName: 'مدرسة النور',
        staffId: 'usr-t1',
        month: '2026-01',
        extraClassesCount: 4, // +10,000
        bonusesYer: 15000, // +15,000
        advancesLoansYer: 20000, // -20,000
        manualDeductionYer: 0,
        updatedAt: '2026-01-10',
      },
    });
    assert.equal(row.baseSalaryYer, 150000);
    assert.equal(row.overtimeAmountYer, 10000);
    assert.equal(row.bonusesYer, 15000);
    assert.equal(row.absenceDeductionYer, 10000); // 2 * 5000
    assert.equal(row.netPayableYer, 145000); // 175000 - 30000
  });

  it('computes hourly/per-class payroll cleanly', () => {
    const profile: StaffCompensationProfile = {
      staffId: 'usr-t2',
      schoolName: 'مدرسة النور',
      staffName: 'أ. سارة',
      roleTitle: 'معلمة',
      roleKey: 'teacher',
      payType: 'hourly_class',
      baseMonthlySalaryYer: 0,
      hourlyOrClassRateYer: 3000,
      standardClassesPerMonth: 40,
      overtimeRateYer: 3500,
      absenceDeductionPerDayYer: 3000,
      updatedAt: '2026-01-01',
    };
    const row = computeMonthlyPayrollRow({
      profile,
      month: '2026-01',
      attendanceLogs: [],
      adjustment: {
        id: 'adj-2',
        schoolName: 'مدرسة النور',
        staffId: 'usr-t2',
        month: '2026-01',
        extraClassesCount: 2,
        bonusesYer: 0,
        advancesLoansYer: 5000,
        manualDeductionYer: 0,
        updatedAt: '2026-01-10',
      },
    });
    assert.equal(row.baseSalaryYer, 120000);
    assert.equal(row.overtimeAmountYer, 7000);
    assert.equal(row.netPayableYer, 122000);
  });

  it('computes hybrid continuous assessment summing manual exams + homework + auto attendance/behavior', () => {
    const attendanceLogs: AttendanceLogEntry[] = [
      { id: 'a1', seatNumber: '204815', schoolName: 'مدرسة النور', date: '2026-01-01', status: 'حاضر', note: '', recordedBy: 'مشرف' },
      { id: 'a2', seatNumber: '204815', schoolName: 'مدرسة النور', date: '2026-01-02', status: 'حاضر', note: '', recordedBy: 'مشرف' },
    ];
    const diaryEntries: DailyDiaryEntry[] = [
      {
        id: 'd1',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        seatNumber: '204815',
        studentName: 'يوسف',
        grade: 'الثالث الثانوي',
        classSection: 'أ',
        date: '2026-01-02',
        tags: ['متميز ومشارك'],
        note: 'متميز',
        meritPoints: 5,
        badge: 'نجم المشاركة',
        recordedBy: 'معلم',
        recordedByRole: 'teacher',
        createdAt: '',
      },
    ];
    const auto = computeAutoAttendanceBehaviorScore({
      seatNumber: '204815',
      attendanceLogs,
      diaryEntries,
    });
    assert.equal(auto.attendanceScore, 2.5);
    assert.equal(auto.behaviorScore, 2.5);
    assert.equal(auto.totalOutOfFive, 5);

    const hybrid = computeHybridContinuousAssessment({
      monthlyExamsOutOf10: 8.6,
      homeworkOutOf5: 4,
      autoAttendanceBehaviorOutOf5: auto.totalOutOfFive,
    });
    assert.equal(hybrid.netOutOf20, 18); // Math.round(8.6 + 4 + 5) = 18
  });

  it('enforces strict pass-all-subjects promotion condition and blocks ungraded students', () => {
    const passedAll = makeStudent({
      seatNumber: '1',
      name: 'ناجح بالكامل',
      subjects: [
        { id: 'arabic', name: 'العربية', term1Coursework: 18, term1Exam: 25, term2Coursework: 17, term2Exam: 24 },
        { id: 'math', name: 'الرياضيات', term1Coursework: 15, term1Exam: 20, term2Coursework: 14, term2Exam: 18 },
      ],
    });
    const failedOne = makeStudent({
      seatNumber: '2',
      name: 'راسب بمادة',
      subjects: [
        { id: 'arabic', name: 'العربية', term1Coursework: 18, term1Exam: 25, term2Coursework: 17, term2Exam: 24 },
        { id: 'math', name: 'الرياضيات', term1Coursework: 8, term1Exam: 10, term2Coursework: 9, term2Exam: 11 },
      ],
    });
    const noGradesYet = makeStudent({
      seatNumber: '3',
      name: 'طالب جديد',
      subjects: [],
      gradesPending: true,
    });

    assert.equal(studentHasGrades(noGradesYet), false);

    const preview = evaluatePromotionCohort({
      students: [passedAll, failedOne, noGradesYet],
      completedAcademicYear: '2025 - 2026',
      sourceGrade: 'الصف السابع',
      termPassThreshold: 25,
    });

    assert.equal(preview.find((p) => p.seatNumber === '1')?.eligible, true);
    assert.equal(preview.find((p) => p.seatNumber === '2')?.eligible, false);
    assert.deepEqual(preview.find((p) => p.seatNumber === '2')?.failedSubjects, ['الرياضيات']);
    assert.equal(preview.find((p) => p.seatNumber === '3')?.eligible, false);
  });

  it('nominates top academic and behavior students automatically for certificates', () => {
    const st1 = makeStudent({
      seatNumber: '1',
      name: 'الأول علمياً',
      subjects: [
        { id: 'math', name: 'الرياضيات', term1Coursework: 20, term1Exam: 29, term2Coursework: 20, term2Exam: 28 },
      ],
    });
    const st2 = makeStudent({
      seatNumber: '2',
      name: 'الأول سلوكياً',
      subjects: [],
    });
    const diary: DailyDiaryEntry[] = [
      {
        id: 'd1',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        seatNumber: '2',
        studentName: 'الأول سلوكياً',
        grade: 'الصف السابع',
        classSection: 'أ',
        date: '2026-01-01',
        tags: ['متميز ومشارك'],
        note: 'قدوة حسنة',
        meritPoints: 12,
        badge: 'نجم الانضباط',
        recordedBy: 'مدير',
        recordedByRole: 'principal',
        createdAt: '',
      },
    ];
    const nominated = nominateStudentsForCertificates({ students: [st1, st2], diaryEntries: diary });
    assert.equal(nominated.topAcademic.length, 1);
    assert.equal(nominated.topAcademic[0].seatNumber, '1');
    assert.equal(nominated.topBehavior.length, 1);
    assert.equal(nominated.topBehavior[0].seatNumber, '2');
  });

  it('gates custom Android app access by plan flag and per-school override', () => {
    const plans = [
      { name: 'الأساسية', allowCustomMobileApp: false },
      { name: 'المتقدمة', allowCustomMobileApp: false },
      { name: 'المؤسسية', allowCustomMobileApp: true },
    ];
    assert.equal(canSchoolUseCustomMobileApp({ plan: 'الأساسية', allowCustomMobileAppOverride: null }, plans), false);
    assert.equal(canSchoolUseCustomMobileApp({ plan: 'المؤسسية', allowCustomMobileAppOverride: null }, plans), true);
    assert.equal(canSchoolUseCustomMobileApp({ plan: 'الأساسية', allowCustomMobileAppOverride: true }, plans), true);
    assert.equal(canSchoolUseCustomMobileApp({ plan: 'المؤسسية', allowCustomMobileAppOverride: false }, plans), false);

    assert.equal(
      shouldShowSchoolApkDownloadButton({ allowCustomMobileApp: true, androidApkUrl: 'https://example.com/app.apk' }),
      true
    );
    assert.equal(
      shouldShowSchoolApkDownloadButton({ allowCustomMobileApp: false, androidApkUrl: 'https://example.com/app.apk' }),
      false
    );
    assert.equal(
      shouldShowSchoolApkDownloadButton({ allowCustomMobileApp: true, androidApkUrl: '' }),
      false
    );
  });

  it('evaluates student financial clearance and generates transfer certificate codes', () => {
    assert.equal(formatTransferCertificateNumber(12, 2026), 'TRF-2026-0012');
    assert.equal(evaluateFinancialClearance(0, false).cleared, true);
    assert.equal(evaluateFinancialClearance(35000, false).cleared, false);
    assert.equal(evaluateFinancialClearance(35000, true).cleared, true);
    const qr = buildTransferQrPayload({
      certificateNumber: 'TRF-2026-0012',
      studentSeatNumber: '402195',
      schoolName: 'مدرسة النور',
      targetSchoolName: 'مدارس الأمل',
      academicYear: '2025 - 2026',
    });
    assert.ok(qr.includes('TRF-2026-0012'));
    assert.ok(qr.includes('402195'));
  });

  it('computes 100% automated 4-source continuous assessment with weights and .5 rounding', () => {
    const st = makeStudent({ seatNumber: '5001', attendanceRate: 100 });
    const homeworks: HomeworkItem[] = [
      {
        id: 'hw-1',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        semester: 'الفصل الدراسي الأول',
        grade: 'الصف السابع',
        classSection: '',
        subjectId: 'math',
        subjectName: 'الرياضيات',
        kind: 'homework',
        title: 'واجب الجبر',
        description: '',
        dueDate: '2026-01-10',
        maxScore: 10,
        assessmentMonth: 1,
        createdByUserId: 'u1',
        createdByName: 'معلم',
        createdAt: '',
      },
    ];
    const submissions: HomeworkSubmission[] = [
      {
        id: 'sub-1',
        homeworkId: 'hw-1',
        schoolName: 'مدرسة النور',
        seatNumber: '5001',
        studentName: 'طالب',
        grade: 'الصف السابع',
        classSection: 'أ',
        score: 9,
        maxScore: 10,
        graded: true,
        syncedToAssessment: false,
        submittedAt: '',
      },
    ];
    const logs: AttendanceLogEntry[] = [
      { id: 'l1', seatNumber: '5001', schoolName: 'مدرسة النور', date: '2026-01-05', status: 'حاضر', note: '', recordedBy: 'مشرف' },
      { id: 'l2', seatNumber: '5001', schoolName: 'مدرسة النور', date: '2026-01-06', status: 'حاضر', note: '', recordedBy: 'مشرف' },
    ];
    const diary: DailyDiaryEntry[] = [
      {
        id: 'd-hw',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        seatNumber: '5001',
        studentName: 'طالب',
        grade: 'الصف السابع',
        classSection: 'أ',
        date: '2026-01-05',
        tags: ['أنجز الواجب', 'متميز ومشارك'],
        note: 'ممتاز',
        meritPoints: 5,
        recordedBy: 'معلم',
        recordedByRole: 'teacher',
        createdAt: '',
      },
    ];

    const res = computeAutomatedContinuousAssessment({
      student: st,
      subjectId: 'math',
      semester: 'الفصل الدراسي الأول',
      assessmentBreakdown: { mode: 'exams_hw_att', month1: 18, month2: 18, month3: 18 },
      homeworks,
      homeworkSubmissions: submissions,
      attendanceLogs: logs,
      diaryEntries: diary,
    });
    // monthly: 9/10, hw: (0.9*0.65 + 1*0.35)*4 = 3.74 -> 3.7, att: 3/3, behavior: 3/3 => 18.7 -> 19
    assert.equal(res.monthlyExamsScore, 9);
    assert.equal(res.attendanceScore, 3);
    assert.equal(res.behaviorScore, 3);
    assert.equal(res.netOutOf20, 19);
    assert.ok(res.breakdownLabelAr.includes('19 / 20'));

    const customW = normalizeAssessmentWeights({
      monthlyExamsWeight: 8,
      homeworkWeight: 5,
      attendanceWeight: 4,
      behaviorWeight: 3,
    });
    assert.equal(customW.monthlyExamsWeight + customW.homeworkWeight + customW.attendanceWeight + customW.behaviorWeight, 20);
  });

  it('normalizes ID card templates and resolves student photos with female privacy fallback', () => {
    const tpl = normalizeIdCardTemplate({
      orientation: 'vertical',
      themePreset: 'prestige_gold',
      femalePhotoPrivacyEmblem: true,
    });
    assert.equal(tpl.orientation, 'vertical');
    assert.equal(tpl.themePreset, 'prestige_gold');

    const maleWithPhoto = resolveStudentCardPhoto(
      { gender: 'ذكر', avatarUrl: 'https://example.com/boy.jpg' },
      tpl
    );
    assert.equal(maleWithPhoto.mode, 'photo');
    assert.equal(maleWithPhoto.src, 'https://example.com/boy.jpg');

    const femalePrivacy = resolveStudentCardPhoto(
      { gender: 'أنثى', photoDataUrl: 'https://example.com/girl.jpg' },
      { femalePhotoPrivacyEmblem: true }
    );
    assert.equal(femalePrivacy.mode, 'crest_privacy');
    assert.equal(femalePrivacy.src, null);

    const femaleAllowed = resolveStudentCardPhoto(
      { gender: 'أنثى', photo: 'https://example.com/girl.jpg' },
      { femalePhotoPrivacyEmblem: false }
    );
    assert.equal(femaleAllowed.mode, 'photo');
  });
});
