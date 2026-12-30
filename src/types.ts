export type ScreenView =
  | 'portal'
  | 'school-site'
  | 'login'
  | 'student'
  | 'parent'
  | 'teacher'
  | 'supervisor'
  | 'control'
  | 'principal'
  | 'owner';

export type UserRole =
  | 'student'
  | 'parent'
  | 'teacher'
  | 'supervisor'
  | 'control'
  | 'principal'
  | 'owner';

export type AccountStatus = 'active' | 'suspended';

export type PermissionKey =
  | 'view_grades'
  | 'edit_grades'
  | 'publish_results'
  | 'manage_students'
  | 'manage_classes'
  | 'manage_academic_years'
  | 'manage_attendance'
  | 'manage_accounts'
  | 'manage_school_settings'
  | 'manage_school_news'
  | 'manage_biometrics'
  | 'manage_virtual_classes'
  | 'communicate_parents'
  | 'manage_platform';

export interface TeacherGradeSubjectPair {
  grade: string;
  subjectId: string;
}

export interface TeacherScopeAssignment {
  allowedSubjects: string[];
  allowedGrades: string[];
  allowedSections: string[];
  assignments?: TeacherGradeSubjectPair[];
  canEditAssessment?: boolean;
}

export interface AuthSession {
  role: UserRole;
  name: string;
  email: string;
  title: string;
  schoolName: string;
  academicId?: string;
  permissions: PermissionKey[];
  linkedSeatNumbers?: string[];
  mustChangePassword?: boolean;
  passwordResetReason?: 'initial_setup' | 'temporary_reset';
  teacherScope?: TeacherScopeAssignment;
  biometricEnabled?: boolean;
  biometricRegistered?: boolean;
  canManageGrades?: boolean;
  canManageAttendance?: boolean;
}

export interface ManagedUser {
  id: string;
  role: UserRole;
  identifier: string;
  name: string;
  title: string;
  schoolName: string;
  academicId?: string;
  seatNumber?: string;
  phone?: string;
  status: AccountStatus;
  permissions: PermissionKey[];
  linkedSeatNumbers?: string[];
  teacherScope?: TeacherScopeAssignment;
  mustChangePassword?: boolean;
  biometricEnabled?: boolean;
  biometricRegistered?: boolean;
  canManageGrades?: boolean;
  canManageAttendance?: boolean;
  hasPassword: boolean;
  createdAt: string;
  isDemo?: boolean;
}

export type SchoolStatus = 'active' | 'suspended';

export type SubscriptionPlan = 'المؤسسية' | 'المتقدمة' | 'الأساسية';

export interface School {
  id: string;
  name: string;
  subdomain: string;
  plan: SubscriptionPlan;
  studentCount: number;
  status: SchoolStatus;
  icon: string;
  iconVariant: 'primary' | 'secondary' | 'primary-container' | 'surface' | 'secondary-container';
  resultsPublished: boolean;
  yearRolloverScheduled: boolean;
  monthlyRevenueSar: number;
  isDemo?: boolean;
  /** Per-school override for custom branded Android APK builder (null/undefined = inherit plan flag). */
  allowCustomMobileAppOverride?: boolean | null;
  /** Direct downloadable APK URL once a build is published for the school homepage button. */
  androidApkUrl?: string;
}

export interface PublishedPeriodSummary {
  academicYear: string;
  grade: string;
  semester: AcademicSemester;
}

export interface PublicSchoolSummary {
  id: string;
  name: string;
  subdomain: string;
  status: SchoolStatus;
  resultsPublished: boolean;
  showSchoolHonorRoll?: boolean;
  governorate?: string;
  locationLabel?: string;
  studentCount?: number;
  logoUrl?: string;
  academicYears?: string[];
  grades?: string[];
  publishedPeriods?: PublishedPeriodSummary[];
}

export interface DemoDataCounts {
  schools: number;
  students: number;
  users: number;
  announcements: number;
  financeRecords: number;
  news: number;
  total: number;
}

export interface SubjectCatalogItem {
  id: string;
  name: string;
}

export type AssessmentCalcMode = 'manual' | 'exams_hw_att' | 'monthly_avg' | 'three_month_grid';

export interface MonthlyAssessmentBreakdown {
  mode: AssessmentCalcMode;
  month1: number;          // 0-20 (monthly_avg/exams_hw_att) or 0-10 Exam Month 1 (three_month_grid)
  month2: number;          // 0-20 or 0-10 Exam Month 2 (three_month_grid)
  month3: number;          // 0-20 or 0-10 Exam Month 3 (three_month_grid)
  homework?: number;       // 0-5 (exams_hw_att / three_month_grid average homework)
  attendance?: number;     // 0-5 (exams_hw_att / three_month_grid auto attendance & behavior)
  homeworkMonth1?: number; // 0-5 Month 1 homework (three_month_grid)
  homeworkMonth2?: number; // 0-5 Month 2 homework (three_month_grid)
  homeworkMonth3?: number; // 0-5 Month 3 homework (three_month_grid)
}

export interface SubjectGrade {
  id: string;
  name: string;
  term1Coursework: number;
  term1Exam: number;
  term2Coursework: number;
  term2Exam: number;
  term1Assessment?: MonthlyAssessmentBreakdown;
  term2Assessment?: MonthlyAssessmentBreakdown;
  term1Absent?: boolean;
  term2Absent?: boolean;
}

export type SubjectScoreField =
  | 'term1Coursework'
  | 'term1Exam'
  | 'term2Coursework'
  | 'term2Exam';

export interface EvaluatedSubject extends SubjectGrade {
  term1Total: number;
  term2Total: number;
  yearTotal: number;
  term1Passed: boolean;
  term2Passed: boolean;
  passed: boolean;
  failReason: string | null;
}

export interface StudentEvaluation {
  totalScore: number;
  maxScore: number;
  percentage: number;
  appreciation: string;
  hasFailedSubject: boolean;
  overallPassed: boolean;
  failedSubjectsCount: number;
  topRank: number | null; // 1..10 for top students
  rankLabel: string;
  subjects: EvaluatedSubject[];
}

export interface LeaderboardEntry {
  rank: number;
  rankLabel: string;
  seatNumber: string;
  name: string;
  schoolName: string;
  grade: string;
  academicYear: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  appreciation: string;
}

export interface GradeLeaderboardGroup {
  grade: string;
  academicYear: string;
  students: LeaderboardEntry[];
}

export interface GuardianInfo {
  name: string;
  relation: 'الأب' | 'الأم' | 'الأخ' | 'الوصي';
  nationalId: string;
  phone: string;
  altPhone?: string;
  email: string;
  address: string;
  job?: string;
}

export type StudentEnrollmentStatus = 'active' | 'transferred' | 'suspended';

export type StudentAdmissionType = 'مستجد' | 'منقول';

export interface StudentAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  documentType: 'شهادة انتقال' | 'بيان درجات' | 'ملف صحي / سلوكي' | 'صورة هوية';
  uploadedAt: string;
  dataUrl: string;
}

export interface StudentRecord {
  seatNumber: string;
  academicId: string;
  name: string;
  schoolName: string;
  grade: string;
  classSection: string;
  academicYear: string;
  nationalId: string;
  birthDate: string;
  birthPlace?: string;
  gender: 'ذكر' | 'أنثى';
  nationality: string;
  bloodType?: string;
  address?: string;
  studentPhone?: string;
  enrollmentStatus: StudentEnrollmentStatus;
  admissionType: StudentAdmissionType;
  previousSchoolName?: string;
  previousAcademicYear?: string;
  transferApprovalNumber?: string;
  transferReason?: string;
  transferAttachments?: StudentAttachment[];
  behaviorScore: number;
  attendanceRate: number;
  medicalNotes?: string;
  /** Optional profile photo strictly restricted to male students for optional photo check-in. */
  photoDataUrl?: string;
  avatarUrl?: string;
  photo?: string;
  guardian: GuardianInfo;
  subjects: SubjectGrade[];
  /** True when a newly enrolled student has no grades entered yet. */
  gradesPending?: boolean;
  /** Permanently archived grade snapshots from completed academic years before promotion. */
  archivedYearRecords?: ArchivedStudentYearRecord[];
  isDemo?: boolean;
}

export type AcademicSemester = 'الفصل الدراسي الأول' | 'الفصل الدراسي الثاني';

export interface SchoolAcademicYear {
  id: string;
  schoolName: string;
  label: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: 'نشط' | 'مؤرشف' | 'قادم';
  isPublished?: boolean;
  isLocked?: boolean;
}

export interface AcademicPeriodLock {
  id: string;
  schoolName: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  isPublished: boolean;
  isLocked: boolean;
  unlockedByEmergency?: boolean;
  unlockedBy?: string;
  unlockedAt?: string;
  lockedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  isDemo?: boolean;
}

export interface SchoolGradeLevel {
  id: string;
  schoolName: string;
  name: string;
  stage: 'الابتدائية' | 'المتوسطة' | 'الثانوية';
  order: number;
  active: boolean;
}

export interface ClassRoomSection {
  id: string;
  schoolName: string;
  grade: string;
  sectionName: string;
  homeroomTeacher: string;
  capacity: number;
  roomCode: string;
  dailyPeriods: number;
  virtualRoomEnabled: boolean;
  active: boolean;
}

export type SchoolNewsCategory =
  | 'أخبار المدرسة'
  | 'تعاميم إدارية'
  | 'أنشطة وفعاليات'
  | 'جدول اختبارات'
  | 'إنجازات وتكريم';

export interface SchoolNewsPost {
  id: string;
  schoolName: string;
  title: string;
  summary: string;
  body: string;
  category: SchoolNewsCategory;
  imageUrl?: string;
  eventDate?: string;
  publishedAt: string;
  authorName: string;
  pinned: boolean;
  published: boolean;
  isDemo?: boolean;
}

export type DesignFontFamily =
  | 'Cairo'
  | 'Tajawal'
  | 'IBM Plex Sans Arabic'
  | 'Readex Pro';

export type DesignHeroLayout = 'full-image' | 'gradient' | 'split';
export type DesignCardLayout = 'grid' | 'list';
export type DesignBorderRadius = 'sharp' | 'medium' | 'rounded';

export interface CustomContentSection {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaTarget?: string;
  visible: boolean;
}

export type PlatformSectionKey =
  | 'hero'
  | 'announcements'
  | 'platform-features'
  | 'results-lookup'
  | 'honor-roll'
  | 'subscription-plans'
  | 'school-registration'
  | 'faq'
  | 'contact-directory';

export interface PlatformSectionConfig {
  id: string;
  type: PlatformSectionKey | 'custom';
  label: string;
  visible: boolean;
  order: number;
}

export interface PlatformThemeConfig {
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: DesignFontFamily;
  heroStyle: DesignHeroLayout;
  cardLayout: DesignCardLayout;
  borderRadius: DesignBorderRadius;
  sections: PlatformSectionConfig[];
  customSections: CustomContentSection[];
}

export type SchoolSectionKey =
  | 'hero'
  | 'principal-welcome'
  | 'results-lookup'
  | 'honor-roll'
  | 'admissions'
  | 'news-announcements'
  | 'gallery'
  | 'faculty'
  | 'contact';

export interface SchoolSectionConfig {
  id: string;
  type: SchoolSectionKey | 'custom';
  label: string;
  visible: boolean;
  order: number;
}

export interface SchoolGalleryItem {
  id: string;
  title: string;
  imageUrl: string;
}

export interface SchoolFacultyMember {
  id: string;
  name: string;
  role: string;
  subject?: string;
  bio?: string;
  photoUrl?: string;
}

export interface SchoolHomepageConfig {
  schoolName: string;
  logoUrl?: string;
  motto?: string;
  heroTitle: string;
  heroSubtitle: string;
  principalWelcome: string;
  visionStatement: string;
  missionStatement: string;
  contactPhone: string;
  whatsappPhone?: string;
  contactEmail: string;
  locationLabel: string;
  heroImageUrl: string;
  showNewsFeed: boolean;
  showResultsWidget: boolean;
  showAdmissionForm?: boolean;
  showFacultyShowcase?: boolean;
  facultyMembers?: SchoolFacultyMember[];
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: DesignFontFamily;
  heroStyle: DesignHeroLayout;
  cardLayout: DesignCardLayout;
  borderRadius: DesignBorderRadius;
  gallery: SchoolGalleryItem[];
  sections: SchoolSectionConfig[];
  customSections: CustomContentSection[];
}

export type StudentAdmissionStatus = 'new' | 'approved' | 'rejected';

export interface StudentAdmissionApplication {
  id: string;
  referenceCode: string;
  schoolName: string;
  studentName: string;
  gradeLevel: string;
  previousSchool: string;
  guardianPhone: string;
  notes?: string;
  status: StudentAdmissionStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface SchoolSettings {
  schoolName: string;
  principalName: string;
  activeSemester: 'الفصل الدراسي الأول' | 'الفصل الدراسي الثاني';
  semesterStartDate: string;
  semesterEndDate: string;
  dailyPeriodsCount: number;
  periodDurationMinutes: number;
  maxAbsencePercent: number;
  behaviorStartScore: number;
  lockTeacherGradeEntry: boolean;
  allowParentPortal: boolean;
  allowParentExcuseSubmit: boolean;
  allowStudentCertificatePrint: boolean;
  showSchoolHonorRoll: boolean;
  requireGuardianApprovalForTransfer: boolean;
  allowBiometricLogin: boolean;
  biometricAllowedRoles: UserRole[];
  enforceStrongPasswords: boolean;
  allowVirtualClasses: boolean;
  autoRecordVirtualAttendance: boolean;
  jitsiCustomDomain?: string;
  certificateFooterNote: string;
  schoolAnnouncement: string;
  /** Smart attendance mode: QR only for all students, or optional photo match for males + QR only for females. */
  attendanceMode?: AttendanceMode;
  continuousAssessmentWeights?: ContinuousAssessmentWeights;
  studentIdCardTemplate?: StudentIdCardTemplate;
  aiChatSettings?: AIChatSettings;
}

export type AttendanceMode = 'qr_only' | 'male_photo_female_qr';

export type DailyDiaryTag =
  | 'متميز ومشارك'
  | 'أنجز الواجب'
  | 'لم يحل الواجب'
  | 'تأخر صباحي'
  | 'ملاحظة سلوكية';

export interface DailyDiaryEntry {
  id: string;
  schoolName: string;
  academicYear: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  classSection: string;
  date: string;
  tags: DailyDiaryTag[];
  note: string;
  meritPoints: number;
  badge?: string;
  recordedBy: string;
  recordedByRole: 'teacher' | 'principal';
  createdAt: string;
}

export type VirtualClassStatus = 'scheduled' | 'live' | 'ended';

export interface VirtualClassSession {
  id: string;
  schoolName: string;
  academicYear: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description?: string;
  grade: string;
  classSection: string;
  teacherId: string;
  teacherName: string;
  roomName: string;
  jitsiServerUrl: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  status: VirtualClassStatus;
  allowStudentMicOnEntry: boolean;
  allowStudentCameraOnEntry: boolean;
  joinedSeatNumbers: string[];
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface SecurityAuditEntry {
  id: string;
  scope: 'school' | 'platform';
  schoolName?: string;
  actorIdentifier: string;
  actorRole: string;
  action: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export interface AttendanceLogEntry {
  id: string;
  seatNumber: string;
  schoolName: string;
  date: string;
  status: 'حاضر' | 'غائب' | 'متأخر' | 'بعذر مقبول';
  note: string;
  recordedBy: string;
  arrivalTime?: string;
  verificationMethod?: 'qr' | 'male_photo' | 'manual';
}

export interface ParentNotification {
  id: string;
  schoolName: string;
  seatNumber: string;
  studentName: string;
  senderName: string;
  senderRole: 'principal' | 'teacher' | 'control' | 'parent';
  category: 'أكاديمي' | 'حضور' | 'سلوك' | 'إداري' | 'عذر غياب';
  title: string;
  body: string;
  date: string;
  read: boolean;
}

export interface HistoricalTranscript {
  year: string;
  grade: string;
  school: string;
  percentage: number;
  status: 'ناجح' | 'راسب';
  verificationCode: string;
}

export interface RecordedLesson {
  id: string;
  subject: string;
  title: string;
  teacher: string;
  duration: string;
  date: string;
  watched: boolean;
}

export interface AssignmentItem {
  id: string;
  subject: string;
  title: string;
  dueDate: string;
  status: 'مكتمل' | 'قيد التسليم' | 'اختبار قادم';
  score?: string;
  submittedAnswer?: string;
}

export type SocialPlatformKey =
  | 'whatsapp'
  | 'facebook'
  | 'x'
  | 'instagram'
  | 'telegram'
  | 'youtube'
  | 'email'
  | 'phone';

export interface SocialLinkEntry {
  value: string;
  visible: boolean;
}

export type PlatformSocialLinks = Record<SocialPlatformKey, SocialLinkEntry>;

export interface TrustStatItem {
  id: string;
  value: string;
  label: string;
}

export interface ValuePropositionItem {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface PlatformSettings {
  platformName: string;
  platformTagline: string;
  logoUrl?: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;
  contactAddress: string;
  supportEmail: string;
  supportPhone: string;
  activeAcademicYear: string;
  jitsiServerUrl: string;
  allowSelfRegistration: boolean;
  maintenanceMode: boolean;
  showHomeLeaderboard: boolean;
  allowPublicResultLookup: boolean;
  allowCertificatePrinting: boolean;
  announcementBanner: string;
  maxCourseworkPerTerm: number;
  maxExamPerTerm: number;
  termPassThreshold: number;
  honorRollTopCount: number;
  homeLeaderboardLimit: number;
  trustStats?: TrustStatItem[];
  valuePropositions?: ValuePropositionItem[];
  faqs?: FaqItem[];
  socialLinks?: PlatformSocialLinks;
  brochurePdfUrl?: string;
  promoVoiceoverUrl?: string;
  promoVideoMp4Url?: string;
  /** Master platform-wide switch to enable/mute all sounds, chimes, applause & voiceovers. */
  globalSoundEnabled?: boolean;
  themeConfig: PlatformThemeConfig;
  aiChatSettings?: AIChatSettings;
}

export type AIChatScope = 'platform' | 'school';

export interface AIChatSettings {
  enabled: boolean;
  welcomeMessage: string;
  customKnowledgeBase: string;
}

export interface AIChatLead {
  id: string;
  scope: AIChatScope;
  schoolName?: string;
  schoolSlug?: string;
  googleSub: string;
  name: string;
  email: string;
  picture?: string;
  messageCount: number;
  lastMessage?: string;
  firstSeenAt: string;
  lastActiveAt: string;
}

export type AIChatActionType =
  | 'lookup_results'
  | 'open_admissions'
  | 'register_school'
  | 'whatsapp';

export interface AIChatAction {
  type: AIChatActionType;
  label: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  actions?: AIChatAction[];
}

export interface AIChatVisitorProfile {
  googleSub: string;
  name: string;
  email: string;
  picture?: string;
  idToken: string;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  ctaLabel: string;
  ctaTarget:
    | '#lookup-section'
    | '#subscription-plans'
    | '#school-registration'
    | '#honor-roll-leaderboard';
  imageUrl?: string;
  active: boolean;
  order: number;
  createdAt: string;
  isDemo?: boolean;
}

export type PlanDurationLabel = 'شهري' | 'فصلي' | 'سنوي';

export interface SubscriptionPlanConfig {
  id: string;
  name: string;
  targetAudience?: string;
  badgeText?: string;
  priceSar: number;
  durationLabel: PlanDurationLabel;
  maxStudents: number;
  unlimitedStudents?: boolean;
  features: string[];
  highlighted?: boolean;
  active: boolean;
  /** Whether schools on this subscription plan can build & publish a custom Android APK app. */
  allowCustomMobileApp?: boolean;
}

export type PaymentMethodType = 'تحويل بنكي' | 'محفظة إلكترونية' | 'دفع نقدي';

export interface PaymentMethodConfig {
  id: string;
  type: PaymentMethodType;
  title: string;
  accountNumber: string;
  beneficiaryName: string;
  instructions: string;
  active: boolean;
}

export type SchoolJoinRequestStatus = 'pending' | 'approved' | 'rejected';

export interface SchoolJoinRequest {
  id: string;
  schoolName: string;
  subdomain: string;
  principalName: string;
  principalEmail: string;
  phone: string;
  planId: string;
  planName: string;
  planPriceSar: number;
  paymentMethodId: string;
  paymentMethodTitle: string;
  paymentReference: string;
  receiptImageDataUrl?: string;
  status: SchoolJoinRequestStatus;
  rejectionReason?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export type PrincipalPasswordResetRequestStatus =
  | 'pending'
  | 'issued'
  | 'completed'
  | 'dismissed';

export interface PrincipalPasswordResetRequest {
  id: string;
  schoolName: string;
  principalUserId: string;
  principalName: string;
  principalIdentifier: string;
  note?: string;
  status: PrincipalPasswordResetRequestStatus;
  requestedAt: string;
  issuedAt?: string;
  issuedBy?: string;
  completedAt?: string;
}

export interface TuitionInstallmentTemplate {
  id: string;
  title: string;
  amountSar: number;
  dueDate: string;
}

export interface GradeFeeStructure {
  id: string;
  schoolName: string;
  academicYear: string;
  grade: string;
  totalTuitionSar: number;
  installments: TuitionInstallmentTemplate[];
  notes?: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface SchoolPaymentMethodConfig {
  id: string;
  schoolName: string;
  type: PaymentMethodType;
  title: string;
  accountNumber: string;
  beneficiaryName: string;
  instructions: string;
  active: boolean;
}

export type FeePaymentStatus = 'confirmed' | 'pending_review' | 'rejected';

export interface StudentFeePayment {
  id: string;
  schoolName: string;
  academicYear: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  installmentId?: string;
  installmentTitle?: string;
  amountSar: number;
  paymentMethodTitle: string;
  paymentReference: string;
  receiptNote?: string;
  paidAt: string;
  paidTime?: string;
  voucherNumber?: string;
  balanceAfterSar?: number;
  guardianPhone?: string;
  status: FeePaymentStatus;
  submittedByRole: 'principal' | 'parent' | 'student';
  recordedBy: string;
  isDemo?: boolean;
}

export interface StudentInstallmentProgress extends TuitionInstallmentTemplate {
  paidTowardsSar: number;
  status: 'مدفوع' | 'مدفوع جزئياً' | 'مستحق';
}

export interface StudentFinanceSummary {
  seatNumber: string;
  studentName: string;
  grade: string;
  academicYear: string;
  totalFeeSar: number;
  paidSar: number;
  pendingReviewSar: number;
  remainingSar: number;
  installments: StudentInstallmentProgress[];
  payments: StudentFeePayment[];
}

export type TimetableWeekday =
  | 'sat'
  | 'sun'
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu';

export interface TimetableEntry {
  id: string;
  schoolName: string;
  grade: string;
  classSection: string;
  weekday: TimetableWeekday;
  periodNumber: number; // 1..8
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectId: string;
  subjectName: string;
  teacherId?: string;
  teacherName: string;
  roomLabel?: string;
  virtualClassId?: string;
  updatedAt: string;
}

export type HomeworkKind = 'homework' | 'quiz';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface HomeworkItem {
  id: string;
  schoolName: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  classSection: string; // '' means all sections of grade
  subjectId: string;
  subjectName: string;
  kind: HomeworkKind;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  maxScore: number; // usually 5 for continuous assessment sync or 10/20
  assessmentMonth: 1 | 2 | 3; // which month or homework component to sync into
  questions?: QuizQuestion[];
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface HomeworkSubmission {
  id: string;
  homeworkId: string;
  schoolName: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  classSection: string;
  answerText?: string;
  quizAnswers?: number[];
  score: number;
  maxScore: number;
  graded: boolean;
  gradedBy?: string;
  feedback?: string;
  syncedToAssessment: boolean;
  syncedScoreValue?: number;
  submittedAt: string;
  gradedAt?: string;
}

// ────────────────────────────────────────────────────────────
// Staff HR, Daily Attendance & Monthly Payroll Types
// ────────────────────────────────────────────────────────────
export type StaffPayType = 'fixed_monthly' | 'hourly_class';

export type StaffAttendanceStatus =
  | 'حاضر'
  | 'تأخر'
  | 'إجازة بعذر'
  | 'غياب بدون عذر';

export interface StaffCompensationProfile {
  staffId: string;
  schoolName: string;
  staffName: string;
  roleTitle: string;
  roleKey: UserRole;
  phone?: string;
  payType: StaffPayType;
  /** Fixed monthly salary in YER (if payType === 'fixed_monthly'). */
  baseMonthlySalaryYer: number;
  /** Hourly / per-class rate in YER (if payType === 'hourly_class'). */
  hourlyOrClassRateYer: number;
  /** Standard monthly hours/classes delivered (used for hourly_class). */
  standardClassesPerMonth: number;
  /** Rate per extra/overtime class or hour in YER. */
  overtimeRateYer: number;
  /** Deduction per unexcused absence day in YER (defaults to daily base rate if 0). */
  absenceDeductionPerDayYer: number;
  updatedAt: string;
}

export interface StaffAttendanceLog {
  id: string;
  schoolName: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  status: StaffAttendanceStatus;
  checkInTime?: string; // HH:mm
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface StaffPayrollAdjustment {
  id: string;
  schoolName: string;
  staffId: string;
  month: string; // YYYY-MM
  extraClassesCount: number;
  bonusesYer: number;
  advancesLoansYer: number;
  manualDeductionYer: number;
  note?: string;
  updatedAt: string;
}

export interface StaffPayrollCalculation {
  staffId: string;
  staffName: string;
  roleTitle: string;
  month: string;
  payType: StaffPayType;
  baseSalaryYer: number;
  overtimeCount: number;
  overtimeAmountYer: number;
  bonusesYer: number;
  grossSalaryYer: number;
  presentDays: number;
  lateDays: number;
  excusedLeaveDays: number;
  unexcusedAbsenceDays: number;
  absenceDeductionYer: number;
  advancesLoansYer: number;
  manualDeductionYer: number;
  totalDeductionsYer: number;
  netPayableYer: number;
}

export interface StaffSalaryVoucher {
  id: string;
  voucherNumber: string; // SAL-YYYY-NNNN
  schoolName: string;
  staffId: string;
  staffName: string;
  roleTitle: string;
  staffPhone?: string;
  month: string; // YYYY-MM
  payType: StaffPayType;
  baseSalaryYer: number;
  overtimeAmountYer: number;
  bonusesYer: number;
  absenceDeductionYer: number;
  advancesLoansYer: number;
  manualDeductionYer: number;
  netPaidYer: number;
  paymentMethod: string;
  note?: string;
  issuedBy: string;
  issuedAt: string;
}

// ────────────────────────────────────────────────────────────
// End-of-Year Student Promotion & Archiving Types
// ────────────────────────────────────────────────────────────
export interface ArchivedStudentYearRecord {
  id: string;
  seatNumber: string;
  academicYear: string;
  grade: string;
  classSection: string;
  status: 'promoted' | 'retained';
  targetGrade?: string;
  targetAcademicYear?: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  failedSubjects: string[];
  subjects: SubjectGrade[];
  archivedAt: string;
  archivedBy: string;
}

export interface StudentPromotionPreviewItem {
  seatNumber: string;
  name: string;
  currentGrade: string;
  classSection: string;
  eligible: boolean;
  reasonAr: string;
  percentage: number;
  failedSubjects: string[];
}

export interface StudentPromotionResult {
  completedAcademicYear: string;
  sourceGrade: string;
  targetGrade: string;
  newAcademicYear: string;
  promotedCount: number;
  retainedCount: number;
  promotedStudents: StudentPromotionPreviewItem[];
  retainedStudents: StudentPromotionPreviewItem[];
  executedAt: string;
}

// ────────────────────────────────────────────────────────────
// Plan-Based Mobile App Upgrade Requests
// ────────────────────────────────────────────────────────────
export interface AppUpgradeRequest {
  id: string;
  schoolId: string;
  schoolName: string;
  currentPlan: SubscriptionPlan;
  requestedBy: string;
  note?: string;
  status: 'pending' | 'reviewed';
  createdAt: string;
}

// ────────────────────────────────────────────────────────────
// Student Transfer & Financial Clearance System
// ────────────────────────────────────────────────────────────
export type StudentTransferRequestStatus = 'pending' | 'approved' | 'rejected';

export interface StudentTransferRequest {
  id: string;
  certificateNumber?: string; // TRF-YYYY-NNNN once approved
  qrPayload?: string;
  schoolName: string;
  schoolSubdomain?: string;
  studentSeatNumber: string;
  studentAcademicId: string;
  studentName: string;
  studentGrade: string;
  studentClassSection: string;
  academicYear: string;
  requestedByRole: 'student' | 'parent';
  requestedByName: string;
  targetSchoolType: 'najah' | 'external';
  targetSchoolName: string;
  targetSchoolSubdomain?: string;
  reason: string;
  status: StudentTransferRequestStatus;
  unpaidBalanceYer: number;
  waivedByPrincipal?: boolean;
  waiverReason?: string;
  clearedAtApproval?: boolean;
  gradeSummarySnapshot?: {
    hasGrades: boolean;
    percentage: number;
    subjectsCount: number;
    subjects: SubjectGrade[];
  };
  forwardedAdmissionId?: string;
  decisionNote?: string;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

// ────────────────────────────────────────────────────────────
// Automated Continuous Assessment Weights (20 marks total)
// ────────────────────────────────────────────────────────────
export interface ContinuousAssessmentWeights {
  monthlyExamsWeight: number; // default 10
  homeworkWeight: number;     // default 4
  attendanceWeight: number;   // default 3
  behaviorWeight: number;     // default 3
}

// ────────────────────────────────────────────────────────────
// Smart Student ID Card Visual Template Customizer
// ────────────────────────────────────────────────────────────
export type IdCardOrientation = 'horizontal' | 'vertical';
export type IdCardThemePreset = 'royal_blue' | 'emerald_teal' | 'prestige_gold' | 'school_brand';
export type IdCardBorderStyle = 'solid' | 'double' | 'minimal' | 'gradient';
export type IdCardPatternStyle = 'none' | 'dots' | 'grid' | 'diamond';

export interface StudentIdCardTemplate {
  orientation: IdCardOrientation;
  themePreset: IdCardThemePreset;
  borderStyle: IdCardBorderStyle;
  cornerRadius: 'sharp' | 'rounded' | 'soft';
  patternStyle: IdCardPatternStyle;
  customPrimaryColor?: string;
  customAccentColor?: string;
  showSchoolLogoAndName: boolean;
  showStudentPhoto: boolean;
  femalePhotoPrivacyEmblem: boolean;
  showStudentName: boolean;
  showGradeAndSection: boolean;
  showSeatNumber: boolean;
  showAcademicId: boolean;
  showAcademicYear: boolean;
  showGuardianPhone: boolean;
  showQrCode: boolean;
  showPrincipalStamp: boolean;
  principalStampLabel: string;
  principalSignatureUrl?: string;
  footerNotice: string;
}

// ────────────────────────────────────────────────────────────
// Executive & User Notification Center Types
// ────────────────────────────────────────────────────────────
export type NotificationPriority = 'normal' | 'priority' | 'urgent';

export type NotificationCategory =
  | 'registration'
  | 'subscription'
  | 'apk_build'
  | 'ai_lead'
  | 'admission'
  | 'transfer'
  | 'finance'
  | 'grades'
  | 'attendance'
  | 'library'
  | 'article_comment'
  | 'system';

export interface PlatformNotificationItem {
  id: string;
  targetRole: UserRole;
  schoolName?: string; // scoped to school for principal/teacher/control/student/parent
  targetSeatNumbers?: string[]; // optional targeting for student/parent
  category: NotificationCategory;
  priority: NotificationPriority;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  targetTab?: string;
  entityId?: string;
  readByUserIds: string[];
  createdAt: string;
}

// ────────────────────────────────────────────────────────────
// Digital Library & Yemeni Ministerial Exam Models Types
// ────────────────────────────────────────────────────────────
export type LibraryResourceType =
  | 'pdf_summary'
  | 'worksheet'
  | 'ministerial_exam'
  | 'reference_book';

export interface DigitalLibraryItem {
  id: string;
  scope: 'platform' | 'school';
  schoolName?: string; // undefined when platform-wide (e.g. ministerial exam models)
  title: string;
  description: string;
  resourceType: LibraryResourceType;
  grade: string;
  subject: string;
  academicYear: string;
  fileUrl: string;
  fileName?: string;
  fileSizeLabel?: string;
  downloadCount: number;
  uploadedBy: string;
  uploadedByRole: UserRole;
  createdAt: string;
}

// ────────────────────────────────────────────────────────────
// Interactive Educational Articles & Blog Types
// ────────────────────────────────────────────────────────────
export type ArticleScope = 'platform' | 'school';

export interface ArticleComment {
  id: string;
  articleId: string;
  authorName: string;
  authorRole: string; // e.g., 'student' | 'parent' | 'teacher' | 'principal' | 'owner' | 'visitor'
  authorRoleLabelAr: string;
  authorRoleLabelEn: string;
  content: string;
  createdAt: string;
}

export interface ArticlePost {
  id: string;
  scope: ArticleScope;
  schoolName?: string;
  schoolSlug?: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  coverImageUrl?: string;
  authorName: string;
  authorRole: UserRole;
  commentsEnabled: boolean;
  published: boolean;
  likesCount: number;
  likedByIds: string[];
  comments: ArticleComment[];
  pinned?: boolean;
  displayOrder?: number;
  createdAt: string;
  updatedAt?: string;
}

// ────────────────────────────────────────────────────────────
// Offline-First Sync Queue Types
// ────────────────────────────────────────────────────────────
export type OfflineQueueActionType = 'attendance' | 'assessment_bulk';

export interface OfflineSyncQueueItem {
  id: string;
  type: OfflineQueueActionType;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH';
  payload: Record<string, unknown>;
  schoolName?: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

// ────────────────────────────────────────────────────────────
// AI Academic Performance Insights Types
// ────────────────────────────────────────────────────────────
export interface AiSubjectPassMetric {
  subject: string;
  studentsEvaluated: number;
  passedCount: number;
  failedCount: number;
  passRate: number;
  avgScore: number;
}

export interface AiAtRiskStudent {
  seatNumber: string;
  name: string;
  grade: string;
  percentage: number;
  failedSubjects: string[];
  attendanceRate: number;
  guardianPhone?: string;
  riskReason: string;
}

export interface AiGradeAnalysisResult {
  generatedAt: string;
  model: string;
  gradeFilter: string;
  totalStudents: number;
  overallPassRate: number;
  subjectMetrics: AiSubjectPassMetric[];
  weakSubjects: string[];
  atRiskStudents: AiAtRiskStudent[];
  executiveSummaryAr: string;
  executiveSummaryEn: string;
  recommendationsAr: string[];
  recommendationsEn: string[];
}

// ────────────────────────────────────────────────────────────
// Background Push Notification Subscription Types
// ────────────────────────────────────────────────────────────
export type PushPlatformType = 'web' | 'capacitor';

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  role: UserRole;
  schoolName?: string;
  seatNumbers?: string[];
  platform: PushPlatformType;
  endpoint?: string;
  keys?: PushSubscriptionKeys;
  fcmToken?: string;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

