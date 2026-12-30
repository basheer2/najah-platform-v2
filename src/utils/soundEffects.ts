/**
 * Zero-dependency Interactive Sound Effects & Arabic Voice Feedback Engine.
 * Uses the native Web Audio API for synthesized tones/applause and the
 * Web Speech Synthesis API (`ar-SA`) for personalized Arabic voice messages.
 */

export const SOUND_STORAGE_KEY = 'isSoundEnabled';

export type ResultAudioTier = 'excellence' | 'pass' | 'encouragement';

export interface ResultCelebrationParams {
  studentName: string;
  percentage: number;
  rating?: string;
  topRank?: number | null;
  rankLabel?: string | null;
}

type SoundEnabledListener = (enabled: boolean) => void;

const listeners = new Set<SoundEnabledListener>();
const globalListeners = new Set<SoundEnabledListener>();
let sharedAudioCtx: AudioContext | null = null;
let memoryFallbackEnabled = true;
let globalSoundAllowed = true;
const lastPlayedByKey = new Map<string, number>();

export function isGlobalSoundEnabled(): boolean {
  return globalSoundAllowed;
}

export function setGlobalSoundEnabled(enabled: boolean): void {
  globalSoundAllowed = Boolean(enabled);
  if (!globalSoundAllowed) {
    stopSpeech();
  }
  for (const listener of globalListeners) {
    try {
      listener(globalSoundAllowed);
    } catch {
      // Isolate listener errors
    }
  }
  for (const listener of listeners) {
    try {
      listener(isSoundEnabled());
    } catch {
      // Isolate listener errors
    }
  }
}

export function subscribeGlobalSoundEnabled(listener: SoundEnabledListener): () => void {
  globalListeners.add(listener);
  return () => {
    globalListeners.delete(listener);
  };
}

export function parseSoundEnabledValue(raw: string | null | undefined): boolean {
  if (raw === 'false' || raw === '0') return false;
  return true;
}

export function isUserSoundEnabled(): boolean {
  if (typeof window === 'undefined') return memoryFallbackEnabled;
  try {
    return parseSoundEnabledValue(window.localStorage.getItem(SOUND_STORAGE_KEY));
  } catch {
    return memoryFallbackEnabled;
  }
}

export function isSoundEnabled(): boolean {
  if (!globalSoundAllowed) return false;
  return isUserSoundEnabled();
}

export function setSoundEnabled(enabled: boolean): void {
  memoryFallbackEnabled = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, memoryFallbackEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota/privacy mode failures
    }
  }
  if (!memoryFallbackEnabled) {
    stopSpeech();
  }
  for (const listener of listeners) {
    try {
      listener(memoryFallbackEnabled);
    } catch {
      // Isolate listener errors
    }
  }
}

export function toggleSoundEnabled(): boolean {
  if (!globalSoundAllowed) {
    stopSpeech();
    return false;
  }
  const next = !isUserSoundEnabled();
  setSoundEnabled(next);
  if (next) {
    playToggleOnClick();
  }
  return next;
}

export function subscribeSoundEnabled(listener: SoundEnabledListener): () => void {
  listeners.add(listener);

  const handleStorage = (e: StorageEvent) => {
    if (e.key === SOUND_STORAGE_KEY) {
      const next = parseSoundEnabledValue(e.newValue);
      memoryFallbackEnabled = next;
      if (!next) stopSpeech();
      listener(next);
    }
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

/**
 * Pure classifier for student result celebration tiers.
 */
export function classifyResultTier(
  percentage: number,
  topRank?: number | null
): ResultAudioTier {
  const numericPct = Number.isFinite(percentage) ? percentage : 0;
  const isTopFive =
    typeof topRank === 'number' && Number.isFinite(topRank) && topRank >= 1 && topRank <= 5;
  if (numericPct >= 90 || isTopFive) return 'excellence';
  if (numericPct >= 50) return 'pass';
  return 'encouragement';
}

/**
 * Pure Arabic voice feedback message builder for student result certificates.
 */
export function buildArabicResultMessage(params: ResultCelebrationParams): {
  tier: ResultAudioTier;
  text: string;
} {
  const cleanName = (params.studentName || 'الطالب').trim();
  const numericPct = Number.isFinite(params.percentage) ? params.percentage : 0;
  const tier = classifyResultTier(numericPct, params.topRank);
  const cleanRating = (params.rating || (tier === 'excellence' ? 'ممتاز' : 'ناجح')).trim();
  const cleanRankLabel = (params.rankLabel || '').trim();
  const hasTopRank =
    typeof params.topRank === 'number' &&
    Number.isFinite(params.topRank) &&
    params.topRank >= 1 &&
    params.topRank <= 5;

  if (tier === 'excellence') {
    const rankPhrase = hasTopRank
      ? cleanRankLabel
        ? `وتصدر قائمة الأوائل (${cleanRankLabel})`
        : `وحصوله على المركز ${params.topRank}`
      : '';
    return {
      tier,
      text: `ألف مبروك للطالب ${cleanName} على هذا التفوق الرائع وحصوله على تقدير ${cleanRating}${rankPhrase ? ` ${rankPhrase}` : ''}.. نفخر بك دائماً!`,
    };
  }

  if (tier === 'pass') {
    return {
      tier,
      text: `مبارك النجاح للطالب ${cleanName} بتقدير ${cleanRating}.. نتمنى لك دوام التوفيق والنجاح`,
    };
  }

  return {
    tier,
    text: `حظاً أوفر في المرات القادمة يا ${cleanName}.. بالجد والاجتهاد ستحقق النجاح بإذن الله`,
  };
}

function canPlay(cooldownKey: string, cooldownMs: number): boolean {
  if (!isSoundEnabled()) return false;
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  const prev = lastPlayedByKey.get(cooldownKey) ?? 0;
  if (now - prev < cooldownMs) return false;
  lastPlayedByKey.set(cooldownKey, now);
  return true;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {
      // Browser autoplay restriction until next user gesture
    });
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  endFreqHz?: number
): void {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqHz, startTime);
  if (typeof endFreqHz === 'number' && endFreqHz !== freqHz) {
    osc.frequency.exponentialRampToValueAtTime(endFreqHz, startTime + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.03);
}

/**
 * Synthesizes warm, realistic crowd applause using bandpass-filtered noise bursts.
 */
function scheduleWarmApplause(ctx: AudioContext, startOffsetSec: number, durationSec: number): void {
  const sampleRate = ctx.sampleRate;
  const bufferSize = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
  const data = buffer.getChannelData(0);

  // Subtle modulated noise simulating overlapping claps
  for (let i = 0; i < bufferSize; i += 1) {
    const t = i / sampleRate;
    const flutter =
      0.55 +
      0.25 * Math.sin(t * 28.0) +
      0.2 * Math.sin(t * 47.0 + 1.1);
    data[i] = (Math.random() * 2 - 1) * flutter;
  }

  const startTime = ctx.currentTime + startOffsetSec;
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(1150, startTime);
  bandpass.Q.setValueAtTime(0.85, startTime);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(320, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(0.09, startTime + 0.28);
  gain.gain.setValueAtTime(0.085, startTime + durationSec * 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  source.connect(bandpass);
  bandpass.connect(highpass);
  highpass.connect(gain);
  gain.connect(ctx.destination);

  source.start(startTime);
  source.stop(startTime + durationSec + 0.05);

  // Add discrete soft clap accents for organic warmth
  for (let c = 0; c < 14; c += 1) {
    const offset = startOffsetSec + 0.08 + c * (durationSec / 16) + (Math.random() * 0.06 - 0.03);
    const clapStart = ctx.currentTime + Math.max(startOffsetSec, offset);
    const clapLen = 0.045;
    const clapBuf = ctx.createBuffer(1, Math.floor(sampleRate * clapLen), sampleRate);
    const ch = clapBuf.getChannelData(0);
    for (let j = 0; j < ch.length; j += 1) {
      ch[j] = (Math.random() * 2 - 1) * Math.exp((-j / ch.length) * 6);
    }
    const clapSrc = ctx.createBufferSource();
    clapSrc.buffer = clapBuf;
    const clapFilter = ctx.createBiquadFilter();
    clapFilter.type = 'bandpass';
    clapFilter.frequency.setValueAtTime(900 + Math.random() * 900, clapStart);
    clapFilter.Q.setValueAtTime(1.4, clapStart);
    const clapGain = ctx.createGain();
    clapGain.gain.setValueAtTime(0.045 + Math.random() * 0.03, clapStart);
    clapSrc.connect(clapFilter);
    clapFilter.connect(clapGain);
    clapGain.connect(ctx.destination);
    clapSrc.start(clapStart);
    clapSrc.stop(clapStart + clapLen + 0.01);
  }
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

function selectArabicVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    return (
      voices.find((v) => v.lang.toLowerCase() === 'ar-sa') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar')) ||
      null
    );
  } catch {
    return null;
  }
}

export function speakArabic(text: string): void {
  if (!isSoundEnabled() || !text.trim()) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.96;
    utterance.pitch = 1.02;
    utterance.volume = 0.92;
    const arabicVoice = selectArabicVoice();
    if (arabicVoice) {
      utterance.voice = arabicVoice;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op on browsers without speech synthesis
  }
}

/**
 * Celebratory fanfare + warm applause for Top Rank / Excellence (>= 90% or Top 5).
 */
export function playExcellenceFanfareAndApplause(): void {
  if (!canPlay('excellence', 600)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Bright celebratory fanfare arpeggio (C5 -> E5 -> G5 -> C6 -> E6)
    scheduleTone(ctx, 523.25, 0, 0.22, 0.085, 'triangle');
    scheduleTone(ctx, 659.25, 0.11, 0.22, 0.09, 'triangle');
    scheduleTone(ctx, 783.99, 0.22, 0.28, 0.095, 'triangle');
    scheduleTone(ctx, 1046.5, 0.34, 0.65, 0.1, 'triangle');
    scheduleTone(ctx, 1318.51, 0.42, 0.58, 0.055, 'sine');
    // Underlying harmonic warm pad chord
    scheduleTone(ctx, 523.25, 0.34, 0.72, 0.04, 'sine');
    scheduleTone(ctx, 659.25, 0.34, 0.72, 0.04, 'sine');
    scheduleTone(ctx, 783.99, 0.34, 0.72, 0.04, 'sine');
    // Synthesized warm applause swell
    scheduleWarmApplause(ctx, 0.18, 1.9);
  } catch {
    // Graceful no-op
  }
}

/**
 * Uplifting major-chord success chime for standard pass (50%..89.9%).
 */
export function playSuccessChime(): void {
  if (!canPlay('pass', 500)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Uplifting C major 7 shimmer
    scheduleTone(ctx, 523.25, 0, 0.32, 0.075, 'sine');
    scheduleTone(ctx, 659.25, 0.08, 0.36, 0.075, 'sine');
    scheduleTone(ctx, 783.99, 0.16, 0.42, 0.08, 'sine');
    scheduleTone(ctx, 1046.5, 0.24, 0.5, 0.065, 'sine');
  } catch {
    // Graceful no-op
  }
}

/**
 * Gentle, soft descending empathetic tone for fail/supplementary (< 50%).
 */
export function playEncouragementTone(): void {
  if (!canPlay('encouragement', 500)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Warm, calm, non-harsh descending motif (E4 -> D4 -> C4)
    scheduleTone(ctx, 329.63, 0, 0.28, 0.06, 'sine');
    scheduleTone(ctx, 293.66, 0.2, 0.32, 0.055, 'sine');
    scheduleTone(ctx, 261.63, 0.42, 0.52, 0.05, 'sine');
  } catch {
    // Graceful no-op
  }
}

let pendingSpeechTimer: number | null = null;

/**
 * Full Smart Student Result celebration: synthesized audio cue + Arabic voice feedback.
 */
export function playResultCelebration(params: ResultCelebrationParams): ResultAudioTier {
  const { tier, text } = buildArabicResultMessage(params);
  if (!isSoundEnabled()) return tier;

  if (pendingSpeechTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }

  let voiceDelayMs = 650;
  if (tier === 'excellence') {
    playExcellenceFanfareAndApplause();
    voiceDelayMs = 950;
  } else if (tier === 'pass') {
    playSuccessChime();
    voiceDelayMs = 600;
  } else {
    playEncouragementTone();
    voiceDelayMs = 650;
  }

  if (typeof window !== 'undefined') {
    pendingSpeechTimer = window.setTimeout(() => {
      pendingSpeechTimer = null;
      speakArabic(text);
    }, voiceDelayMs);
  }

  return tier;
}

/**
 * Crisp high-pitched confirmation beep for valid Smart Attendance QR/Photo check-in.
 */
export function playAttendanceSuccessBeep(): void {
  if (!canPlay('attendance-ok', 220)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 1046.5, 0, 0.09, 0.085, 'sine', 1318.5);
    scheduleTone(ctx, 1567.98, 0.075, 0.11, 0.055, 'sine');
  } catch {
    // Graceful no-op
  }
}

/**
 * Distinct double-tone alert for late arrival, duplicate scan, or unknown QR badge.
 */
export function playAttendanceAlertTone(): void {
  if (!canPlay('attendance-alert', 280)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 520, 0, 0.11, 0.085, 'triangle', 440);
    scheduleTone(ctx, 440, 0.14, 0.14, 0.09, 'triangle', 370);
  } catch {
    // Graceful no-op
  }
}

/**
 * Pleasant receipt/coin confirmation chime when recording tuition payment or generating voucher.
 */
export function playPaymentVoucherChime(): void {
  if (!canPlay('payment', 400)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Bright coin/receipt bell pair (B5 -> E6)
    scheduleTone(ctx, 987.77, 0, 0.12, 0.075, 'sine');
    scheduleTone(ctx, 1318.51, 0.09, 0.34, 0.085, 'sine');
    scheduleTone(ctx, 1975.53, 0.09, 0.24, 0.03, 'triangle');
  } catch {
    // Graceful no-op
  }
}

/**
 * Soft notification ding for Virtual Classroom events (hand raise, live poll, chat message).
 */
export function playClassroomDing(): void {
  if (!canPlay('classroom', 450)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 880, 0, 0.22, 0.06, 'sine');
    scheduleTone(ctx, 1320, 0.015, 0.16, 0.02, 'sine');
  } catch {
    // Graceful no-op
  }
}

/**
 * Subtle soft pop/chime upon saving grades, approving a school, or completing Drive backup.
 */
export function playSavePopChime(): void {
  if (!canPlay('save-pop', 400)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 523.25, 0, 0.08, 0.065, 'sine', 659.25);
    scheduleTone(ctx, 783.99, 0.065, 0.16, 0.075, 'sine');
  } catch {
    // Graceful no-op
  }
}

/**
 * Clear soft warning double-tone for failed save actions.
 */
export function playErrorTone(): void {
  if (!canPlay('error-tone', 450)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 320, 0, 0.11, 0.08, 'triangle');
    scheduleTone(ctx, 210, 0.11, 0.18, 0.085, 'triangle');
  } catch {
    // Graceful no-op
  }
}

function playToggleOnClick(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleTone(ctx, 660, 0, 0.06, 0.06, 'sine', 880);
  } catch {
    // Graceful no-op
  }
}

/**
 * Subtle bell chime for incoming admin/user notifications. Respects both
 * Platform Owner global sound switch and individual user mute preference.
 */
export function playNotificationChime(isUrgent = false): void {
  if (!canPlay(isUrgent ? 'notif-urgent' : 'notif-normal', 1500)) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (isUrgent) {
      scheduleTone(ctx, 880, 0, 0.12, 0.065, 'sine');
      scheduleTone(ctx, 1174.66, 0.12, 0.22, 0.075, 'sine');
    } else {
      scheduleTone(ctx, 783.99, 0, 0.14, 0.05, 'sine');
      scheduleTone(ctx, 1046.5, 0.1, 0.2, 0.05, 'sine');
    }
  } catch {
    // Graceful no-op
  }
}

