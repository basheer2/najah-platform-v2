import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOUND_STORAGE_KEY,
  buildArabicResultMessage,
  classifyResultTier,
  isSoundEnabled,
  parseSoundEnabledValue,
  setSoundEnabled,
  subscribeSoundEnabled,
  toggleSoundEnabled,
} from './soundEffects.ts';

test('parseSoundEnabledValue defaults to true unless explicitly false', () => {
  assert.equal(parseSoundEnabledValue(null), true);
  assert.equal(parseSoundEnabledValue(undefined), true);
  assert.equal(parseSoundEnabledValue('true'), true);
  assert.equal(parseSoundEnabledValue('1'), true);
  assert.equal(parseSoundEnabledValue('invalid'), true);
  assert.equal(parseSoundEnabledValue('false'), false);
  assert.equal(parseSoundEnabledValue('0'), false);
});

test('classifyResultTier classifies excellence, pass, and encouragement accurately', () => {
  assert.equal(classifyResultTier(98, 1), 'excellence');
  assert.equal(classifyResultTier(90, null), 'excellence');
  assert.equal(classifyResultTier(88, 5), 'excellence'); // Top 5 rank elevates to excellence
  assert.equal(classifyResultTier(88, 6), 'pass');
  assert.equal(classifyResultTier(89.9, null), 'pass');
  assert.equal(classifyResultTier(50, null), 'pass');
  assert.equal(classifyResultTier(49.9, null), 'encouragement');
  assert.equal(classifyResultTier(0, null), 'encouragement');
  assert.equal(classifyResultTier(Number.NaN, null), 'encouragement');
});

test('buildArabicResultMessage generates personalized Arabic feedback for all three tiers', () => {
  const top = buildArabicResultMessage({
    studentName: 'أحمد العتيبي',
    percentage: 97.5,
    rating: 'ممتاز',
    topRank: 1,
    rankLabel: 'الأول على الصف',
  });
  assert.equal(top.tier, 'excellence');
  assert.match(top.text, /ألف مبروك/);
  assert.match(top.text, /أحمد العتيبي/);
  assert.match(top.text, /ممتاز/);
  assert.match(top.text, /الأول على الصف/);

  const pass = buildArabicResultMessage({
    studentName: 'فاطمة سالم',
    percentage: 76,
    rating: 'جيد جداً',
  });
  assert.equal(pass.tier, 'pass');
  assert.match(pass.text, /مبارك النجاح/);
  assert.match(pass.text, /فاطمة سالم/);
  assert.match(pass.text, /جيد جداً/);

  const fail = buildArabicResultMessage({
    studentName: 'يوسف علي',
    percentage: 42,
    rating: 'راسب',
  });
  assert.equal(fail.tier, 'encouragement');
  assert.match(fail.text, /حظاً أوفر/);
  assert.match(fail.text, /يوسف علي/);
  assert.match(fail.text, /الجد والاجتهاد/);
});

test('sound enabled preference persists via localStorage and notifies subscribers', () => {
  const store = new Map<string, string>();
  const mockWindow = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const originalWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = mockWindow;

  try {
    const events: boolean[] = [];
    const unsubscribe = subscribeSoundEnabled((enabled) => {
      events.push(enabled);
    });

    assert.equal(isSoundEnabled(), true);
    setSoundEnabled(false);
    assert.equal(store.get(SOUND_STORAGE_KEY), 'false');
    assert.equal(isSoundEnabled(), false);

    const toggled = toggleSoundEnabled();
    assert.equal(toggled, true);
    assert.equal(store.get(SOUND_STORAGE_KEY), 'true');
    assert.equal(isSoundEnabled(), true);

    assert.deepEqual(events, [false, true]);
    unsubscribe();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
});
