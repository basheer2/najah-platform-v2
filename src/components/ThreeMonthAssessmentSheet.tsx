import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, RotateCcw, Save } from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type {
  AcademicSemester,
  AttendanceLogEntry,
  DailyDiaryEntry,
  MonthlyAssessmentBreakdown,
  StudentEvaluation,
  StudentRecord,
  SubjectCatalogItem,
} from '../types';
import { matchesStudentSmartSearch } from '../utils/arabicSearch';
import {
  MAX_ASSESSMENT_SCORE,
  MAX_AUTO_ATT_BEHAVIOR_5,
  MAX_EXAM_SCORE,
  MAX_MONTHLY_EXAM_10,
  MAX_MONTHLY_HW_5,
  buildThreeMonthGridBreakdown,
  computeThreeMonthGridNet,
  extractThreeMonthGridValues,
  validateThreeMonthGridEntry,
} from '../utils/assessmentCalc';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { isProbablyNetworkError, queueOfflineAction } from '../utils/offlineSync';
import { computeAutoAttendanceBehaviorScore } from '../utils/schoolOperationsV2';

type FieldColKey = 'm1Exam' | 'm1Hw' | 'm2Exam' | 'm2Hw' | 'm3Exam' | 'm3Hw';

const ORDERED_COLS: FieldColKey[] = ['m1Exam', 'm1Hw', 'm2Exam', 'm2Hw', 'm3Exam', 'm3Hw'];

interface RowDraftStrings {
  m1Exam: string;
  m1Hw: string;
  m2Exam: string;
  m2Hw: string;
  m3Exam: string;
  m3Hw: string;
}

interface ThreeMonthAssessmentSheetProps {
  token: string;
  saveEndpoint: '/api/teacher/assessment/bulk' | '/api/control/grades/bulk' | '/api/principal/grades/bulk';
  students: StudentRecord[];
  subjectOptions: SubjectCatalogItem[];
  selectedSubjectId: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  searchQuery: string;
  canMutateScores: boolean;
  isPeriodLocked: boolean;
  isTeacherView?: boolean;
  attendanceLogs?: AttendanceLogEntry[];
  dailyDiaryEntries?: DailyDiaryEntry[];
  onDataUpdated: (payload: {
    students: StudentRecord[];
    allStudents?: StudentRecord[];
    evaluations?: Record<string, StudentEvaluation>;
  }) => void;
  onNotice: (msg: string) => void;
  onAuthError?: (status: number, message: string) => void;
}

function formatInputNum(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function parseDraftNumber(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  return num;
}

function isRowDirty(draft: RowDraftStrings, initial: RowDraftStrings): boolean {
  for (const k of ORDERED_COLS) {
    const a = parseDraftNumber(draft[k]);
    const b = parseDraftNumber(initial[k]);
    if (!Number.isFinite(a) || Math.abs(a - b) > 0.001) {
      return true;
    }
  }
  return false;
}

export const ThreeMonthAssessmentSheet: React.FC<ThreeMonthAssessmentSheetProps> = ({
  token,
  saveEndpoint,
  students,
  subjectOptions,
  selectedSubjectId,
  academicYear,
  semester,
  grade,
  searchQuery,
  canMutateScores,
  isPeriodLocked,
  isTeacherView = false,
  attendanceLogs = [],
  dailyDiaryEntries = [],
  onDataUpdated,
  onNotice,
  onAuthError,
}) => {
  const [activeMobileMonth, setActiveMobileMonth] = useState<1 | 2 | 3>(1);
  const [draftsBySeat, setDraftsBySeat] = useState<Record<string, RowDraftStrings>>({});
  const [saving, setSaving] = useState(false);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const isTerm1 = semester === 'الفصل الدراسي الأول';
  const subjectName = useMemo(
    () => subjectOptions.find((s) => s.id === selectedSubjectId)?.name || selectedSubjectId,
    [subjectOptions, selectedSubjectId]
  );

  // Filter cohort students matching academicYear, grade & instant search
  const cohortStudents = useMemo(() => {
    return students
      .filter((st) => {
        if (academicYear && st.academicYear !== academicYear) return false;
        if (grade && st.grade !== grade) return false;
        if (searchQuery.trim() && !matchesStudentSmartSearch(st, searchQuery)) return false;
        return true;
      })
      .sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, 'en', { numeric: true }));
  }, [students, academicYear, grade, searchQuery]);

  // Precompute baseline extracted values + live Auto Attendance & Behavior per student
  const baselineBySeat = useMemo(() => {
    const map: Record<
      string,
      {
        initialDraft: RowDraftStrings;
        autoAttBehavior: number;
        attendancePart: number;
        behaviorPart: number;
        currentFinalExam: number;
        netSaved: number;
      }
    > = {};

    for (const st of cohortStudents) {
      const subj = st.subjects.find((s) => s.id === selectedSubjectId);
      const savedBreakdown = isTerm1 ? subj?.term1Assessment : subj?.term2Assessment;
      const savedCw = isTerm1 ? subj?.term1Coursework ?? 0 : subj?.term2Coursework ?? 0;
      const currentFinalExam = isTerm1 ? subj?.term1Exam ?? 0 : subj?.term2Exam ?? 0;

      const autoStats = computeAutoAttendanceBehaviorScore({
        seatNumber: st.seatNumber,
        attendanceLogs,
        diaryEntries: dailyDiaryEntries,
        fallbackAttendanceRate: st.attendanceRate,
      });

      const extracted = extractThreeMonthGridValues(
        savedBreakdown,
        savedCw,
        autoStats.totalOutOfFive
      );

      // Prefer live smart attendance & diary score unless already explicitly overridden
      const autoAttVal =
        savedBreakdown?.mode === 'three_month_grid' && savedBreakdown.attendance !== undefined
          ? Math.max(0, Math.min(MAX_AUTO_ATT_BEHAVIOR_5, autoStats.totalOutOfFive))
          : extracted.autoAttBehavior;

      map[st.seatNumber] = {
        initialDraft: {
          m1Exam: formatInputNum(extracted.m1Exam),
          m1Hw: formatInputNum(extracted.m1Hw),
          m2Exam: formatInputNum(extracted.m2Exam),
          m2Hw: formatInputNum(extracted.m2Hw),
          m3Exam: formatInputNum(extracted.m3Exam),
          m3Hw: formatInputNum(extracted.m3Hw),
        },
        autoAttBehavior: autoAttVal,
        attendancePart: autoStats.attendanceScore,
        behaviorPart: autoStats.behaviorScore,
        currentFinalExam,
        netSaved: savedCw,
      };
    }

    return map;
  }, [cohortStudents, selectedSubjectId, isTerm1, attendanceLogs, dailyDiaryEntries]);

  // Reset edited drafts when cohort selection or subject changes
  const contextKey = `${academicYear}|||${semester}|||${grade}|||${selectedSubjectId}`;
  useEffect(() => {
    setDraftsBySeat({});
  }, [contextKey]);

  const editable = canMutateScores && !isPeriodLocked;

  const getRowDraft = (seatNumber: string): RowDraftStrings => {
    return (
      draftsBySeat[seatNumber] ??
      baselineBySeat[seatNumber]?.initialDraft ?? {
        m1Exam: '0',
        m1Hw: '0',
        m2Exam: '0',
        m2Hw: '0',
        m3Exam: '0',
        m3Hw: '0',
      }
    );
  };

  const handleFieldChange = (seatNumber: string, colKey: FieldColKey, value: string) => {
    if (!editable) return;
    setDraftsBySeat((prev) => {
      const current =
        prev[seatNumber] ??
        baselineBySeat[seatNumber]?.initialDraft ?? {
          m1Exam: '0',
          m1Hw: '0',
          m2Exam: '0',
          m2Hw: '0',
          m3Exam: '0',
          m3Hw: '0',
        };
      return {
        ...prev,
        [seatNumber]: {
          ...current,
          [colKey]: value,
        },
      };
    });
  };

  const focusCell = (rowIdx: number, colKey: FieldColKey) => {
    if (rowIdx < 0 || rowIdx >= cohortStudents.length) return;
    const el = inputRefs.current[`${rowIdx}:${colKey}`];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colKey: FieldColKey
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusCell(rowIdx + 1, colKey);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusCell(rowIdx - 1, colKey);
    }
  };

  // Validate every student row and collect dirty rows
  const validationSummary = useMemo(() => {
    const errorsBySeat: Record<string, Record<string, string>> = {};
    const invalidMessages: string[] = [];
    const dirtySeats: string[] = [];

    for (const st of cohortStudents) {
      const base = baselineBySeat[st.seatNumber];
      if (!base) continue;
      const draft = draftsBySeat[st.seatNumber] ?? base.initialDraft;
      const dirty = isRowDirty(draft, base.initialDraft);
      if (dirty) {
        dirtySeats.push(st.seatNumber);
      }

      const check = validateThreeMonthGridEntry({
        m1Exam: draft.m1Exam.trim() === '' ? 0 : draft.m1Exam,
        m1Hw: draft.m1Hw.trim() === '' ? 0 : draft.m1Hw,
        m2Exam: draft.m2Exam.trim() === '' ? 0 : draft.m2Exam,
        m2Hw: draft.m2Hw.trim() === '' ? 0 : draft.m2Hw,
        m3Exam: draft.m3Exam.trim() === '' ? 0 : draft.m3Exam,
        m3Hw: draft.m3Hw.trim() === '' ? 0 : draft.m3Hw,
        autoAttBehavior: base.autoAttBehavior,
      });

      if (!check.valid) {
        errorsBySeat[st.seatNumber] = check.fieldErrors;
        if (invalidMessages.length < 4 && check.error) {
          invalidMessages.push(`جلوس ${st.seatNumber}: ${check.error}`);
        }
      }
    }

    return {
      errorsBySeat,
      invalidMessages,
      hasErrors: invalidMessages.length > 0,
      dirtySeats,
    };
  }, [cohortStudents, baselineBySeat, draftsBySeat]);

  const handleDiscardAll = () => {
    setDraftsBySeat({});
    onNotice('تم التراجع عن التعديلات غير المحفوظة.');
  };

  const handleSaveAll = async () => {
    if (!editable || saving) return;
    if (validationSummary.hasErrors) {
      onNotice(validationSummary.invalidMessages[0] || 'يوجد درجات خارج النطاق المسموح.');
      return;
    }

    // Save dirty rows, or if user clicked approve with unmodified synced attendance values, sync dirty rows (or all visible if none dirty and user explicitly commits)
    const targetSeats =
      validationSummary.dirtySeats.length > 0
        ? validationSummary.dirtySeats
        : cohortStudents.map((s) => s.seatNumber);

    if (targetSeats.length === 0) {
      onNotice('لا يوجد طلاب في هذا الصف لحفظ درجاتهم.');
      return;
    }

    const prepared = targetSeats.map((seatNumber) => {
      const base = baselineBySeat[seatNumber];
      const draft = getRowDraft(seatNumber);
      const inputs = {
        m1Exam: Number(draft.m1Exam.trim() || 0),
        m1Hw: Number(draft.m1Hw.trim() || 0),
        m2Exam: Number(draft.m2Exam.trim() || 0),
        m2Hw: Number(draft.m2Hw.trim() || 0),
        m3Exam: Number(draft.m3Exam.trim() || 0),
        m3Hw: Number(draft.m3Hw.trim() || 0),
        autoAttBehavior: base?.autoAttBehavior ?? 0,
      };
      const summary = computeThreeMonthGridNet(inputs);
      const breakdown: MonthlyAssessmentBreakdown = buildThreeMonthGridBreakdown(inputs);
      return {
        seatNumber,
        breakdown,
        netOutOf20: summary.netOutOf20,
      };
    });

    setSaving(true);
    const payload =
      saveEndpoint === '/api/teacher/assessment/bulk'
        ? {
            academicYear,
            semester,
            grade,
            subjectId: selectedSubjectId,
            updates: prepared.map((p) => ({
              seatNumber: p.seatNumber,
              breakdown: p.breakdown,
            })),
          }
        : {
            academicYear,
            semester,
            grade,
            updates: prepared.map((p) => ({
              seatNumber: p.seatNumber,
              subjectId: selectedSubjectId,
              coursework: p.netOutOf20,
              assessmentBreakdown: p.breakdown,
            })),
          };

    try {
      const res = await apiFetch<{
        updatedCount: number;
        students: StudentRecord[];
        allStudents?: StudentRecord[];
        evaluations?: Record<string, StudentEvaluation>;
      }>(
        saveEndpoint,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        token
      );

      onDataUpdated({
        students: res.students,
        allStudents: res.allStudents,
        evaluations: res.evaluations,
      });
      setDraftsBySeat({});
      emitSaveFeedback(
        'success',
        `تم حفظ واعتماد محصلة مادة ${subjectName} (${prepared.length} طالب)`
      );
      onNotice(
        `تم حفظ واعتماد محصلة مادة ${subjectName} لعدد ${prepared.length} طالب بنجاح.`
      );
    } catch (err) {
      if (isProbablyNetworkError(err)) {
        await queueOfflineAction({
          type: 'assessment_bulk',
          endpoint: saveEndpoint,
          method: 'POST',
          payload: payload as Record<string, unknown>,
        });
        emitSaveFeedback(
          'success',
          'وضع عدم الاتصال: تم حفظ التعديلات محلياً وستتم مزامنتها تلقائياً عند عودة الإنترنت.'
        );
        onNotice(
          'وضع عدم الاتصال: تم حفظ درجات المحصلة محلياً وسيتم إرسالها للخادم فور عودة الاتصال.'
        );
      } else if (err instanceof ApiError) {
        if (err.status === 401 && onAuthError) {
          onAuthError(err.status, err.message);
        } else {
          onNotice(err.message);
        }
      } else {
        onNotice('تعذر حفظ درجات المحصلة، يرجى المحاولة مجدداً.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (cohortStudents.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-8 text-center">
        <p className="font-label text-label-md text-light-on-surface">
          لا يوجد طلاب مطابقون للبحث في ({grade} — {academicYear}).
        </p>
        <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
          جرّب مسح نص البحث أو اختيار صف وعام دراسي آخر.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Compact Rules Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-body-sm text-light-on-surface-variant">
        <div className="flex flex-wrap items-center gap-2 font-body">
          <span className="font-label text-light-on-surface">كشف رصد المادة المنظم:</span>
          <span>متوسط اختبار 3 أشهر ({MAX_MONTHLY_EXAM_10})</span>
          <span aria-hidden="true">·</span>
          <span>متوسط واجبات 3 أشهر ({MAX_MONTHLY_HW_5})</span>
          <span aria-hidden="true">·</span>
          <span>الحضور والسلوك تلقائي ({MAX_AUTO_ATT_BEHAVIOR_5})</span>
          <span aria-hidden="true">=</span>
          <span className="font-label text-light-primary">
            صافي المحصلة ({MAX_ASSESSMENT_SCORE})
          </span>
        </div>
        {isTeacherView && (
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-amber-800">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>الاختبار النهائي ({MAX_EXAM_SCORE}) محجوز للكنترول</span>
          </span>
        )}
      </div>

      {/* Inline Validation Error Banner */}
      {validationSummary.hasErrors && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-red-900 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="font-body text-body-sm flex flex-col gap-0.5">
            <span className="font-label font-semibold">
              يرجى تصحيح القيم الخارجة عن النطاق (الاختبار 0–10 · الواجبات 0–5):
            </span>
            <span>{validationSummary.invalidMessages.join(' | ')}</span>
          </div>
        </div>
      )}

      {/* Desktop Structured 3-Month Grouped Spreadsheet */}
      <div className="hidden md:block w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface">
              <th
                rowSpan={2}
                className="px-2.5 py-2 font-label text-label-sm whitespace-nowrap border-l border-light-outline-variant w-24"
              >
                رقم الجلوس
              </th>
              <th
                rowSpan={2}
                className="px-3 py-2 font-label text-label-sm whitespace-nowrap border-l border-light-outline-variant min-w-[170px]"
              >
                اسم الطالب الكامل
              </th>
              <th
                colSpan={2}
                className="px-2 py-1.5 font-label text-label-sm text-center border-l border-b border-light-outline-variant bg-slate-50/70"
              >
                الشهر الأول
              </th>
              <th
                colSpan={2}
                className="px-2 py-1.5 font-label text-label-sm text-center border-l border-b border-light-outline-variant bg-teal-50/40"
              >
                الشهر الثاني
              </th>
              <th
                colSpan={2}
                className="px-2 py-1.5 font-label text-label-sm text-center border-l border-b border-light-outline-variant bg-slate-50/70"
              >
                الشهر الثالث
              </th>
              <th
                rowSpan={2}
                className="px-2.5 py-2 font-label text-label-sm text-center whitespace-nowrap border-l border-light-outline-variant"
              >
                <div>الحضور والسلوك</div>
                <div className="text-[11px] font-normal text-light-on-surface-variant">
                  تلقائي (5)
                </div>
              </th>
              <th
                rowSpan={2}
                className="px-3 py-2 font-label text-label-sm text-center whitespace-nowrap bg-emerald-50/60 text-emerald-900"
              >
                صافي المحصلة (20)
              </th>
              {isTeacherView && (
                <th
                  rowSpan={2}
                  className="px-2.5 py-2 font-label text-label-sm text-center whitespace-nowrap border-r border-light-outline-variant text-light-on-surface-variant"
                >
                  النهائي (30)
                </th>
              )}
            </tr>
            <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-slate-50/70">
                اختبار ش1 (10)
              </th>
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-slate-50/70">
                واجبات ش1 (5)
              </th>
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-teal-50/40">
                اختبار ش2 (10)
              </th>
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-teal-50/40">
                واجبات ش2 (5)
              </th>
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-slate-50/70">
                اختبار ش3 (10)
              </th>
              <th className="px-1.5 py-1.5 font-label text-[11px] text-center whitespace-nowrap border-l border-light-outline-variant bg-slate-50/70">
                واجبات ش3 (5)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {cohortStudents.map((st, rowIdx) => {
              const base = baselineBySeat[st.seatNumber];
              const draft = getRowDraft(st.seatNumber);
              const dirty = base ? isRowDirty(draft, base.initialDraft) : false;
              const seatErrors = validationSummary.errorsBySeat[st.seatNumber] || {};

              const liveSummary = computeThreeMonthGridNet({
                m1Exam: Number(draft.m1Exam.trim() || 0),
                m1Hw: Number(draft.m1Hw.trim() || 0),
                m2Exam: Number(draft.m2Exam.trim() || 0),
                m2Hw: Number(draft.m2Hw.trim() || 0),
                m3Exam: Number(draft.m3Exam.trim() || 0),
                m3Hw: Number(draft.m3Hw.trim() || 0),
                autoAttBehavior: base?.autoAttBehavior ?? 0,
              });

              const renderInputCell = (
                colKey: FieldColKey,
                maxVal: number,
                colLabel: string,
                tintClass = ''
              ) => {
                const hasError = Boolean(seatErrors[colKey]);
                return (
                  <td
                    key={colKey}
                    className={`px-1.5 py-1.5 text-center border-l border-light-outline-variant ${tintClass}`}
                  >
                    <input
                      ref={(el) => {
                        inputRefs.current[`${rowIdx}:${colKey}`] = el;
                      }}
                      type="text"
                      inputMode="decimal"
                      aria-label={`${st.name} - ${colLabel}`}
                      disabled={!editable}
                      value={draft[colKey]}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => handleFieldChange(st.seatNumber, colKey, e.target.value)}
                      onKeyDown={(e) => handleCellKeyDown(e, rowIdx, colKey)}
                      className={`w-16 px-1.5 py-1 rounded border text-center font-label text-label-md tabular-nums transition-colors focus:outline-none disabled:opacity-55 ${
                        hasError
                          ? 'border-red-500 bg-red-50 text-red-900 focus:border-red-600'
                          : dirty
                            ? 'border-teal-500 bg-white text-light-on-surface focus:border-light-primary'
                            : 'border-light-outline-variant bg-white text-light-on-surface focus:border-light-primary'
                      }`}
                      placeholder={`0-${maxVal}`}
                    />
                  </td>
                );
              };

              return (
                <tr
                  key={st.seatNumber}
                  className={`transition-colors hover:bg-light-surface-container-low/50 ${
                    dirty ? 'bg-teal-50/25' : ''
                  }`}
                >
                  <td className="px-2.5 py-1.5 font-label text-label-sm text-light-on-surface-variant tabular-nums whitespace-nowrap border-l border-light-outline-variant">
                    {st.seatNumber}
                  </td>
                  <td className="px-3 py-1.5 font-label text-label-md text-light-on-surface whitespace-nowrap border-l border-light-outline-variant">
                    <span>{st.name}</span>
                    {st.classSection && (
                      <span className="text-[11px] font-normal text-light-on-surface-variant mr-1.5">
                        ({st.classSection})
                      </span>
                    )}
                  </td>
                  {renderInputCell('m1Exam', MAX_MONTHLY_EXAM_10, 'اختبار ش1')}
                  {renderInputCell('m1Hw', MAX_MONTHLY_HW_5, 'واجبات ش1')}
                  {renderInputCell('m2Exam', MAX_MONTHLY_EXAM_10, 'اختبار ش2', 'bg-teal-50/20')}
                  {renderInputCell('m2Hw', MAX_MONTHLY_HW_5, 'واجبات ش2', 'bg-teal-50/20')}
                  {renderInputCell('m3Exam', MAX_MONTHLY_EXAM_10, 'اختبار ش3')}
                  {renderInputCell('m3Hw', MAX_MONTHLY_HW_5, 'واجبات ش3')}
                  <td
                    className="px-2.5 py-1.5 text-center whitespace-nowrap border-l border-light-outline-variant"
                    title={`حضور: ${base?.attendancePart ?? 0} + سلوك: ${base?.behaviorPart ?? 0}`}
                  >
                    <div className="font-label text-label-sm text-light-on-surface tabular-nums">
                      {liveSummary.autoAttBehaviorOutOf5} / {MAX_AUTO_ATT_BEHAVIOR_5}
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant tabular-nums">
                      حضور {base?.attendancePart ?? 0} · سلوك {base?.behaviorPart ?? 0}
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-center whitespace-nowrap bg-emerald-50/45">
                    <span
                      className={`font-label text-label-lg font-bold tabular-nums ${
                        seatErrors && Object.keys(seatErrors).length > 0
                          ? 'text-red-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      {liveSummary.netOutOf20} / {MAX_ASSESSMENT_SCORE}
                    </span>
                  </td>
                  {isTeacherView && (
                    <td className="px-2.5 py-1.5 text-center whitespace-nowrap border-r border-light-outline-variant text-light-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-label text-label-sm tabular-nums">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>
                          {base?.currentFinalExam ?? 0} / {MAX_EXAM_SCORE}
                        </span>
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Collapsible Month 1 / 2 / 3 Tabs View */}
      <div className="md:hidden flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="أشهر الفصل الدراسي"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant"
        >
          {([1, 2, 3] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={activeMobileMonth === m}
              onClick={() => setActiveMobileMonth(m)}
              className={`py-2 px-2 rounded-md font-label text-label-sm transition-colors cursor-pointer ${
                activeMobileMonth === m
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface hover:bg-light-surface'
              }`}
            >
              الشهر {m === 1 ? 'الأول' : m === 2 ? 'الثاني' : 'الثالث'}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          {cohortStudents.map((st) => {
            const base = baselineBySeat[st.seatNumber];
            const draft = getRowDraft(st.seatNumber);
            const dirty = base ? isRowDirty(draft, base.initialDraft) : false;
            const seatErrors = validationSummary.errorsBySeat[st.seatNumber] || {};

            const examKey: FieldColKey =
              activeMobileMonth === 1 ? 'm1Exam' : activeMobileMonth === 2 ? 'm2Exam' : 'm3Exam';
            const hwKey: FieldColKey =
              activeMobileMonth === 1 ? 'm1Hw' : activeMobileMonth === 2 ? 'm2Hw' : 'm3Hw';

            const liveSummary = computeThreeMonthGridNet({
              m1Exam: Number(draft.m1Exam.trim() || 0),
              m1Hw: Number(draft.m1Hw.trim() || 0),
              m2Exam: Number(draft.m2Exam.trim() || 0),
              m2Hw: Number(draft.m2Hw.trim() || 0),
              m3Exam: Number(draft.m3Exam.trim() || 0),
              m3Hw: Number(draft.m3Hw.trim() || 0),
              autoAttBehavior: base?.autoAttBehavior ?? 0,
            });

            return (
              <div
                key={st.seatNumber}
                className={`rounded-lg border p-3 bg-light-surface-container-lowest flex flex-col gap-2.5 ${
                  Object.keys(seatErrors).length > 0
                    ? 'border-red-400'
                    : dirty
                      ? 'border-teal-500'
                      : 'border-light-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-label text-label-md text-light-on-surface truncate">
                      {st.name}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      جلوس {st.seatNumber}
                      {st.classSection ? ` · شعبة ${st.classSection}` : ''}
                    </div>
                  </div>
                  <div className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-label text-label-md font-bold tabular-nums shrink-0">
                    {liveSummary.netOutOf20} / {MAX_ASSESSMENT_SCORE}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                      اختبار ش{activeMobileMonth} (0–{MAX_MONTHLY_EXAM_10})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={!editable}
                      value={draft[examKey]}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => handleFieldChange(st.seatNumber, examKey, e.target.value)}
                      className={`w-full px-2.5 py-2 rounded border text-center font-label text-label-md tabular-nums focus:outline-none disabled:opacity-55 ${
                        seatErrors[examKey]
                          ? 'border-red-500 bg-red-50 text-red-900'
                          : 'border-light-outline-variant bg-white'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                      واجبات ش{activeMobileMonth} (0–{MAX_MONTHLY_HW_5})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={!editable}
                      value={draft[hwKey]}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => handleFieldChange(st.seatNumber, hwKey, e.target.value)}
                      className={`w-full px-2.5 py-2 rounded border text-center font-label text-label-md tabular-nums focus:outline-none disabled:opacity-55 ${
                        seatErrors[hwKey]
                          ? 'border-red-500 bg-red-50 text-red-900'
                          : 'border-light-outline-variant bg-white'
                      }`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-on-surface-variant pt-1 border-t border-light-outline-variant tabular-nums">
                  <span>
                    الحضور والسلوك (تلقائي): {liveSummary.autoAttBehaviorOutOf5} / {MAX_AUTO_ATT_BEHAVIOR_5}
                  </span>
                  {isTeacherView && (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>النهائي: {base?.currentFinalExam ?? 0} / {MAX_EXAM_SCORE}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 z-20 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest/95 backdrop-blur-xs px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
          <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" />
          <span className="tabular-nums">
            {validationSummary.dirtySeats.length > 0
              ? `تم تعديل ${validationSummary.dirtySeats.length} من أصل ${cohortStudents.length} طالب`
              : `${cohortStudents.length} طالب في الكشف`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {validationSummary.dirtySeats.length > 0 && editable && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscardAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>تراجع</span>
            </button>
          )}
          <button
            type="button"
            disabled={!editable || saving || validationSummary.hasErrors}
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ واعتماد محصلة المادة'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
