export type ApkBuildStatusState = 'queued' | 'in_progress' | 'completed' | 'failed';

export interface ValidatedApkBuildInput {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  primaryColor: string;
  logoUrl: string;
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,40}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const NUMERIC_RUN_ID_REGEX = /^\d{1,20}$/;

/**
 * Normalizes a school subdomain/name into a safe Android package segment & URL slug.
 */
export function sanitizeSchoolSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/\.najah-edu\.sa$/i, '')
    .split('.')[0] || '';
  const cleaned = base
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 41);
  return SLUG_REGEX.test(cleaned) ? cleaned : '';
}

/**
 * Validates strict 6-digit hex colors (#RRGGBB).
 */
export function isValidHexColor(raw: unknown): boolean {
  return typeof raw === 'string' && HEX_COLOR_REGEX.test(raw.trim());
}

/**
 * Returns a safe hex color or defaults to Najah emerald-teal (#0F766E).
 */
export function normalizePrimaryColor(raw: unknown, fallback = '#0F766E'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

/**
 * Returns true if the hostname points to a loopback, private, link-local, or cloud-metadata address.
 */
function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }
  return false;
}

/**
 * Sanitizes an optional external logo URL passed to the GitHub Actions APK builder.
 * Allows only public http/https URLs (rejects javascript:, data:, file:, loopback/private IPs).
 */
export function sanitizeApkLogoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (isPrivateOrLocalHost(parsed.hostname)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Sanitizes a pre-rendered promotional MP4/WebM video URL configured by the Platform Owner.
 * Allows safe public https/http URLs or local /api/public/video/<file> paths.
 */
export function sanitizePromoVideoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return '';
  if (/^\/api\/public\/video\/[a-zA-Z0-9_-]+\.(mp4|webm)$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (isPrivateOrLocalHost(parsed.hostname)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Validates that a GitHub Actions workflow run ID is a strict positive numeric string.
 */
export function isValidRunId(raw: unknown): boolean {
  return typeof raw === 'string' && NUMERIC_RUN_ID_REGEX.test(raw.trim());
}

/**
 * Validates and normalizes the request payload for POST /api/apps/build-school-apk.
 */
export function validateApkBuildPayload(
  raw: unknown
): { ok: true; data: ValidatedApkBuildInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'بيانات طلب بناء التطبيق غير صالحة.' };
  }
  const obj = raw as Record<string, unknown>;
  const schoolId = typeof obj.schoolId === 'string' ? obj.schoolId.trim().slice(0, 80) : '';
  const schoolName =
    typeof obj.schoolName === 'string'
      ? obj.schoolName.trim().replace(/[\r\n\t]+/g, ' ').slice(0, 80)
      : '';
  const schoolSlug = sanitizeSchoolSlug(obj.schoolSlug);
  const primaryColor = normalizePrimaryColor(obj.primaryColor, '#0F766E');
  const logoUrl = obj.logoUrl ? sanitizeApkLogoUrl(obj.logoUrl) : '';

  if (!schoolId) {
    return { ok: false, error: 'معرّف المدرسة (schoolId) مطلوب.' };
  }
  if (!schoolName || schoolName.length < 2) {
    return { ok: false, error: 'اسم المدرسة مطلوب لإنشاء تطبيق الأندرويد.' };
  }
  if (!schoolSlug) {
    return {
      ok: false,
      error: 'المعرّف المختصر للمدرسة (schoolSlug) يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط.',
    };
  }
  if (obj.primaryColor && !isValidHexColor(obj.primaryColor)) {
    return { ok: false, error: 'اللون الأساسي يجب أن يكون بصيغة Hex صالحة مثل #0F766E.' };
  }
  if (
    typeof obj.logoUrl === 'string' &&
    obj.logoUrl.trim().length > 0 &&
    !obj.logoUrl.trim().startsWith('data:') &&
    !logoUrl
  ) {
    return { ok: false, error: 'رابط شعار المدرسة غير آمن أو غير صالح.' };
  }

  return {
    ok: true,
    data: {
      schoolId,
      schoolName,
      schoolSlug,
      primaryColor,
      logoUrl,
    },
  };
}

/**
 * Maps GitHub Actions run status + conclusion into simplified UI progress state.
 */
export function mapGithubRunStatus(
  status?: string | null,
  conclusion?: string | null
): {
  state: ApkBuildStatusState;
  progressPct: number;
  labelAr: string;
} {
  if (status === 'completed') {
    if (conclusion === 'success') {
      return {
        state: 'completed',
        progressPct: 100,
        labelAr: 'اكتمل بناء تطبيق الأندرويد (APK) بنجاح!',
      };
    }
    return {
      state: 'failed',
      progressPct: 100,
      labelAr:
        conclusion === 'cancelled'
          ? 'تم إلغاء عملية بناء التطبيق.'
          : 'تعذر إكمال بناء التطبيق على السحابة. يرجى المحاولة مجدداً.',
    };
  }
  if (status === 'in_progress') {
    return {
      state: 'in_progress',
      progressPct: 68,
      labelAr: 'جاري تجميع وبناء حزمة الأندرويد الخاصة بالمدرسة...',
    };
  }
  return {
    state: 'queued',
    progressPct: 24,
    labelAr: 'تم إرسال طلب البناء وجاري حجز خادم التجميع السحابي...',
  };
}
