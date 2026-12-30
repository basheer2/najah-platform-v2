import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type { DigitalLibraryItem, LibraryResourceType, UserRole } from '../types';
import {
  localizeLibraryType,
  YEMEN_GRADE_LEVELS,
} from '../utils/localization';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { sanitizeSafeUrl } from '../utils/security';

interface DigitalLibraryModuleProps {
  token: string;
  role: UserRole;
  canUpload?: boolean;
  defaultGrade?: string;
}

const DEFAULT_SUBJECTS = [
  'القرآن الكريم',
  'التربية الإسلامية',
  'اللغة العربية',
  'الرياضيات',
  'الفيزياء',
  'الكيمياء',
  'الأحياء',
  'اللغة الإنجليزية',
  'العلوم',
  'الاجتماعيات',
  'الحاسوب',
];

export const DigitalLibraryModule: React.FC<DigitalLibraryModuleProps> = ({
  token,
  role,
  canUpload = false,
  defaultGrade = 'all',
}) => {
  const { isEn, t, localizeGrade, localizeSubject } = useLocale();
  const [items, setItems] = useState<DigitalLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState(defaultGrade);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showUpload, setShowUpload] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resourceType, setResourceType] = useState<LibraryResourceType>('pdf_summary');
  const [grade, setGrade] = useState(YEMEN_GRADE_LEVELS[12].nameAr);
  const [subject, setSubject] = useState('الرياضيات');
  const [fileUrl, setFileUrl] = useState('');
  const [fileSizeLabel, setFileSizeLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (gradeFilter && gradeFilter !== 'all') qs.set('grade', gradeFilter);
      if (subjectFilter && subjectFilter !== 'all') qs.set('subject', subjectFilter);
      if (typeFilter && typeFilter !== 'all') qs.set('type', typeFilter);
      if (search.trim()) qs.set('q', search.trim());
      const res = await apiFetch<{ items: DigitalLibraryItem[] }>(
        `/api/library?${qs.toString()}`,
        {},
        token
      );
      setItems(Array.isArray(res.items) ? res.items : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [token, gradeFilter, subjectFilter, typeFilter, search]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = sanitizeSafeUrl(fileUrl);
    if (!title.trim() || !cleanUrl) {
      emitSaveFeedback(
        'error',
        isEn ? 'Enter a title and valid HTTP/HTTPS file link.' : 'يرجى إدخال العنوان ورابط ملف صحيح (http/https).'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ item: DigitalLibraryItem }>(
        '/api/library',
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            resourceType,
            grade,
            subject,
            fileUrl: cleanUrl,
            fileSizeLabel: fileSizeLabel.trim() || undefined,
          }),
        },
        token
      );
      setItems((prev) => [res.item, ...prev]);
      setTitle('');
      setDescription('');
      setFileUrl('');
      setFileSizeLabel('');
      setShowUpload(false);
      emitSaveFeedback(
        'success',
        isEn ? 'Resource added to the Digital Library.' : 'تمت إضافة الملف إلى المكتبة الرقمية بنجاح.'
      );
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (item: DigitalLibraryItem) => {
    const safe = sanitizeSafeUrl(item.fileUrl);
    if (!safe) return;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, downloadCount: x.downloadCount + 1 } : x))
    );
    void apiFetch(`/api/library/${encodeURIComponent(item.id)}/download`, { method: 'POST' }, token, {
      silent: true,
    }).catch(() => undefined);
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDelete = async (item: DigitalLibraryItem) => {
    try {
      await apiFetch(`/api/library/${encodeURIComponent(item.id)}`, { method: 'DELETE' }, token);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      emitSaveFeedback('success', isEn ? 'Resource deleted.' : 'تم حذف الملف من المكتبة.');
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-light-primary" aria-hidden="true" />
            <h2 className="font-headline text-title-lg text-light-on-surface">{t('lib.title')}</h2>
          </div>
          <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
            {t('lib.subtitle')}
          </p>
        </div>

        {(canUpload || role === 'owner' || role === 'principal' || role === 'teacher') && (
          <button
            type="button"
            onClick={() => setShowUpload((p) => !p)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary text-[13px] font-bold shrink-0 cursor-pointer"
          >
            {showUpload ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showUpload ? t('dash.cancel') : t('lib.uploadBtn')}</span>
          </button>
        )}
      </div>

      {/* Upload Drawer */}
      {showUpload && (
        <form
          onSubmit={(e) => void handleUpload(e)}
          className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {isEn ? 'Resource Title *' : 'عنوان الملف / النموذج *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isEn ? 'e.g. Ministerial Math Exam 2024' : 'مثال: نموذج اختبار وزاري — الرياضيات 2024'}
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {isEn ? 'Type' : 'النوع'}
            </label>
            <select
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value as LibraryResourceType)}
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            >
              <option value="pdf_summary">{localizeLibraryType('pdf_summary', isEn ? 'en' : 'ar')}</option>
              <option value="worksheet">{localizeLibraryType('worksheet', isEn ? 'en' : 'ar')}</option>
              <option value="ministerial_exam">{localizeLibraryType('ministerial_exam', isEn ? 'en' : 'ar')}</option>
              <option value="reference_book">{localizeLibraryType('reference_book', isEn ? 'en' : 'ar')}</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {t('lookup.grade')}
            </label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            >
              {YEMEN_GRADE_LEVELS.map((g) => (
                <option key={g.nameAr} value={g.nameAr}>
                  {isEn ? g.nameEn : g.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {t('lookup.subject')}
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            >
              {DEFAULT_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {localizeSubject(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {isEn ? 'File Size (optional)' : 'حجم الملف (اختياري)'}
            </label>
            <input
              type="text"
              value={fileSizeLabel}
              onChange={(e) => setFileSizeLabel(e.target.value)}
              placeholder="1.5 MB"
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {isEn ? 'Direct PDF / Resource URL (https://...) *' : 'رابط الملف المباشر (PDF / Google Drive) *'}
            </label>
            <input
              type="url"
              required
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://example.com/resource.pdf"
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[12px] font-semibold text-light-on-surface-variant mb-1">
              {isEn ? 'Description' : 'وصف مختصر'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-10 rounded-xl bg-light-primary text-light-on-primary font-bold text-[13px] cursor-pointer disabled:opacity-50"
            >
              {submitting ? '...' : t('dash.save')}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-light-outline absolute top-3 start-3" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('lib.searchPh')}
            className="w-full h-10 ps-9 pe-3 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-[13px]"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-[13px]"
        >
          <option value="all">{t('lookup.allGrades')}</option>
          {YEMEN_GRADE_LEVELS.map((g) => (
            <option key={g.nameAr} value={g.nameAr}>
              {isEn ? g.nameEn : g.nameAr}
            </option>
          ))}
        </select>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-[13px]"
        >
          <option value="all">{isEn ? 'All Subjects' : 'جميع المواد'}</option>
          {DEFAULT_SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {localizeSubject(s)}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-[13px]"
        >
          <option value="all">{t('lib.allTypes')}</option>
          <option value="ministerial_exam">{localizeLibraryType('ministerial_exam', isEn ? 'en' : 'ar')}</option>
          <option value="pdf_summary">{localizeLibraryType('pdf_summary', isEn ? 'en' : 'ar')}</option>
          <option value="worksheet">{localizeLibraryType('worksheet', isEn ? 'en' : 'ar')}</option>
          <option value="reference_book">{localizeLibraryType('reference_book', isEn ? 'en' : 'ar')}</option>
        </select>
      </div>

      {/* Resource Grid */}
      {loading ? (
        <div className="py-12 text-center text-[13px] text-light-on-surface-variant">
          {t('dash.loading')}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest py-12 text-center text-[13px] text-light-on-surface-variant">
          {t('lib.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-light-primary">
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  {localizeLibraryType(item.resourceType, isEn ? 'en' : 'ar')}
                </span>
                {(role === 'owner' || (role === 'principal' && item.scope === 'school')) && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label={t('dash.delete')}
                    className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-error hover:bg-error-container/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <h3 className="font-title text-[14.5px] text-light-on-surface leading-snug">
                {item.title}
              </h3>
              {item.description && (
                <p className="text-[12.5px] text-light-on-surface-variant line-clamp-2 leading-relaxed">
                  {item.description}
                </p>
              )}

              <div className="mt-auto pt-3 border-t border-light-outline-variant/60 flex items-center justify-between gap-2 text-[11.5px] text-light-on-surface-variant">
                <div className="min-w-0 truncate">
                  {localizeSubject(item.subject)} · {localizeGrade(item.grade)}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownload(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-secondary text-[12px] font-bold shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('lib.downloadBtn')}</span>
                </button>
              </div>
              <div className="text-[11px] text-light-outline tabular-nums flex items-center justify-between">
                <span>{item.fileSizeLabel || 'PDF'}</span>
                <span>
                  {item.downloadCount} {t('lib.downloads')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
