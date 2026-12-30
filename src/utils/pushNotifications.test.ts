import assert from 'node:assert/strict';
import test from 'node:test';
import { estimateReadingTimeMinutes, sortArticlesForDisplay } from './articleUtils.ts';
import {
  buildNotificationScopeKey,
  extractTabFromNotificationData,
  hashNotificationIdToInt,
  matchesNotificationScope,
  sanitizeDeepLinkUrl,
  SHARED_NOTIFICATIONS_STORAGE_KEY,
  urlBase64ToUint8Array,
} from './pushNotifications.ts';

test('sortArticlesForDisplay puts pinned articles first, then displayOrder asc, then createdAt desc', () => {
  const items = [
    { id: 'old-unpinned', pinned: false, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'new-unpinned', pinned: false, createdAt: '2026-06-01T00:00:00Z' },
    { id: 'pin-order-2', pinned: true, displayOrder: 2, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'pin-order-1', pinned: true, displayOrder: 1, createdAt: '2026-02-01T00:00:00Z' },
    { id: 'ordered-3', pinned: false, displayOrder: 3, createdAt: '2026-01-05T00:00:00Z' },
  ];
  const sorted = sortArticlesForDisplay(items).map((x) => x.id);
  assert.deepEqual(sorted, [
    'pin-order-1',
    'pin-order-2',
    'ordered-3',
    'new-unpinned',
    'old-unpinned',
  ]);
});

test('estimateReadingTimeMinutes enforces minimum 1 minute and scales by word count', () => {
  assert.equal(estimateReadingTimeMinutes('خبر قصير جداً'), 1);
  const longText = Array.from({ length: 400 }, () => 'كلمة').join(' ');
  assert.equal(estimateReadingTimeMinutes(longText), 3);
});

test('urlBase64ToUint8Array decodes base64url VAPID key cleanly', () => {
  const bytes = urlBase64ToUint8Array('AQAB');
  assert.deepEqual(Array.from(bytes), [1, 0, 1]);
});

test('sanitizeDeepLinkUrl blocks javascript: and protocol-relative URLs', () => {
  assert.equal(sanitizeDeepLinkUrl('/?role=parent&tab=finance'), '/?role=parent&tab=finance');
  assert.equal(sanitizeDeepLinkUrl('//evil.example.com/phish'), '/');
  assert.equal(sanitizeDeepLinkUrl('javascript:alert(1)'), '/');
  assert.equal(sanitizeDeepLinkUrl('https://evil.example.com'), '/');
});

test('extractTabFromNotificationData reads targetTab or URL query param', () => {
  assert.equal(extractTabFromNotificationData({ targetTab: 'grades' }), 'grades');
  assert.equal(extractTabFromNotificationData({ url: '/?role=parent&tab=attendance' }), 'attendance');
  assert.equal(extractTabFromNotificationData({ url: '/' }), null);
});

test('hashNotificationIdToInt returns deterministic positive 31-bit Android IDs', () => {
  const id1 = hashNotificationIdToInt('notif-12345');
  const id2 = hashNotificationIdToInt('notif-12345');
  const id3 = hashNotificationIdToInt('notif-67890');
  assert.equal(id1, id2);
  assert.notEqual(id1, id3);
  assert.ok(id1 > 0 && id1 < 2147483647);
});

test('buildNotificationScopeKey scopes feeds safely by role, school, and userId', () => {
  const k = buildNotificationScopeKey({
    role: 'student',
    schoolName: 'مدرسة النور',
    userId: '2026-001',
  });
  assert.ok(k.startsWith('najah_notif_feed_student_'));
  assert.ok(k.endsWith('_2026-001'));
});

test('SHARED_NOTIFICATIONS_STORAGE_KEY and matchesNotificationScope filter by role, school, and seat numbers', () => {
  assert.equal(SHARED_NOTIFICATIONS_STORAGE_KEY, 'najah_notifications_store');
  const item = {
    id: 'n-1',
    targetRole: 'parent',
    schoolName: 'مدرسة النور',
    targetSeatNumbers: ['204815'],
    titleAr: 'تنبيه حضور',
    titleEn: 'Attendance alert',
    bodyAr: 'تم تسجيل الحضور',
    bodyEn: 'Check-in recorded',
    createdAt: '2026-01-01T00:00:00Z',
  };
  assert.equal(matchesNotificationScope(item, { role: 'parent', schoolName: 'مدرسة النور', seatNumbers: ['204815'] }), true);
  assert.equal(matchesNotificationScope(item, { role: 'parent', schoolName: 'مدرسة النور', seatNumbers: ['999999'] }), false);
  assert.equal(matchesNotificationScope(item, { role: 'student', schoolName: 'مدرسة النور', seatNumbers: ['204815'] }), false);
  assert.equal(matchesNotificationScope(item, { role: 'parent', schoolName: 'مدرسة أخرى', seatNumbers: ['204815'] }), false);
});
