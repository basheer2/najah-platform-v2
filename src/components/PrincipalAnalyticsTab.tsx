import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type { AiGradeAnalysisResult, StudentRecord } from '../types';
import { evaluateSubject } from '../utils/grading';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { normalizeYemeniPhone } from '../utils/localization';

interface PrincipalAnalyticsTabProps {
  token: string;
  students: StudentRecord[];
  grades: string[];
  academicYear: string;
}

export const PrincipalAnalyticsTab: React.FC<PrincipalAnalyticsTabProps> = ({
  token,
  students,
  grades,
  academicYear,
}) => {
  const { isEn, t, localizeGrade, localizeSubject } = useLocale();
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<AiGradeAnalysisResult | null>(null);

  // Instant local pass-rate chart metrics computed from current student records
  const localStats = useMemo(() => {
    const scoped = students.filter(
      (s) =>
        (!academicYear || s.academicYear === academicYear) &&
        (gradeFilter === 'all' || s.grade === gradeFilter) &&
        Array.isArray(s.subjects) &&
        s.subjects.length > 0
    );
    const buckets = new Map<string, { total: number; passed: number; sum: number }>();
    let passedStudents = 0;
    for (const st of scoped) {
      let studentPassedAll = true;
      for (const sub of st.subjects) {
        const evSub = evaluateSubject(sub);
        const key = evSub.name || evSub.id;
        const b = buckets.get(key) || { total: 0, passed: 0, sum: 0 };
        b.total += 1;
        if (evSub.passed) b.passed += 1;
        else studentPassedAll = false;
        b.sum += evSub.yearTotal;
        buckets.set(key, b);
      }
      if (studentPassedAll) passedStudents += 1;
    }
    const subjects = Array.from(buckets.entries())
      .map(([subject, b]) => ({
        subject,
        passRate: b.total > 0 ? Math.round((b.passed / b.total) * 100) : 0,
        avgScore: b.total > 0 ? Math.round(b.sum / b.total) : 0,
        count: b.total,
      }))
      .sort((a, b) => a.passRate - b.passRate);

    return {
      totalEvaluated: scoped.length,
      overallPassRate: scoped.length > 0 ? Math.round((passedStudents / scoped.length) * 100) : 0,
      subjects,
    };
  }, [students, gradeFilter, academicYear]);

  const handleRunAiAnalysis = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ analysis: AiGradeAnalysisResult }>(
        '/api/ai/analyze-grades',
        {
          method: 'POST',
          body: JSON.stringify({ grade: gradeFilter, academicYear }),
        },
        token
      );
      setAnalysis(res.analysis);
      emitSaveFeedback(
        'success',
        isEn ? 'AI academic analysis completed successfully.' : 'تم إكمال التحليل الأكاديمي الذكي بنجاح.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error running analysis';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleAlertGuardian = (name: string, phone: string | undefined, reason: string) => {
    const clean = normalizeYemeniPhone(phone || '');
    const msg = isEn
      ? `Academic Notice: Dear Guardian of ${name}, we noticed (${reason}). Please contact the school administration so we can support the student together.`
      : `تنبيه أكاديمي من إدارة المدرسة: ولي أمر الطالب/ة (${name}) المحترم، لوحظ (${reason}). نرجو التواصل مع الإدارة للتعاون في رفع مستوى الطالب.`;
    if (clean) {
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    } else {
      emitSaveFeedback(
        'error',
        isEn ? 'No guardian mobile number on file.' : 'لا يوجد رقم جوال مسجل لولي الأمر.'
      );
    }
  };

  const chartMetrics = analysis?.subjectMetrics || localStats.subjects;

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {t('ai.analyticsTitle')}
            </h2>
          </div>
          <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
            {t('ai.analyticsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            aria-label={t('lookup.grade')}
            className="h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px] text-light-on-surface"
          >
            <option value="all">{t('lookup.allGrades')}</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {localizeGrade(g)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRunAiAnalysis()}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{loading ? t('ai.analyzing') : t('ai.runAnalysis')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-error/30 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          {error}
        </div>
      )}

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-4">
          <div className="text-[12px] font-semibold text-light-on-surface-variant">
            {isEn ? 'Evaluated Students' : 'الطلاب المقيمون'}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-light-on-surface tabular-nums">
            {analysis?.totalStudents ?? localStats.totalEvaluated}
          </div>
        </div>
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-4">
          <div className="text-[12px] font-semibold text-light-on-surface-variant">
            {t('ai.passRate')}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-success tabular-nums">
            {analysis?.overallPassRate ?? localStats.overallPassRate}%
          </div>
        </div>
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-4">
          <div className="text-[12px] font-semibold text-light-on-surface-variant">
            {t('ai.weakSubjects')}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
            {analysis
              ? analysis.weakSubjects.length
              : localStats.subjects.filter((s) => s.passRate < 75).length}
          </div>
        </div>
      </div>

      {/* Subject Pass Rate Chart */}
      <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5">
        <h3 className="font-title text-[15px] text-light-on-surface mb-4">
          {isEn ? 'Subject Pass Rates (%)' : 'معدلات النجاح حسب المادة الدراسية (%)'}
        </h3>
        {chartMetrics.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-light-on-surface-variant">
            {isEn ? 'No graded records found for the selected grade.' : 'لا توجد درجات مرصودة للصف المحدد حالياً.'}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {chartMetrics.map((m) => {
              const tone =
                m.passRate >= 80
                  ? 'bg-emerald-600'
                  : m.passRate >= 60
                  ? 'bg-amber-500'
                  : 'bg-error';
              return (
                <div key={m.subject} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-light-on-surface">
                      {localizeSubject(m.subject)}
                    </span>
                    <span className="tabular-nums font-bold text-light-on-surface-variant">
                      {m.passRate}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${tone}`}
                      style={{ width: `${Math.max(2, Math.min(100, m.passRate))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* AI Narrative Insights & Recommendations */}
      {analysis && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-light-primary">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <h3 className="font-title text-[15px]">{t('ai.summaryTitle')}</h3>
            </div>
            <p className="font-body text-[13.5px] leading-relaxed text-light-on-surface">
              {isEn ? analysis.executiveSummaryEn : analysis.executiveSummaryAr}
            </p>
            {analysis.weakSubjects.length > 0 && (
              <div className="pt-2 border-t border-light-outline-variant/60 flex flex-wrap gap-2">
                {analysis.weakSubjects.map((sub) => (
                  <span
                    key={sub}
                    className="px-2.5 py-1 rounded-md bg-error-container text-on-error-container text-[11.5px] font-bold"
                  >
                    {localizeSubject(sub)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <h3 className="font-title text-[15px]">{t('ai.recommendationsTitle')}</h3>
            </div>
            <ul className="flex flex-col gap-2 text-[13px] text-light-on-surface">
              {(isEn ? analysis.recommendationsEn : analysis.recommendationsAr).map((rec, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-light-primary shrink-0" />
                  <span className="leading-relaxed">{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* At-Risk Students Table */}
      {analysis && (
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5">
          <div className="flex items-center gap-2 mb-4 text-error">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <h3 className="font-title text-[15px] text-light-on-surface">
              {t('ai.atRiskStudents')} ({analysis.atRiskStudents.length})
            </h3>
          </div>
          {analysis.atRiskStudents.length === 0 ? (
            <div className="py-6 text-center text-[13px] text-light-on-surface-variant">
              {isEn ? 'Great! No at-risk students detected.' : 'ممتاز! لا يوجد طلاب معرضون للتعثر حالياً.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant text-light-on-surface-variant">
                    <th className="py-2.5 px-3 text-start font-semibold">{t('lookup.studentName')}</th>
                    <th className="py-2.5 px-3 text-start font-semibold">{t('lookup.grade')}</th>
                    <th className="py-2.5 px-3 text-start font-semibold">{t('lookup.percentage')}</th>
                    <th className="py-2.5 px-3 text-start font-semibold">{isEn ? 'Reason' : 'المؤشر'}</th>
                    <th className="py-2.5 px-3 text-end font-semibold">{t('dash.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60">
                  {analysis.atRiskStudents.map((st) => (
                    <tr key={st.seatNumber} className="hover:bg-light-surface-container-low/60">
                      <td className="py-2.5 px-3 font-semibold text-light-on-surface">
                        {st.name}
                        <div className="text-[11px] font-normal text-light-on-surface-variant tabular-nums">
                          #{st.seatNumber}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-light-on-surface-variant">
                        {localizeGrade(st.grade)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-error tabular-nums">
                        {st.percentage}%
                      </td>
                      <td className="py-2.5 px-3 text-[12px] text-light-on-surface-variant">
                        {st.riskReason}
                      </td>
                      <td className="py-2.5 px-3 text-end">
                        <button
                          type="button"
                          onClick={() =>
                            handleAlertGuardian(st.name, st.guardianPhone, st.riskReason)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-[12px] font-bold cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('ai.notifyGuardian')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
