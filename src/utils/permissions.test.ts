import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS_AR,
  hasAttendanceManagementAccess,
  hasGradeManagementAccess,
} from './permissions.ts';

test('supervisor role defaults to attendance-only permissions with no grade or admin access', () => {
  const perms = DEFAULT_ROLE_PERMISSIONS.supervisor;
  assert.deepEqual(perms, ['manage_attendance']);
  assert.equal(ROLE_LABELS_AR.supervisor, 'مشرف');
  assert.equal(hasAttendanceManagementAccess('supervisor', perms), true);
  assert.equal(hasGradeManagementAccess('supervisor', perms), false);
  assert.equal(perms.includes('edit_grades'), false);
  assert.equal(perms.includes('publish_results'), false);
  assert.equal(perms.includes('manage_accounts'), false);
  assert.equal(perms.includes('manage_school_settings'), false);
  assert.equal(perms.includes('manage_platform'), false);
});

test('hasAttendanceManagementAccess enforces explicit flags and role boundaries', () => {
  // Principal always has attendance access
  assert.equal(hasAttendanceManagementAccess('principal', [], false), true);

  // Owner, student, and parent can never manage attendance
  assert.equal(hasAttendanceManagementAccess('owner', ['manage_attendance'], true), false);
  assert.equal(hasAttendanceManagementAccess('student', ['manage_attendance'], true), false);
  assert.equal(hasAttendanceManagementAccess('parent', ['manage_attendance'], true), false);

  // Explicit false revokes attendance access for supervisor/teacher/control
  assert.equal(hasAttendanceManagementAccess('supervisor', ['manage_attendance'], false), false);
  assert.equal(hasAttendanceManagementAccess('teacher', ['manage_attendance'], false), false);
  assert.equal(hasAttendanceManagementAccess('control', ['manage_attendance'], false), false);

  // Explicit true grants attendance access to teacher/control
  assert.equal(hasAttendanceManagementAccess('teacher', [], true), true);
  assert.equal(hasAttendanceManagementAccess('control', [], true), true);

  // Control defaults to attendance-enabled unless explicitly revoked
  assert.equal(DEFAULT_ROLE_PERMISSIONS.control.includes('manage_attendance'), true);
  assert.equal(hasAttendanceManagementAccess('control', DEFAULT_ROLE_PERMISSIONS.control), true);
  assert.equal(hasAttendanceManagementAccess('control', []), true);

  // Fallback to permission list when explicit flag is undefined
  assert.equal(hasAttendanceManagementAccess('teacher', ['manage_attendance']), true);
  assert.equal(hasAttendanceManagementAccess('teacher', ['view_grades']), false);
});
