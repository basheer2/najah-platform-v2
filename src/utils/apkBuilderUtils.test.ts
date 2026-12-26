import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isValidHexColor,
  isValidRunId,
  mapGithubRunStatus,
  sanitizeApkLogoUrl,
  sanitizePromoVideoUrl,
  sanitizeSchoolSlug,
  validateApkBuildPayload,
} from './apkBuilderUtils.ts';

describe('apkBuilderUtils', () => {
  it('sanitizes valid and invalid school slugs', () => {
    assert.equal(sanitizeSchoolSlug('alnoor.najah-edu.sa'), 'alnoor');
    assert.equal(sanitizeSchoolSlug('Al-Amal School'), 'al-amal-school');
    assert.equal(sanitizeSchoolSlug('---'), '');
    assert.equal(sanitizeSchoolSlug('a'), '');
  });

  it('validates strict hex colors', () => {
    assert.equal(isValidHexColor('#0F766E'), true);
    assert.equal(isValidHexColor('#0d9488'), true);
    assert.equal(isValidHexColor('#0f7'), false);
    assert.equal(isValidHexColor('red'), false);
  });

  it('blocks unsafe or private URLs for APK logo and promo video', () => {
    assert.equal(sanitizeApkLogoUrl('https://cdn.example.com/logo.png'), 'https://cdn.example.com/logo.png');
    assert.equal(sanitizeApkLogoUrl('http://localhost:3000/logo.png'), '');
    assert.equal(sanitizeApkLogoUrl('http://169.254.169.254/latest/meta-data'), '');
    assert.equal(sanitizeApkLogoUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeApkLogoUrl('file:///etc/passwd'), '');

    assert.equal(sanitizePromoVideoUrl('https://cdn.example.com/najah.mp4'), 'https://cdn.example.com/najah.mp4');
    assert.equal(sanitizePromoVideoUrl('/api/public/video/promo_2026.mp4'), '/api/public/video/promo_2026.mp4');
    assert.equal(sanitizePromoVideoUrl('/api/public/video/../secret.mp4'), '');
    assert.equal(sanitizePromoVideoUrl('javascript:alert(1)'), '');
    assert.equal(sanitizePromoVideoUrl('http://127.0.0.1/video.mp4'), '');
  });

  it('validates numeric GitHub Actions run IDs', () => {
    assert.equal(isValidRunId('1234567890'), true);
    assert.equal(isValidRunId('abc123'), false);
    assert.equal(isValidRunId('123/../456'), false);
  });

  it('validates APK build payloads cleanly', () => {
    const ok = validateApkBuildPayload({
      schoolId: 'sch-alnoor',
      schoolName: 'مدرسة النور\nالنموذجية',
      schoolSlug: 'alnoor.najah-edu.sa',
      primaryColor: '#0f766e',
      logoUrl: 'https://cdn.example.com/alnoor.png',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.schoolSlug, 'alnoor');
      assert.equal(ok.data.schoolName, 'مدرسة النور النموذجية');
      assert.equal(ok.data.primaryColor, '#0F766E');
    }

    const badColor = validateApkBuildPayload({
      schoolId: 'sch-alnoor',
      schoolName: 'مدرسة النور',
      schoolSlug: 'alnoor',
      primaryColor: 'not-a-color',
    });
    assert.equal(badColor.ok, false);
  });

  it('maps GitHub Actions status and conclusion to progress states', () => {
    assert.equal(mapGithubRunStatus('queued', null).state, 'queued');
    assert.equal(mapGithubRunStatus('in_progress', null).state, 'in_progress');
    assert.equal(mapGithubRunStatus('completed', 'success').state, 'completed');
    assert.equal(mapGithubRunStatus('completed', 'success').progressPct, 100);
    assert.equal(mapGithubRunStatus('completed', 'failure').state, 'failed');
  });
});
