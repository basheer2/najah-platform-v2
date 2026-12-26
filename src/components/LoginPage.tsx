import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type { AuthSession, UserRole } from '../types';
import { BrandLogo } from './BrandLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useLocale } from '../contexts/LocaleContext';

interface LoginPageProps {
  authNotice?: string;
  resetToken?: string;
  onClearResetToken?: () => void;
  onPasswordResetComplete?: (message: string) => void;
  onLoginSuccess: (token: string, session: AuthSession) => void;
  onBackToPortal: () => void;
}

interface AuthStatusResponse {
  initialized: boolean;
  envPasscodeConfigured: boolean;
  schools: { id: string; name: string }[];
}

interface DemoAccountOption {
  role: UserRole;
  labelAr: string;
  labelEn: string;
  identifier: string;
  hintAr: string;
  hintEn: string;
}

const DEMO_ACCOUNT_OPTIONS: DemoAccountOption[] = [
  {
    role: 'owner',
    labelAr: 'مالك المنصة',
    labelEn: 'Platform Owner',
    identifier: 'owner@najah-edu.sa',
    hintAr: 'لوحة المالك المركزية',
    hintEn: 'Central owner console',
  },
  {
    role: 'principal',
    labelAr: 'مدير المدرسة',
    labelEn: 'Principal',
    identifier: 'principal@alnoor.najah-edu.sa',
    hintAr: 'إدارة مدرسة النور',
    hintEn: 'Al-Noor school management',
  },
  {
    role: 'supervisor',
    labelAr: 'مشرف تحضير',
    labelEn: 'Supervisor',
    identifier: 'supervisor@alnoor.najah-edu.sa',
    hintAr: 'التحضير الذكي والبوابة',
    hintEn: 'Smart attendance scanner',
  },
  {
    role: 'control',
    labelAr: 'الكنترول',
    labelEn: 'Exam Control',
    identifier: 'fahad.control@alnoor.najah-edu.sa',
    hintAr: 'رصد الدرجات والتحضير',
    hintEn: 'Grades & attendance',
  },
  {
    role: 'teacher',
    labelAr: 'معلم',
    labelEn: 'Teacher',
    identifier: 'tariq.physics@alnoor.najah-edu.sa',
    hintAr: 'الفيزياء والواجبات',
    hintEn: 'Physics & classes',
  },
  {
    role: 'parent',
    labelAr: 'ولي الأمر',
    labelEn: 'Parent',
    identifier: 'parent.mansour@najah-edu.sa',
    hintAr: 'متابعة الأبناء',
    hintEn: 'Children tracking',
  },
  {
    role: 'student',
    labelAr: 'طالب',
    labelEn: 'Student',
    identifier: 'STU-2024-88412',
    hintAr: 'أو رقم الجلوس 204815',
    hintEn: 'Or seat 204815',
  },
];

export const LoginPage: React.FC<LoginPageProps> = ({
  authNotice,
  resetToken,
  onClearResetToken,
  onPasswordResetComplete,
  onLoginSuccess,
  onBackToPortal,
}) => {
  const { isEn } = useLocale();
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [initialized, setInitialized] = useState(true);

  // First-run setup state
  const [useUnifiedSetupPass, setUseUnifiedSetupPass] = useState(true);
  const [unifiedPass, setUnifiedPass] = useState('');
  const [ownerPass, setOwnerPass] = useState('');
  const [principalPass, setPrincipalPass] = useState('');
  const [controlPass, setControlPass] = useState('');
  const [teacherPass, setTeacherPass] = useState('');
  const [parentPass, setParentPass] = useState('');
  const [studentPass, setStudentPass] = useState('');
  const [setupError, setSetupError] = useState('');
  const [setupSubmitting, setSetupSubmitting] = useState(false);

  // Unified Login form state (no role selector, auto-detected server-side)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoHelperOpen, setDemoHelperOpen] = useState(false);
  const [filledDemoLabel, setFilledDemoLabel] = useState('');

  // Forgot password state (email recovery link)
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetResponseMsg, setResetResponseMsg] = useState('');

  // Token-based Set New Password state (?reset_token=...)
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPasswords, setShowResetPasswords] = useState(false);
  const [resetTokenSubmitting, setResetTokenSubmitting] = useState(false);
  const [resetTokenError, setResetTokenError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        if (!active) return;
        setInitialized(res.initialized);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg(
          isEn ? 'Unable to reach the authentication server.' : 'تعذر الاتصال بخادم المصادقة.'
        );
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [isEn]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError('');

    const payload = useUnifiedSetupPass
      ? {
          ownerPassword: unifiedPass.trim(),
          principalPassword: unifiedPass.trim(),
          controlPassword: unifiedPass.trim(),
          teacherPassword: unifiedPass.trim(),
          parentPassword: unifiedPass.trim(),
          studentPassword: unifiedPass.trim(),
        }
      : {
          ownerPassword: ownerPass.trim(),
          principalPassword: principalPass.trim(),
          controlPassword: controlPass.trim(),
          teacherPassword: teacherPass.trim(),
          parentPassword: parentPass.trim(),
          studentPassword: studentPass.trim(),
        };

    if (
      payload.ownerPassword.length < 6 ||
      payload.principalPassword.length < 6 ||
      payload.controlPassword.length < 6 ||
      payload.teacherPassword.length < 6 ||
      payload.parentPassword.length < 6 ||
      payload.studentPassword.length < 6
    ) {
      setSetupError(
        isEn
          ? 'Password must be at least 6 characters for every account.'
          : 'يجب أن تكون كلمة المرور 6 أحرف على الأقل لكل حساب.'
      );
      return;
    }

    setSetupSubmitting(true);
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInitialized(true);
      setPassword('');
    } catch (err) {
      setSetupError(
        err instanceof ApiError
          ? err.message
          : isEn
            ? 'Could not complete initial setup.'
            : 'تعذر إتمام الإعداد الأولي.'
      );
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMsg(
        isEn
          ? 'Please enter your email address or seat/academic ID.'
          : 'يرجى إدخال البريد الإلكتروني أو رقم الجلوس / المعرف الأكاديمي.'
      );
      return;
    }
    if (!password) {
      setErrorMsg(isEn ? 'Please enter your password.' : 'يرجى إدخال كلمة المرور.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          password,
        }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : isEn
            ? 'Unable to verify credentials.'
            : 'تعذر التحقق من بيانات الدخول.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemoAccount = (option: DemoAccountOption) => {
    setIdentifier(option.identifier);
    setFilledDemoLabel(isEn ? option.labelEn : option.labelAr);
    setErrorMsg('');
    setDemoHelperOpen(false);
    window.setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 40);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setResetError(
        isEn
          ? 'Please enter a valid registered email address.'
          : 'يرجى إدخال البريد الإلكتروني المسجل بشكل صحيح.'
      );
      return;
    }

    setResetError('');
    setResetSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      });
      setResetResponseMsg(
        res.message ||
          (isEn
            ? 'If that email exists in our system, a reset link has been sent.'
            : 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين.')
      );
      setResetSent(true);
    } catch (err) {
      setResetError(
        err instanceof ApiError
          ? err.message
          : isEn
            ? 'Could not send reset link.'
            : 'تعذر إرسال رابط إعادة تعيين كلمة المرور.'
      );
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleResetTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) return;
    const cleanNewPass = resetNewPassword.trim();
    const cleanConfirmPass = resetConfirmPassword.trim();

    if (
      cleanNewPass.length < 8 ||
      !/[A-Za-z\u0600-\u06FF]/.test(cleanNewPass) ||
      !/[0-9]/.test(cleanNewPass)
    ) {
      setResetTokenError(
        isEn
          ? 'New password must be at least 8 characters and include letters and numbers.'
          : 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.'
      );
      return;
    }
    if (cleanNewPass !== cleanConfirmPass) {
      setResetTokenError(
        isEn ? 'Passwords do not match.' : 'كلمتا المرور غير متطابقتين.'
      );
      return;
    }

    setResetTokenError('');
    setResetTokenSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword: cleanNewPass }),
      });
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowResetPasswords(false);
      setForgotMode(false);
      setResetSent(false);
      setPassword('');
      onPasswordResetComplete?.(
        res.message ||
          (isEn
            ? 'Password reset successfully. You may now sign in.'
            : 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.')
      );
    } catch (err) {
      setResetTokenError(
        err instanceof ApiError
          ? err.message
          : isEn
            ? 'Could not update password.'
            : 'تعذر تحديث كلمة المرور. يرجى التأكد من صلاحية الرابط.'
      );
    } finally {
      setResetTokenSubmitting(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-x-clip bg-slate-50 flex flex-col justify-between"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 50% -15%, rgba(13, 148, 136, 0.16), transparent 65%), radial-gradient(ellipse 60% 45% at 10% 95%, rgba(15, 118, 110, 0.10), transparent 60%)',
      }}
    >
      {/* Top Minimal Header */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-2 flex items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onBackToPortal}
          className="inline-flex items-center gap-2 text-slate-900 hover:text-teal-700 transition-colors cursor-pointer min-h-[44px] min-w-0 shrink"
        >
          <BrandLogo size="sm" />
          <span className="font-bold text-sm sm:text-base tracking-tight whitespace-nowrap">
            {isEn ? (
              'Najah Platform'
            ) : (
              <>
                <span className="hidden sm:inline">منصة نجاح التعليمية</span>
                <span className="sm:hidden">منصة نجاح</span>
              </>
            )}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <LanguageSwitcher variant="light" compact />
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[44px] rounded-[12px] bg-white/85 backdrop-blur-md border border-slate-200/90 text-slate-700 hover:text-teal-800 hover:border-teal-300 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            {isEn ? (
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isEn ? 'Back to Home' : 'العودة للرئيسية'}</span>
            <span className="sm:hidden">{isEn ? 'Home' : 'الرئيسية'}</span>
          </button>
        </div>
      </div>

      {/* Centered Glassmorphism Card */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-6 sm:py-12">
        <div className="w-full max-w-[440px]">
          <div className="bg-white/90 backdrop-blur-xl border border-slate-200/80 rounded-[20px] shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] p-6 sm:p-8 flex flex-col gap-6">
            {/* Brand Emblem & Heading */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-14 h-14 rounded-[16px] bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700">
                <ShieldCheck className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-extrabold text-slate-900 text-balance">
                  {resetToken
                    ? isEn
                      ? 'Set New Password'
                      : 'تعيين كلمة مرور جديدة'
                    : forgotMode
                      ? isEn
                        ? 'Password Recovery'
                        : 'استعادة كلمة المرور'
                      : !initialized
                        ? isEn
                          ? 'Initial Account Setup'
                          : 'الإعداد الأولي للحسابات'
                        : isEn
                          ? 'Sign In to Najah'
                          : 'تسجيل الدخول الموحد'}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed max-w-[34ch] mx-auto">
                  {resetToken
                    ? isEn
                      ? 'Choose a strong password of at least 8 characters with letters and numbers.'
                      : 'اختر كلمة مرور قوية لا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.'
                    : forgotMode
                      ? isEn
                        ? 'Enter your registered email and we will send a secure reset link.'
                        : 'أدخل بريدك الإلكتروني المسجل لإرسال رابط إعادة تعيين آمن.'
                      : !initialized
                        ? isEn
                          ? 'Set initial encrypted passwords before starting the platform.'
                          : 'عيّن كلمات المرور المشفرة للحسابات قبل بدء التشغيل.'
                        : isEn
                          ? 'Enter your email or seat number. You will be redirected straight to your dashboard.'
                          : 'أدخل بريدك الإلكتروني أو رقم الجلوس وسيتم توجيهك تلقائياً إلى لوحتك المخصصة.'}
                </p>
              </div>
            </div>

            {authNotice && (
              <div
                role="status"
                className="px-4 py-3 rounded-[12px] bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium flex items-start gap-2.5"
              >
                <Lock className="w-4 h-4 mt-0.5 shrink-0 text-teal-700" aria-hidden="true" />
                <span>{authNotice}</span>
              </div>
            )}

            {resetToken ? (
              <form
                onSubmit={(e) => void handleResetTokenSubmit(e)}
                className="flex flex-col gap-4"
                noValidate
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-slate-800">
                    {isEn ? 'New Password' : 'كلمة المرور الجديدة'}
                  </span>
                  <div className="relative flex items-center">
                    <Lock
                      className={`w-4 h-4 text-slate-400 pointer-events-none absolute ${isEn ? 'left-3.5' : 'right-3.5'}`}
                      aria-hidden="true"
                    />
                    <input
                      type={showResetPasswords ? 'text' : 'password'}
                      required
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder={isEn ? 'At least 8 characters' : '8 أحرف فأكثر (حروف وأرقام)'}
                      className={`w-full min-h-[46px] rounded-[12px] border border-slate-200 bg-white text-slate-900 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none transition-shadow ${
                        isEn ? 'pl-10 pr-11' : 'pr-10 pl-11'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPasswords((prev) => !prev)}
                      aria-label={showResetPasswords ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className={`absolute ${isEn ? 'right-2.5' : 'left-2.5'} min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer`}
                    >
                      {showResetPasswords ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-slate-800">
                    {isEn ? 'Confirm New Password' : 'تأكيد كلمة المرور الجديدة'}
                  </span>
                  <div className="relative flex items-center">
                    <Lock
                      className={`w-4 h-4 text-slate-400 pointer-events-none absolute ${isEn ? 'left-3.5' : 'right-3.5'}`}
                      aria-hidden="true"
                    />
                    <input
                      type={showResetPasswords ? 'text' : 'password'}
                      required
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      placeholder={isEn ? 'Re-enter password' : 'أعد إدخال كلمة المرور'}
                      className={`w-full min-h-[46px] rounded-[12px] border border-slate-200 bg-white text-slate-900 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none transition-shadow ${
                        isEn ? 'pl-10 pr-4' : 'pr-10 pl-4'
                      }`}
                    />
                  </div>
                </label>

                {resetTokenError && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-800 text-sm flex flex-col gap-2"
                  >
                    <span>{resetTokenError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearResetToken?.();
                        setResetTokenError('');
                        setForgotMode(true);
                        setResetSent(false);
                      }}
                      className="self-start underline font-semibold text-xs cursor-pointer"
                    >
                      {isEn ? 'Request a new reset link' : 'طلب رابط إعادة تعيين جديد'}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={resetTokenSubmitting}
                    className="flex-1 min-h-[48px] px-5 rounded-[12px] bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {resetTokenSubmitting
                      ? isEn
                        ? 'Saving...'
                        : 'جاري الحفظ...'
                      : isEn
                        ? 'Save Password'
                        : 'حفظ كلمة المرور'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetTokenError('');
                      setResetNewPassword('');
                      setResetConfirmPassword('');
                      onClearResetToken?.();
                    }}
                    className="min-h-[48px] px-4 rounded-[12px] border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                </div>
              </form>
            ) : loadingStatus ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {isEn ? 'Checking security status...' : 'جاري التحقق من حالة الأمان...'}
              </div>
            ) : !initialized ? (
              <form onSubmit={(e) => void handleSetupSubmit(e)} className="flex flex-col gap-4">
                <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={useUnifiedSetupPass}
                    onChange={(e) => setUseUnifiedSetupPass(e.target.checked)}
                    className="w-4 h-4 rounded accent-teal-700"
                  />
                  <span>
                    {isEn
                      ? 'Set one initial password for all starter accounts'
                      : 'تعيين كلمة مرور واحدة مبدئياً لجميع الحسابات'}
                  </span>
                </label>

                {useUnifiedSetupPass ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold text-slate-800">
                      {isEn ? 'Initial Password (6+ characters)' : 'كلمة المرور المبدئية (6 أحرف فأكثر)'}
                    </span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={unifiedPass}
                      onChange={(e) => setUnifiedPass(e.target.value)}
                      placeholder={isEn ? 'Enter a strong password' : 'أدخل كلمة مرور قوية'}
                      className="w-full min-h-[46px] px-4 rounded-[12px] border border-slate-200 bg-white text-slate-900 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                    />
                  </label>
                ) : (
                  <div className="flex flex-col gap-3">
                    {[
                      { label: 'مالك المنصة (owner@najah-edu.sa)', val: ownerPass, set: setOwnerPass },
                      { label: 'مدير المدرسة (principal@alnoor.najah-edu.sa)', val: principalPass, set: setPrincipalPass },
                      { label: 'الكنترول (fahad.control@alnoor.najah-edu.sa)', val: controlPass, set: setControlPass },
                      { label: 'المعلم (tariq.physics@alnoor.najah-edu.sa)', val: teacherPass, set: setTeacherPass },
                      { label: 'ولي الأمر (parent.mansour@najah-edu.sa)', val: parentPass, set: setParentPass },
                      { label: 'الطالب (STU-2024-88412)', val: studentPass, set: setStudentPass },
                    ].map((item) => (
                      <label key={item.label} className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-slate-700">{item.label}</span>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={item.val}
                          onChange={(e) => item.set(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 rounded-[12px] border border-slate-200 bg-white text-sm focus:border-teal-600 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {setupError && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-800 text-sm"
                  >
                    {setupError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={setupSubmitting}
                  className="w-full min-h-[48px] rounded-[12px] bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {setupSubmitting
                    ? isEn
                      ? 'Saving...'
                      : 'جاري التشفير والحفظ...'
                    : isEn
                      ? 'Activate Accounts & Continue'
                      : 'تفعيل الحسابات والمتابعة'}
                </button>
              </form>
            ) : !forgotMode ? (
              /* Clean Unified Email & Password Login Form */
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="flex flex-col gap-4"
                noValidate
                data-testid="unified-login-form"
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-slate-800">
                    {isEn ? 'Email Address' : 'البريد الإلكتروني'}
                  </span>
                  <div className="relative flex items-center">
                    <Mail
                      className={`w-4 h-4 text-slate-400 pointer-events-none absolute ${
                        isEn ? 'left-3.5' : 'right-3.5'
                      }`}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      name="email"
                      autoComplete="username"
                      dir="ltr"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (filledDemoLabel) setFilledDemoLabel('');
                      }}
                      placeholder="name@school.najah-edu.sa"
                      className={`w-full min-h-[48px] rounded-[12px] border border-slate-200 bg-white/95 text-slate-900 placeholder:text-slate-400 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none transition-all ${
                        isEn ? 'pl-10 pr-4 text-left' : 'pr-10 pl-4 text-right'
                      }`}
                    />
                  </div>
                  <span className="text-xs text-slate-500">
                    {filledDemoLabel
                      ? isEn
                        ? `Ready to sign in as: ${filledDemoLabel}`
                        : `تمت تعبئة حساب: ${filledDemoLabel} — أدخل كلمة المرور للمتابعة.`
                      : isEn
                        ? 'Supports email, academic ID, or student seat number.'
                        : 'يدعم البريد الإلكتروني أو المعرف الأكاديمي أو رقم الجلوس.'}
                  </span>
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">
                      {isEn ? 'Password' : 'كلمة المرور'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setResetEmail(identifier.includes('@') ? identifier : '');
                        setResetError('');
                        setResetResponseMsg('');
                        setResetSent(false);
                      }}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer min-h-[28px]"
                    >
                      {isEn ? 'Forgot password?' : 'نسيت كلمة المرور؟'}
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <Lock
                      className={`w-4 h-4 text-slate-400 pointer-events-none absolute ${
                        isEn ? 'left-3.5' : 'right-3.5'
                      }`}
                      aria-hidden="true"
                    />
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isEn ? 'Enter your password' : 'أدخل كلمة المرور الخاصة بك'}
                      className={`w-full min-h-[48px] rounded-[12px] border border-slate-200 bg-white/95 text-slate-900 placeholder:text-slate-400 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none transition-all ${
                        isEn ? 'pl-10 pr-11' : 'pr-10 pl-11'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? isEn
                            ? 'Hide password'
                            : 'إخفاء كلمة المرور'
                          : isEn
                            ? 'Show password'
                            : 'إظهار كلمة المرور'
                      }
                      className={`absolute ${
                        isEn ? 'right-1.5' : 'left-1.5'
                      } min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 transition-colors cursor-pointer`}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                {errorMsg && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-800 text-sm font-medium"
                  >
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[50px] mt-1 rounded-[12px] bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white text-sm font-bold shadow-[0_8px_20px_-8px_rgba(15,118,110,0.55)] transition-all disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? isEn
                      ? 'Verifying & Redirecting...'
                      : 'جاري التحقق والتوجيه...'
                    : isEn
                      ? 'Sign In'
                      : 'تسجيل الدخول'}
                </button>
              </form>
            ) : (
              /* Password Recovery Form */
              <div className="flex flex-col gap-4">
                {resetSent ? (
                  <div
                    role="status"
                    className="p-4 rounded-[12px] bg-teal-50 border border-teal-200 text-teal-900 flex flex-col gap-2.5 text-sm"
                  >
                    <p className="font-bold">
                      {isEn ? 'Check your inbox' : 'تحقق من بريدك الإلكتروني'}
                    </p>
                    <p className="leading-relaxed">
                      {resetResponseMsg ||
                        (isEn
                          ? 'If the email is registered, a reset link has been sent.'
                          : 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين.')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setResetSent(false);
                        setPassword('');
                      }}
                      className="self-start mt-1 min-h-[42px] px-4 rounded-[12px] bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
                    >
                      {isEn ? 'Back to Sign In' : 'العودة لتسجيل الدخول'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleForgotSubmit(e)} className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm font-semibold text-slate-800">
                        {isEn ? 'Registered Email' : 'البريد الإلكتروني المسجل للحساب'}
                      </span>
                      <div className="relative flex items-center">
                        <Mail
                          className={`w-4 h-4 text-slate-400 pointer-events-none absolute ${
                            isEn ? 'left-3.5' : 'right-3.5'
                          }`}
                          aria-hidden="true"
                        />
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="name@najah-edu.sa"
                          className={`w-full min-h-[48px] rounded-[12px] border border-slate-200 bg-white text-slate-900 text-sm focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 focus:outline-none ${
                            isEn ? 'pl-10 pr-4 text-left' : 'pr-10 pl-4 text-right'
                          }`}
                        />
                      </div>
                    </label>

                    {resetError && (
                      <div
                        role="alert"
                        className="px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-red-800 text-sm"
                      >
                        {resetError}
                      </div>
                    )}

                    <div className="flex items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={resetSubmitting}
                        className="flex-1 min-h-[48px] px-4 rounded-[12px] bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                      >
                        {resetSubmitting
                          ? isEn
                            ? 'Sending...'
                            : 'جاري الإرسال...'
                          : isEn
                            ? 'Send Reset Link'
                            : 'إرسال رابط الاستعادة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setForgotMode(false)}
                        className="min-h-[48px] px-4 rounded-[12px] border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                      >
                        {isEn ? 'Back' : 'رجوع'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Security Metadata Line (quiet unboxed text) */}
            {!forgotMode && initialized && !resetToken && !loadingStatus && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500 flex-wrap">
                <span>{isEn ? 'Auto role detection' : 'توجيه تلقائي حسب الصلاحية'}</span>
                <span aria-hidden="true">·</span>
                <span>{isEn ? 'Encrypted sessions' : 'جلسات مشفرة وآمنة'}</span>
              </div>
            )}
          </div>

          {/* Collapsible Demo Account Helper Pill (Outside Card, Zero Clutter) */}
          {initialized && !forgotMode && !resetToken && !loadingStatus && (
            <div className="mt-4 flex flex-col items-center">
              <button
                type="button"
                aria-expanded={demoHelperOpen}
                onClick={() => setDemoHelperOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-full bg-white/80 backdrop-blur-md border border-slate-200/90 text-slate-600 hover:text-teal-800 hover:border-teal-300 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>{isEn ? 'Quick fill a demo account' : 'تعبئة سريعة لحساب تجريبي'}</span>
                {demoHelperOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              {demoHelperOpen && (
                <div className="w-full mt-3 p-3.5 rounded-[16px] bg-white/92 backdrop-blur-xl border border-slate-200/90 shadow-lg">
                  <p className="text-xs text-slate-500 mb-2.5 px-1">
                    {isEn
                      ? 'Select any account below to fill its identifier, then enter its password:'
                      : 'اختر أي حساب لتعبئة البريد تلقائياً، ثم أدخل كلمة المرور الخاصة به:'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {DEMO_ACCOUNT_OPTIONS.map((opt) => (
                      <button
                        key={opt.role}
                        type="button"
                        onClick={() => handleFillDemoAccount(opt)}
                        className="text-right min-h-[44px] px-3 py-2 rounded-[12px] border border-slate-100 bg-slate-50/70 hover:bg-teal-50 hover:border-teal-200 transition-colors cursor-pointer flex flex-col justify-center"
                      >
                        <span className="text-xs font-bold text-slate-800">
                          {isEn ? opt.labelEn : opt.labelAr}
                        </span>
                        <span className="text-[11px] text-slate-500 truncate" dir="ltr">
                          {opt.identifier}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 pb-6 pt-2 text-center text-xs text-slate-500">
        © {new Date().getFullYear()}{' '}
        {isEn
          ? 'Najah Educational Platform · Protected Institutional Access'
          : 'منصة نجاح التعليمية · بوابة دخول محمية وموحدة لجميع الأدوار'}
      </footer>
    </div>
  );
};
