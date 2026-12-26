import { PROMO_SCENES } from './platformEnhancements';

export interface ExportPromoVideoOptions {
  platformName: string;
  primaryColor?: string;
  accentColor?: string;
  isAr?: boolean;
  onProgress?: (pct: number, sceneLabel: string) => void;
  signal?: AbortSignal;
}

const SCENE_ICONS = ['🏫', '🌐', '📹', '📊', '🏆', '💳', '💬', '🚀'];
const SCENE_BADGES_AR = [
  'المقدمة والرؤية',
  'بوابات المدارس المستقلة',
  'الفصول الافتراضية',
  'الكنترول ورصد الدرجات',
  'النتائج ولوحة الشرف',
  'المالية والمدفوعات المحلية',
  'إشعارات الواتساب الفورية',
  'النسخ الاحتياطي والبدء',
];

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/**
 * Renders the 8-scene animated promo showcase onto an HTML5 Canvas and records it via
 * canvas.captureStream(30) + MediaRecorder into a downloadable WebM Blob.
 */
export async function exportPromoVideoAsWebM(
  options: ExportPromoVideoOptions
): Promise<Blob> {
  const {
    platformName,
    primaryColor = '#0F766E',
    accentColor = '#0D9488',
    isAr = true,
    onProgress,
    signal,
  } = options;

  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('متصفحك الحالي لا يدعم تصدير الفيديو المباشر (MediaRecorder).');
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('تعذر تهيئة لوحة الرسم لتصدير الفيديو.');
  }

  const stream = canvas.captureStream(30);
  const mimeType = pickSupportedMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('حدث خطأ أثناء تسجيل ملف الفيديو.'));
    };
  });

  // Compact export duration (16s total — 2s per animated scene) so users get a crisp, smooth clip quickly
  const msPerScene = 2000;
  const totalMs = PROMO_SCENES.length * msPerScene;
  const startTime = performance.now();

  recorder.start(250);

  await new Promise<void>((resolve, reject) => {
    const drawFrame = (now: number) => {
      if (signal?.aborted) {
        if (recorder.state !== 'inactive') recorder.stop();
        reject(new DOMException('Export cancelled', 'AbortError'));
        return;
      }

      const elapsedMs = Math.min(totalMs, now - startTime);
      const sceneFloat = elapsedMs / msPerScene;
      const sceneIdx = Math.min(PROMO_SCENES.length - 1, Math.floor(sceneFloat));
      const localT = Math.min(1, sceneFloat - sceneIdx);
      const scene = PROMO_SCENES[sceneIdx];
      const overallPct = Math.round((elapsedMs / totalMs) * 100);

      onProgress?.(overallPct, isAr ? scene.labelAr : scene.labelEn);

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(0.55, primaryColor);
      bg.addColorStop(1, '#0F172A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft decorative radial glow
      const glowX = 240 + Math.sin(elapsedMs / 900) * 80 + sceneIdx * 90;
      const glowY = 180 + Math.cos(elapsedMs / 1100) * 50;
      const rad = ctx.createRadialGradient(glowX, glowY, 20, glowX, glowY, 360);
      rad.addColorStop(0, `${accentColor}55`);
      rad.addColorStop(1, 'rgba(13,148,136,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);

      // Subtle card container
      const enterAlpha = Math.min(1, localT * 3.5);
      const enterOffsetY = (1 - Math.min(1, localT * 3)) * 28;
      ctx.save();
      ctx.globalAlpha = enterAlpha;
      ctx.translate(0, enterOffsetY);

      drawRoundedRect(ctx, 88, 96, width - 176, height - 210, 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();

      // Top badge
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20, 184, 166, 0.22)';
      drawRoundedRect(ctx, width / 2 - 190, 134, 380, 44, 22);
      ctx.fill();
      ctx.font = '700 20px "Cairo", "Segoe UI", sans-serif';
      ctx.fillStyle = '#5EEAD4';
      ctx.fillText(
        `${sceneIdx + 1} / ${PROMO_SCENES.length}  ·  ${isAr ? SCENE_BADGES_AR[sceneIdx] || scene.labelAr : scene.labelEn}`,
        width / 2,
        163
      );

      // Center animated icon medallion
      const pulse = 1 + Math.sin(localT * Math.PI * 2) * 0.04;
      ctx.save();
      ctx.translate(width / 2, 270);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#5EEAD4';
      ctx.stroke();
      ctx.font = '48px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      ctx.fillText(SCENE_ICONS[sceneIdx] || '✨', 0, 18);
      ctx.restore();

      // Scene Heading
      ctx.font = '800 44px "Cairo", "Segoe UI", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(
        sceneIdx === 0 ? platformName : isAr ? scene.labelAr : scene.labelEn,
        width / 2,
        388
      );

      // Scene Subtitle wrapped
      ctx.font = '500 24px "Cairo", "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      const desc = isAr ? scene.voiceoverAr : scene.voiceoverEn;
      const lines = wrapText(ctx, desc, width - 310, 3);
      lines.forEach((line, i) => {
        ctx.fillText(line, width / 2, 446 + i * 38);
      });

      ctx.restore();

      // Footer Brand + Progress bar
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.font = '600 18px "Cairo", "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
      ctx.fillText(`${platformName}  ·  najah-edu`, width / 2, height - 74);

      const barX = 120;
      const barY = height - 48;
      const barW = width - 240;
      drawRoundedRect(ctx, barX, barY, barW, 10, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      drawRoundedRect(ctx, barX, barY, Math.max(12, barW * (elapsedMs / totalMs)), 10, 5);
      ctx.fillStyle = '#2DD4BF';
      ctx.fill();

      if (elapsedMs >= totalMs) {
        if (recorder.state !== 'inactive') recorder.stop();
        resolve();
        return;
      }
      requestAnimationFrame(drawFrame);
    };
    requestAnimationFrame(drawFrame);
  });

  return stopPromise;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
