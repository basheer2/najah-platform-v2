import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildVerificationUrl,
  decryptUrlPayload,
  encryptUrlPayload,
  escapeCsvCell,
  sanitizeSafeImageUrl,
  sanitizeSafeUrl,
  sanitizeTextInput,
} from './security.ts';
import {
  localizeAppreciation,
  localizeAttendanceStatus,
  localizeGrade,
  localizeLibraryType,
  localizeSemester,
  localizeSubject,
} from './localization.ts';
import { isProbablyNetworkError } from './offlineSync.ts';

test('sanitizeTextInput strips HTML tags and control characters', () => {
  assert.equal(sanitizeTextInput('<script>alert(1)</script>Hello\u0000'), 'scriptalert(1)/scriptHello');
  assert.equal(sanitizeTextInput('  مرحباً  '), 'مرحباً');
  assert.equal(sanitizeTextInput(123), '');
});

test('sanitizeSafeUrl allows http/https/relative paths and blocks javascript/data', () => {
  assert.equal(sanitizeSafeUrl('https://example.com/file.pdf'), 'https://example.com/file.pdf');
  assert.equal(sanitizeSafeUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(sanitizeSafeUrl('/portal'), '/portal');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeUrl('//evil.com'), '');
});

test('sanitizeSafeImageUrl allows raster base64 and https URLs only', () => {
  assert.equal(sanitizeSafeImageUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.equal(sanitizeSafeImageUrl('data:image/svg+xml;base64,AAAA'), '');
  assert.equal(sanitizeSafeImageUrl('https://cdn.example.com/img.webp'), 'https://cdn.example.com/img.webp');
});

test('escapeCsvCell neutralizes formula injection', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('Normal'), 'Normal');
});

test('encryptUrlPayload and decryptUrlPayload round-trip and reject tampering', () => {
  const token = encryptUrlPayload({ t: 'certificate', r: 'CERT-2026-001', s: 'alnoor' });
  const decoded = decryptUrlPayload<{ t: string; r: string; s: string }>(token);
  assert.ok(decoded);
  assert.equal(decoded.t, 'certificate');
  assert.equal(decoded.r, 'CERT-2026-001');
  assert.equal(decoded.s, 'alnoor');

  // Tamper checksum
  assert.equal(decryptUrlPayload(`${token}x`), null);
  // Tamper payload
  const [, sig] = token.split('.');
  const fakePayload = Buffer.from(JSON.stringify({ t: 'certificate', r: 'FORGED' })).toString('base64url');
  assert.equal(decryptUrlPayload(`${fakePayload}.${sig}`), null);
});

test('buildVerificationUrl attaches v param cleanly', () => {
  const url = buildVerificationUrl('https://najah.edu/verify', {
    type: 'voucher',
    ref: 'SAL-2026-0001',
    school: 'alnoor',
  });
  assert.ok(url.startsWith('https://najah.edu/verify?v='));
});

test('English localization helpers map grades, subjects, ratings, attendance, and library types', () => {
  assert.equal(localizeGrade('الصف الأول الأساسي', 'en'), 'Grade 1 (Basic)');
  assert.equal(localizeGrade('الثالث الثانوي — علمي', 'en'), 'Grade 12 (3rd Sec - Science)');
  assert.equal(localizeAppreciation('ممتاز', 'en'), 'Excellent');
  assert.equal(localizeAppreciation('جيد جداً', 'en'), 'Very Good');
  assert.equal(localizeAppreciation('راسب', 'en'), 'Fail');
  assert.equal(localizeSemester('الفصل الدراسي الأول', 'en'), 'First Semester');
  assert.equal(localizeSubject('الرياضيات', 'en'), 'Mathematics');
  assert.equal(localizeAttendanceStatus('حاضر', 'en'), 'Present');
  assert.equal(localizeAttendanceStatus('غائب', 'en'), 'Absent');
  assert.equal(localizeLibraryType('ministerial_exam', 'en'), 'Ministerial Exam Model');
  assert.equal(localizeLibraryType('ministerial_exam', 'ar'), 'نموذج اختبار وزاري');
});

test('isProbablyNetworkError detects offline/fetch failures', () => {
  assert.equal(isProbablyNetworkError(new TypeError('Failed to fetch')), true);
  assert.equal(isProbablyNetworkError(new Error('NetworkError when attempting to fetch')), true);
  assert.equal(isProbablyNetworkError(new Error('Validation error: invalid grade')), false);
});
