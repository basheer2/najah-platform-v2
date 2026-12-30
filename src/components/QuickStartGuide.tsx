import React, { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, X } from 'lucide-react';
import { useLocale } from '../contexts/LocaleContext';

interface QuickGuideStep {
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

const ROLE_GUIDES: Record<string, { labelAr: string; labelEn: string; steps: QuickGuideStep[] }> = {
  owner: {
    labelAr: 'دليل مالك المنصة السريع',
    labelEn: 'Platform Owner Quick Guide',
    steps: [
      {
        titleAr: 'اعتماد طلبات تسجيل المدارس',
        titleEn: 'Approve School Registrations',
        descAr: 'راجع إيصالات الدفع في قسم الطلبات وفعّل النطاق الفرعي وحساب المدير بضغطة زر.',
        descEn: 'Review payment receipts in Registrations and activate each school portal with one click.',
      },
      {
        titleAr: 'إدارة الباقات والمؤثرات الصوتية',
        titleEn: 'Manage Plans & Global Controls',
        descAr: 'تحكم بالأسعار بالريال اليمني وصلاحية بناء تطبيقات APK ومفتاح الصوت العام للمنصة.',
        descEn: 'Adjust YER pricing, APK build permissions, and the global platform sound switch.',
      },
      {
        titleAr: 'تصفية البيانات التجريبية قبل الإطلاق',
        titleEn: 'Purge Demo Data Before Launch',
        descAr: 'استخدم زر "تنظيف البيانات التجريبية" من قسم الإعدادات لإعداد المنصة للمدارس الحقيقية.',
        descEn: 'Use the One-Click Demo Data Purge in Settings when ready for live school onboarding.',
      },
    ],
  },
  principal: {
    labelAr: 'دليل مدير المدرسة السريع',
    labelEn: 'School Principal Quick Guide',
    steps: [
      {
        titleAr: 'إعداد الصفوف والموظفين والرواتب',
        titleEn: 'Set Up Grades, Staff & Payroll',
        descAr: 'وزّع المواد على المعلمين، وفعل التحضير الذكي، وأصدر سندات صرف الرواتب بالريال اليمني.',
        descEn: 'Assign subjects to teachers, track daily attendance, and issue YER salary vouchers.',
      },
      {
        titleAr: 'مراجعة الدرجات ونشر النتائج',
        titleEn: 'Review Grades & Publish Results',
        descAr: 'راجع كشوف المحصلة الشهرية (3 أشهر لكل فصل) واعتمد نشر الشهادات للطلاب وأولياء الأمور.',
        descEn: 'Review 3-month continuous assessment sheets and publish official certificates.',
      },
      {
        titleAr: 'تخصيص بوابة المدرسة وأخبارها',
        titleEn: 'Customize Portal & Spotlight News',
        descAr: 'من تبويب موقع المدرسة ثبّت أهم المقالات أعلى الصفحة ورتّب عرضها، وفعّل تطبيق أندرويد.',
        descEn: 'Pin featured articles at the top of your school homepage and manage your school APK.',
      },
    ],
  },
  control: {
    labelAr: 'دليل الكنترول السريع',
    labelEn: 'Exam Control Quick Guide',
    steps: [
      {
        titleAr: 'اختيار العام والفصل والصف والمادة',
        titleEn: 'Select Year, Semester, Grade & Subject',
        descAr: 'استخدم شريط التصفية العلوي للانتقال السريع إلى كشف رصد الأشهر الثلاثة.',
        descEn: 'Use the top cascading filters to open the structured 3-month grade entry sheet.',
      },
      {
        titleAr: 'رصد درجات المحصلة والاختبار النهائي',
        titleEn: 'Enter Assessment & Final Marks',
        descAr: 'أدخل درجات الاختبارات والواجبات مع سحب تلقائي لنسبة الحضور، واحفظ الكشف بضغطة زر.',
        descEn: 'Record exams and homework alongside auto-pulled attendance scores and save securely.',
      },
      {
        titleAr: 'طباعة الشهادات وإغلاق الفترة',
        titleEn: 'Print Certificates & Lock Period',
        descAr: 'تحقق من نسب النجاح ثم اطبع شهادات A4 معتمدة مزوّدة برمز تحقق رقمي مشفّر.',
        descEn: 'Verify pass rates and print single-page A4 certificates with encrypted QR verification.',
      },
    ],
  },
  teacher: {
    labelAr: 'دليل المعلم السريع',
    labelEn: 'Teacher Quick Guide',
    steps: [
      {
        titleAr: 'التحضير اليومي ودفتر المتابعة',
        titleEn: 'Daily Attendance & Follow-Up Diary',
        descAr: 'سجّل الحضور بالباركود أو بضغطة زر (يعمل حتى عند انقطاع الإنترنت ويزامن تلقائياً).',
        descEn: 'Mark attendance via QR or one tap — queued offline automatically and synced later.',
      },
      {
        titleAr: 'رصد المحصلة وإرسال الواجبات',
        titleEn: 'Grades & Online Homework',
        descAr: 'أدخل درجات الأشهر الثلاثة لموادك فقط وأنشئ واجبات واختبارات قصيرة مصححة آلياً.',
        descEn: 'Enter 3-month scores for your assigned subjects and post auto-graded quizzes.',
      },
      {
        titleAr: 'إطلاق الفصول الافتراضية المباشرة',
        titleEn: 'Start Live Virtual Classes',
        descAr: 'ابدأ البث المباشر بوضع توفير البيانات ليصل تنبيه فوري إلى هواتف الطلاب.',
        descEn: 'Go live in low-data mode; subscribed students receive instant alerts automatically.',
      },
    ],
  },
  student: {
    labelAr: 'دليل الطالب السريع',
    labelEn: 'Student Quick Guide',
    steps: [
      {
        titleAr: 'تفعيل إشعارات الهاتف',
        titleEn: 'Enable Phone Notifications',
        descAr: 'اضغط "تفعيل إشعارات الهاتف" لتصلك تنبيهات الحصص المباشرة والنتائج والأخبار فوراً.',
        descEn: 'Tap "Enable Phone Notifications" to receive live class, grade, and news alerts.',
      },
      {
        titleAr: 'متابعة الجدول والواجبات والمكتبة',
        titleEn: 'Track Schedule, Homework & Library',
        descAr: 'سلّم واجباتك وحمّل الملخصات ونماذج الاختبارات من المكتبة الرقمية بسهولة.',
        descEn: 'Submit homework and download worksheets and past exams from the Digital Library.',
      },
      {
        titleAr: 'الاطلاع على الشهادة وبطاقة QR',
        titleEn: 'View Certificate & QR ID Card',
        descAr: 'اعرض نتائجك المعتمدة واطبع شهادتك أو بطاقتك الرقمية في أي وقت.',
        descEn: 'Check your published results and print your official certificate or QR ID card.',
      },
    ],
  },
  parent: {
    labelAr: 'دليل ولي الأمر السريع',
    labelEn: 'Parent Quick Guide',
    steps: [
      {
        titleAr: 'تفعيل تنبيهات الحضور والنتائج',
        titleEn: 'Enable Attendance & Grade Alerts',
        descAr: 'فعّل إشعارات الهاتف لتصلك رسالة فورية عند حضور ابنك أو غيابه أو نشر النتائج.',
        descEn: 'Turn on phone alerts for instant check-in, absence, and published grade updates.',
      },
      {
        titleAr: 'متابعة الأداء اليومي والدرجات',
        titleEn: 'Monitor Daily Progress & Results',
        descAr: 'اطلع على دفتر المتابعة اليومي والواجبات وكشوف الدرجات لجميع أبنائك من حساب واحد.',
        descEn: 'Review daily diary notes, homework, and official results for all linked children.',
      },
      {
        titleAr: 'سداد الأقساط وتحميل سندات القبض',
        titleEn: 'Pay Tuition & Download Receipts',
        descAr: 'أرفق إشعار التحويل البنكي أو المحفظة المحلية واطلع على سند القبض الرسمي بالريال اليمني.',
        descEn: 'Upload transfer receipts and view official YER payment vouchers anytime.',
      },
    ],
  },
};

function resolveGuideKey(roleBadge: string, roleBadgeEn?: string): keyof typeof ROLE_GUIDES {
  const combined = `${roleBadge} ${roleBadgeEn || ''}`.toLowerCase();
  if (combined.includes('مالك') || combined.includes('owner')) return 'owner';
  if (combined.includes('مدير') || combined.includes('principal')) return 'principal';
  if (combined.includes('كنترول') || combined.includes('control')) return 'control';
  if (combined.includes('معلم') || combined.includes('مشرف') || combined.includes('teacher') || combined.includes('supervisor')) {
    return 'teacher';
  }
  if (combined.includes('ولي') || combined.includes('parent')) return 'parent';
  return 'student';
}

interface QuickStartGuideProps {
  roleBadge: string;
  roleBadgeEn?: string;
}

export const QuickStartGuide: React.FC<QuickStartGuideProps> = ({ roleBadge, roleBadgeEn }) => {
  const { isEn, dir } = useLocale();
  const [open, setOpen] = useState(false);

  const guide = useMemo(() => ROLE_GUIDES[resolveGuideKey(roleBadge, roleBadgeEn)], [roleBadge, roleBadgeEn]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={isEn ? 'Quick Start Guide' : 'دليل الاستخدام السريع'}
        title={isEn ? 'Quick Start Guide' : 'دليل الاستخدام السريع'}
        className="w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low inline-flex items-center justify-center gap-1.5 text-light-on-surface-variant hover:text-light-primary text-[12px] font-bold shrink-0 cursor-pointer transition-colors"
      >
        <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline whitespace-nowrap">
          {isEn ? 'Quick Guide' : 'دليل الاستخدام السريع'}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? guide.labelEn : guide.labelAr}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
        >
          <div
            dir={dir}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl p-5 sm:p-6 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  {isEn ? guide.labelEn : guide.labelAr}
                </h2>
                <p className="font-body text-[12.5px] text-light-on-surface-variant mt-0.5">
                  {isEn ? '3 quick steps to get the most out of your portal.' : '3 خطوات سريعة لإنجاز مهامك الأساسية بسهولة.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="w-8 h-8 rounded-lg bg-light-surface-container-low inline-flex items-center justify-center text-light-on-surface cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {guide.steps.map((step, idx) => (
                <div
                  key={step.titleEn}
                  className="rounded-xl border border-light-outline-variant/80 bg-light-surface p-3.5 flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary text-[12.5px] font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-title text-[13.5px] text-light-on-surface font-bold">
                      {isEn ? step.titleEn : step.titleAr}
                    </h3>
                    <p className="font-body text-[12.5px] text-light-on-surface-variant mt-0.5 leading-relaxed">
                      {isEn ? step.descEn : step.descAr}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full h-10 rounded-xl bg-light-primary hover:bg-light-secondary text-light-on-primary font-label text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Got it' : 'حسناً، فهمت'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
