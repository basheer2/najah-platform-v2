import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  Search,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type { AttendanceLogEntry, AttendanceMode, StudentRecord } from '../types';
import {
  ATTENDANCE_MODES,
  buildAbsenteeWhatsAppHref,
  canUsePhotoAttendance,
  isFemaleGender,
  playAttendanceChime,
  sanitizeAttendanceMode,
} from '../utils/operationsUtils';
import { isProbablyNetworkError, queueOfflineAction } from '../utils/offlineSync';

interface SmartAttendanceScannerProps {
  role: 'principal' | 'teacher' | 'supervisor' | 'control';
  token: string;
  schoolName: string;
  attendanceMode?: AttendanceMode;
  students: StudentRecord[];
  attendanceLogs: AttendanceLogEntry[];
  onRecorded: (payload: {
    entry: AttendanceLogEntry;
    attendanceLogs?: AttendanceLogEntry[];
    students?: StudentRecord[];
    attendance?: Record<string, boolean>;
  }) => void;
}

type CheckInStatus = 'حاضر' | 'متأخر' | 'غائب' | 'بعذر مقبول';

function parseScannedSeat(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof obj.seatNumber === 'string' && obj.seatNumber.trim()) {
        return obj.seatNumber.trim();
      }
      if (typeof obj.seat === 'string' && obj.seat.trim()) {
        return obj.seat.trim();
      }
    } catch {
      // Fallback to raw text
    }
  }
  return trimmed;
}

function getCurrentHHMM(): string {
  return new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const SmartAttendanceScanner: React.FC<SmartAttendanceScannerProps> = ({
  role,
  token,
  schoolName,
  attendanceMode,
  students,
  attendanceLogs,
  onRecorded,
}) => {
  const activeMode = sanitizeAttendanceMode(attendanceMode);
  const modeMeta =
    ATTENDANCE_MODES.find((m) => m.id === activeMode) || ATTENDANCE_MODES[0];
  const endpoint =
    role === 'principal' ? '/api/principal/attendance' : '/api/teacher/attendance';

  const [manualInput, setManualInput] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<CheckInStatus>('حاضر');
  const [searchRoster, setSearchRoster] = useState('');
  const [selectedGenderFilter, setSelectedGenderFilter] = useState<'all' | 'ذكر' | 'أنثى'>('all');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraPurpose, setCameraPurpose] = useState<'qr' | 'male_photo'>('qr');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [matchedMaleStudent, setMatchedMaleStudent] = useState<StudentRecord | null>(null);
  const [capturedMalePhotoUrl, setCapturedMalePhotoUrl] = useState<string>('');
  const [submittingSeat, setSubmittingSeat] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const nativeQrInputRef = useRef<HTMLInputElement | null>(null);
  const nativeMalePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const today = new Date().toISOString().slice(0, 10);

  const todayStatusMap = useMemo(() => {
    const map = new Map<string, AttendanceLogEntry>();
    for (const log of attendanceLogs) {
      if (log.date === today && !map.has(log.seatNumber)) {
        map.set(log.seatNumber, log);
      }
    }
    return map;
  }, [attendanceLogs, today]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const recordAttendance = useCallback(
    async (
      student: StudentRecord,
      status: CheckInStatus,
      method: 'qr' | 'male_photo' | 'manual'
    ) => {
      // Double client-side privacy guard in addition to server-side enforcement
      if (method === 'male_photo' && !canUsePhotoAttendance(student.gender, activeMode)) {
        setFeedback({
          type: 'err',
          text: isFemaleGender(student.gender)
            ? 'حماية الخصوصية مفعّلة: يُمنع التحضير بالصورة للطالبات. استخدم الباركود أو التحضير اليدوي فقط.'
            : 'التحضير بالصورة غير مفعّل في إعدادات المدرسة حالياً.',
        });
        return;
      }

      setSubmittingSeat(student.seatNumber);
      setFeedback(null);
      const arrivalTime = getCurrentHHMM();
      try {
        const res = await apiFetch<{
          entry: AttendanceLogEntry;
          attendanceLogs?: AttendanceLogEntry[];
          students?: StudentRecord[];
          attendance?: Record<string, boolean>;
        }>(
          endpoint,
          {
            method: 'POST',
            body: JSON.stringify({
              seatNumber: student.seatNumber,
              status,
              present: status === 'حاضر' || status === 'متأخر' || status === 'بعذر مقبول',
              arrivalTime,
              verificationMethod: method,
              note:
                method === 'qr'
                  ? `مسح QR (${arrivalTime})`
                  : method === 'male_photo'
                    ? `مطابقة صورة الطالب (${arrivalTime})`
                    : `تسجيل يدوي (${arrivalTime})`,
            }),
          },
          token,
          { silent: true }
        );
        const isDuplicateToday = todayStatusMap.has(student.seatNumber);
        const shouldAlert =
          isDuplicateToday || status === 'متأخر' || status === 'غائب';
        playAttendanceChime(shouldAlert ? 'warning' : 'success');
        setFeedback({
          type: 'ok',
          text: isDuplicateToday
            ? `تنبيه (تسجيل مكرر): تم تحديث حضور ${student.name} كـ "${status}" الساعة ${arrivalTime}.`
            : `تم تسجيل ${student.name} كـ "${status}" الساعة ${arrivalTime}.`,
        });
        setMatchedMaleStudent(null);
        setCapturedMalePhotoUrl('');
        onRecorded(res);
      } catch (err) {
        if (isProbablyNetworkError(err)) {
          await queueOfflineAction({
            type: 'attendance',
            endpoint,
            method: 'POST',
            payload: {
              seatNumber: student.seatNumber,
              status,
              present: status === 'حاضر' || status === 'متأخر' || status === 'بعذر مقبول',
              arrivalTime,
              verificationMethod: method,
              note:
                method === 'qr'
                  ? `مسح QR (${arrivalTime}) [محلي]`
                  : method === 'male_photo'
                    ? `مطابقة صورة الطالب (${arrivalTime}) [محلي]`
                    : `تسجيل يدوي (${arrivalTime}) [محلي]`,
            },
          });
          playAttendanceChime('success');
          setFeedback({
            type: 'ok',
            text: `وضع عدم الاتصال: تم حفظ تحضير ${student.name} كـ "${status}" محلياً وسيتم رفعه تلقائياً عند عودة الإنترنت.`,
          });
          setMatchedMaleStudent(null);
          setCapturedMalePhotoUrl('');
        } else {
          setFeedback({
            type: 'err',
            text:
              err instanceof ApiError
                ? err.message
                : 'تعذر تسجيل الحضور حالياً. يرجى المحاولة مجدداً.',
          });
        }
      } finally {
        setSubmittingSeat(null);
      }
    },
    [activeMode, endpoint, token, onRecorded, todayStatusMap]
  );

  const handleScanCode = useCallback(
    (rawValue: string) => {
      const code = parseScannedSeat(rawValue);
      if (!code) return;
      const now = Date.now();
      if (lastScannedRef.current.code === code && now - lastScannedRef.current.at < 3500) {
        return;
      }
      lastScannedRef.current = { code, at: now };

      const matched = students.find(
        (s) =>
          s.seatNumber.toLowerCase() === code.toLowerCase() ||
          s.academicId.toLowerCase() === code.toLowerCase()
      );
      if (!matched) {
        playAttendanceChime('warning');
        setFeedback({
          type: 'err',
          text: `لم يتم العثور على طالب برقم الجلوس/البطاقة: ${code}`,
        });
        return;
      }
      setManualInput('');
      void recordAttendance(matched, selectedStatus, 'qr');
    },
    [students, selectedStatus, recordAttendance]
  );

  const startCamera = useCallback(
    async (
      purpose: 'qr' | 'male_photo',
      maleStudent?: StudentRecord,
      facingOverride?: 'environment' | 'user'
    ) => {
      setCameraError('');
      setFeedback(null);
      setCapturedMalePhotoUrl('');

      // Strict privacy guard before opening camera for photo matching
      if (purpose === 'male_photo') {
        if (!maleStudent || !canUsePhotoAttendance(maleStudent.gender, activeMode)) {
          setCameraError(
            'حماية الخصوصية مفعّلة: لا يمكن تشغيل الكاميرا للمطابقة بالصورة للطالبات مطلقاً.'
          );
          return;
        }
        setMatchedMaleStudent(maleStudent);
      } else {
        setMatchedMaleStudent(null);
      }

      const targetFacing: 'environment' | 'user' =
        facingOverride ?? (purpose === 'qr' ? 'environment' : 'user');
      setFacingMode(targetFacing);
      setCameraPurpose(purpose);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'تعذر فتح الكاميرا داخل الإطار المدمج — يرجى السماح بإذن الكاميرا أو فتح المنصة في نافذة مستقلة'
        );
        return;
      }

      stopCamera();
      setCameraStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: targetFacing } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;
          await videoRef.current.play();
        }
        setCameraActive(true);
        setCameraStarting(false);

        // Use native BarcodeDetector for automatic QR reading when supported
        if (purpose === 'qr' && 'BarcodeDetector' in window) {
          const DetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts?: { formats?: string[] }) => {
                detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
              };
            }
          ).BarcodeDetector;
          const detector = new DetectorCtor({ formats: ['qr_code', 'code_128', 'ean_13'] });
          scanTimerRef.current = window.setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const found = await detector.detect(videoRef.current);
              if (found.length > 0 && found[0].rawValue) {
                handleScanCode(found[0].rawValue);
              }
            } catch {
              // Ignore single-frame detection errors
            }
          }, 550);
        }
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'تعذر فتح الكاميرا داخل الإطار المدمج — لم يتم العثور على كاميرا متاحة، أو يرجى السماح بإذن الكاميرا أو فتح المنصة في نافذة مستقلة'
          );
        } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            'تعذر فتح الكاميرا داخل الإطار المدمج — يرجى السماح بإذن الكاميرا أو فتح المنصة في نافذة مستقلة'
          );
        } else {
          setCameraError(
            'تعذر فتح الكاميرا داخل الإطار المدمج — يرجى السماح بإذن الكاميرا أو فتح المنصة في نافذة مستقلة'
          );
        }
        setCameraActive(false);
        setCameraStarting(false);
      }
    },
    [activeMode, stopCamera, handleScanCode]
  );

  const handleToggleCameraFacing = useCallback(() => {
    const nextFacing: 'environment' | 'user' =
      facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (cameraActive || cameraStarting) {
      void startCamera(cameraPurpose, matchedMaleStudent || undefined, nextFacing);
    }
  }, [facingMode, cameraActive, cameraStarting, cameraPurpose, matchedMaleStudent, startCamera]);

  const handleNativeQrCapture = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if ('BarcodeDetector' in window && 'createImageBitmap' in window) {
        try {
          const bitmap = await createImageBitmap(file);
          const DetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts?: { formats?: string[] }) => {
                detect: (src: ImageBitmap) => Promise<Array<{ rawValue?: string }>>;
              };
            }
          ).BarcodeDetector;
          const detector = new DetectorCtor({ formats: ['qr_code', 'code_128', 'ean_13'] });
          const found = await detector.detect(bitmap);
          bitmap.close();
          if (found.length > 0 && found[0].rawValue) {
            handleScanCode(found[0].rawValue);
            return;
          }
          setFeedback({
            type: 'err',
            text: 'لم يتم العثور على رمز QR واضح في الصورة. حاول التقريب أو اكتب رقم الجلوس يدوياً.',
          });
        } catch {
          setFeedback({
            type: 'err',
            text: 'تعذرت قراءة الرمز من الصورة على هذا المتصفح. يمكنك إدخال رقم الجلوس يدوياً.',
          });
        }
      } else {
        setFeedback({
          type: 'err',
          text: 'المتصفح الحالي لا يدعم فك تشفير QR من الصور الثابتة تلقائياً. استخدم المسح المباشر أو رقم الجلوس.',
        });
      }
    },
    [handleScanCode]
  );

  const handleNativeMalePhotoCapture = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!matchedMaleStudent || !canUsePhotoAttendance(matchedMaleStudent.gender, activeMode)) {
        setCameraError(
          'حماية الخصوصية مفعّلة: يُمنع التقاط أو مطابقة صور الطالبات مطلقاً.'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCapturedMalePhotoUrl(reader.result);
          setCameraPurpose('male_photo');
          setCameraError('');
        }
      };
      reader.readAsDataURL(file);
    },
    [matchedMaleStudent, activeMode]
  );

  const filteredStudents = useMemo(() => {
    const q = searchRoster.trim().toLowerCase();
    return students.filter((st) => {
      const genderOk = selectedGenderFilter === 'all' || st.gender === selectedGenderFilter;
      const queryOk =
        !q ||
        st.name.toLowerCase().includes(q) ||
        st.seatNumber.toLowerCase().includes(q) ||
        st.grade.toLowerCase().includes(q);
      return genderOk && queryOk;
    });
  }, [students, searchRoster, selectedGenderFilter]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const st of students) {
      const entry = todayStatusMap.get(st.seatNumber);
      if (entry?.status === 'حاضر' || entry?.status === 'بعذر مقبول') present += 1;
      else if (entry?.status === 'متأخر') late += 1;
      else if (entry?.status === 'غائب') absent += 1;
    }
    return { present, late, absent, total: students.length };
  }, [students, todayStatusMap]);

  return (
    <section
      dir="rtl"
      data-testid="smart-attendance-scanner"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-6 shadow-sm flex flex-col gap-5"
    >
      {/* Header & Active Privacy Policy */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              نظام التحضير الذكي (QR / الخصوصية الصارمة)
            </h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {modeMeta.label}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 font-label text-label-sm self-start lg:self-center">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>حماية الخصوصية للطالبات مفعّلة دائماً (QR / يدوي فقط)</span>
        </div>
      </div>

      {/* Quick Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low/60 px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="font-body text-label-sm text-light-on-surface-variant">إجمالي الكشف</span>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
            {counts.total}
          </span>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="font-body text-label-sm text-emerald-800">حاضر اليوم</span>
          <span className="font-headline text-headline-sm text-emerald-900 tabular-nums">
            {counts.present}
          </span>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="font-body text-label-sm text-amber-800">متأخر</span>
          <span className="font-headline text-headline-sm text-amber-900 tabular-nums">
            {counts.late}
          </span>
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 flex flex-col gap-0.5">
          <span className="font-body text-label-sm text-red-800">غائب</span>
          <span className="font-headline text-headline-sm text-red-900 tabular-nums">
            {counts.absent}
          </span>
        </div>
      </div>

      {/* Scanner Controls + Manual Fallback */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 flex flex-col gap-3 rounded-xl border border-light-outline-variant bg-light-surface-container-low/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['حاضر', 'متأخر', 'غائب', 'بعذر مقبول'] as CheckInStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedStatus(st)}
                  className={`px-3 py-1.5 rounded-lg font-label text-label-sm border transition-colors cursor-pointer ${
                    selectedStatus === st
                      ? 'bg-light-primary text-white border-light-primary'
                      : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg bg-red-600 text-white font-label text-label-sm cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" aria-hidden="true" />
                  <span>إيقاف الكاميرا</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() => void startCamera('qr', undefined, facingMode)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg bg-light-primary text-white font-label text-label-sm cursor-pointer disabled:opacity-60"
                >
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  <span>{cameraStarting ? 'جاري فتح الكاميرا...' : 'تشغيل ماسح الباركود (QR)'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleCameraFacing}
                data-testid="toggle-camera-facing"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container text-light-on-surface font-label text-label-sm cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4" aria-hidden="true" />
                <span>
                  تبديل الكاميرا ({facingMode === 'environment' ? 'خلفية' : 'أمامية'})
                </span>
              </button>

              <button
                type="button"
                onClick={() => nativeQrInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container text-light-on-surface font-label text-label-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>التقاط صورة QR بالجوال</span>
              </button>
              <input
                ref={nativeQrInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleNativeQrCapture(e)}
                className="sr-only"
                aria-label="التقاط صورة باركود QR بكاميرا الجوال"
              />
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleScanCode(manualInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="امسح الباركود أو اكتب رقم الجلوس / الرقم الأكاديمي..."
              className="flex-1 h-11 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <button
              type="submit"
              className="h-11 px-5 rounded-lg bg-light-primary text-white font-label text-label-md hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              تسجيل فوري
            </button>
          </form>

          {cameraError && (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-3 py-2 font-body text-body-sm flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{cameraError}</span>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 font-body text-body-sm flex items-center gap-2 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Live Camera Feed / Male Photo Match Verification Box */}
        <div className="lg:col-span-5 rounded-xl border border-light-outline-variant bg-slate-950 text-white overflow-hidden flex flex-col min-h-[210px]">
          <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-label-sm font-label">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="w-4 h-4" aria-hidden="true" />
              {cameraPurpose === 'male_photo' && matchedMaleStudent
                ? `التحقق البصري للطالب: ${matchedMaleStudent.name}`
                : 'معاينة الكاميرا لمسح بطاقة QR'}
            </span>
            <span className="text-white/70 tabular-nums">{getCurrentHHMM()}</span>
          </div>

          <div className="relative flex-1 flex items-center justify-center bg-slate-900 min-h-[224px]">
            {/* Always mounted with autoPlay, playsInline, muted to avoid black preview on mobile Safari/Chrome */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-56 object-cover transition-opacity duration-200 ${
                cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />

            {!cameraActive && !capturedMalePhotoUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-2.5 p-5 text-white/85 bg-slate-900/95">
                {cameraError ? (
                  <>
                    <AlertCircle className="w-9 h-9 text-amber-400 shrink-0" aria-hidden="true" />
                    <p
                      data-testid="camera-frame-error"
                      className="font-body text-body-sm text-amber-100 max-w-sm leading-relaxed"
                    >
                      {cameraError}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => nativeQrInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-primary text-white font-label text-label-sm cursor-pointer"
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        <span>التقاط QR بكاميرا الجوال</span>
                      </button>
                      {cameraPurpose === 'male_photo' &&
                        matchedMaleStudent &&
                        canUsePhotoAttendance(matchedMaleStudent.gender, activeMode) && (
                          <button
                            type="button"
                            onClick={() => nativeMalePhotoInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-600 text-white font-label text-label-sm cursor-pointer"
                          >
                            <UserCheck className="w-4 h-4" aria-hidden="true" />
                            <span>التقاط صورة الطالب</span>
                          </button>
                        )}
                    </div>
                  </>
                ) : (
                  <>
                    <QrCode className="w-10 h-10 opacity-60" aria-hidden="true" />
                    <p className="font-body text-body-sm text-white/75 max-w-xs">
                      الكاميرا متوقفة حالياً ({facingMode === 'environment' ? 'الكاميرا الخلفية' : 'الكاميرا الأمامية'}) — اضغط &quot;تشغيل ماسح الباركود&quot; أو أدخل رقم الجلوس يدوياً.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Native photo capture input strictly for male students when photo mode is enabled */}
            {activeMode === 'male_photo_female_qr' && (
              <input
                ref={nativeMalePhotoInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleNativeMalePhotoCapture}
                className="sr-only"
                aria-label="التقاط صورة الطالب الذكر للمطابقة"
              />
            )}

            {/* Side-by-side reference photo strictly for male students in male_photo_female_qr mode */}
            {(cameraActive || Boolean(capturedMalePhotoUrl)) &&
              cameraPurpose === 'male_photo' &&
              matchedMaleStudent &&
              canUsePhotoAttendance(matchedMaleStudent.gender, activeMode) && (
                <div className="absolute inset-x-2 bottom-2 bg-slate-950/92 border border-white/25 rounded-lg p-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {capturedMalePhotoUrl && (
                      <img
                        src={capturedMalePhotoUrl}
                        alt="الصورة الملتقطة"
                        className="w-12 h-12 rounded object-cover border border-sky-400"
                      />
                    )}
                    {matchedMaleStudent.photoDataUrl ? (
                      <img
                        src={matchedMaleStudent.photoDataUrl}
                        alt={matchedMaleStudent.name}
                        className="w-12 h-12 rounded object-cover border border-emerald-400"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded bg-white/10 flex items-center justify-center font-label text-label-sm text-center leading-tight px-1">
                        لا توجد صورة
                      </div>
                    )}
                    <div className="flex flex-col text-right">
                      <span className="font-label text-label-sm text-white">
                        {matchedMaleStudent.name}
                      </span>
                      <span className="text-[11px] text-white/70 tabular-nums">
                        {matchedMaleStudent.seatNumber}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!cameraActive && (
                      <button
                        type="button"
                        onClick={() => nativeMalePhotoInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded border border-white/30 text-white font-label text-label-sm cursor-pointer"
                      >
                        إعادة التقاط
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void recordAttendance(matchedMaleStudent, selectedStatus, 'male_photo')
                      }
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-label text-label-sm cursor-pointer"
                    >
                      تأكيد المطابقة
                    </button>
                  </div>
                </div>
              )}
          </div>
        </div>
      </div>

      {/* Roster with Gender-Private Controls & One-Click Absentee WhatsApp Alert */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchRoster}
              onChange={(e) => setSearchRoster(e.target.value)}
              placeholder="بحث في كشف الطلاب بالاسم أو رقم الجلوس..."
              className="w-full h-10 pr-9 pl-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm focus:outline-none focus:border-light-primary"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(['all', 'ذكر', 'أنثى'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGenderFilter(g)}
                className={`px-3 py-1.5 rounded-lg border font-label text-label-sm cursor-pointer ${
                  selectedGenderFilter === g
                    ? 'bg-light-primary text-white border-light-primary'
                    : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                }`}
              >
                {g === 'all' ? 'الجميع' : g === 'ذكر' ? 'ذكور' : 'إناث'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-light-outline-variant rounded-xl">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">الطالب/ة</th>
                <th className="py-2.5 px-3 whitespace-nowrap">الجنس</th>
                <th className="py-2.5 px-3 whitespace-nowrap">الصف</th>
                <th className="py-2.5 px-3 whitespace-nowrap">الحالة اليوم</th>
                <th className="py-2.5 px-3 whitespace-nowrap">إجراءات التحضير</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
              {filteredStudents.map((st) => {
                const todayEntry = todayStatusMap.get(st.seatNumber);
                const allowPhotoForThisStudent = canUsePhotoAttendance(st.gender, activeMode);
                const waAbsentHref =
                  todayEntry?.status === 'غائب' || todayEntry?.status === 'متأخر'
                    ? buildAbsenteeWhatsAppHref({
                        guardianPhone: st.guardian?.phone || '',
                        studentName: st.name,
                        grade: st.grade,
                        schoolName,
                        date: today,
                        status: todayEntry.status,
                        arrivalTime: todayEntry.arrivalTime,
                      })
                    : '';

                return (
                  <tr key={st.seatNumber} className="hover:bg-light-surface-container-low/40">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-title text-body-sm text-light-on-surface">
                          {st.name}
                        </span>
                        <span className="text-label-sm text-light-on-surface-variant tabular-nums">
                          {st.seatNumber}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-label-sm font-label ${
                          isFemaleGender(st.gender)
                            ? 'bg-purple-50 text-purple-900 border-purple-200'
                            : 'bg-sky-50 text-sky-900 border-sky-200'
                        }`}
                      >
                        {st.gender}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-light-on-surface-variant">
                      {st.grade} ({st.classSection})
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {todayEntry ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded border text-label-sm font-label ${
                              todayEntry.status === 'حاضر' || todayEntry.status === 'بعذر مقبول'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : todayEntry.status === 'متأخر'
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-red-50 text-red-900 border-red-200'
                            }`}
                          >
                            {todayEntry.status}
                          </span>
                          {todayEntry.arrivalTime && (
                            <span className="inline-flex items-center gap-0.5 text-label-sm text-light-on-surface-variant tabular-nums">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              {todayEntry.arrivalTime}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-label-sm text-light-on-surface-variant">لم يُسجّل</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={submittingSeat === st.seatNumber}
                          onClick={() => void recordAttendance(st, 'حاضر', 'manual')}
                          className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-label text-label-sm cursor-pointer"
                        >
                          حاضر
                        </button>
                        <button
                          type="button"
                          disabled={submittingSeat === st.seatNumber}
                          onClick={() => void recordAttendance(st, 'متأخر', 'manual')}
                          className="px-2.5 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 font-label text-label-sm cursor-pointer"
                        >
                          متأخر
                        </button>
                        <button
                          type="button"
                          disabled={submittingSeat === st.seatNumber}
                          onClick={() => void recordAttendance(st, 'غائب', 'manual')}
                          className="px-2.5 py-1 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-900 font-label text-label-sm cursor-pointer"
                        >
                          غائب
                        </button>

                        {/* Strictly hidden & disabled for female students at all times */}
                        {allowPhotoForThisStudent && (
                          <button
                            type="button"
                            data-testid={`male-photo-btn-${st.seatNumber}`}
                            onClick={() => void startCamera('male_photo', st, 'user')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 font-label text-label-sm cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تحقق بالصورة</span>
                          </button>
                        )}

                        {waAbsentHref && waAbsentHref !== '#' && (
                          <a
                            href={waAbsentHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid={`absent-wa-btn-${st.seatNumber}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] hover:bg-[#15803D] text-white font-label text-label-sm"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إرسال تنبيه غياب واتساب</span>
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
