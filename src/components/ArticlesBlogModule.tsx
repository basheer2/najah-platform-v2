import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Heart,
  MessageCircle,
  MessageSquareOff,
  Pin,
  PinOff,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type { ArticlePost } from '../types';
import { estimateReadingTimeMinutes, sortArticlesForDisplay } from '../utils/articleUtils';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { sanitizeSafeImageUrl } from '../utils/security';

interface ArticlesBlogModuleProps {
  mode: 'platform' | 'school';
  schoolSlug?: string;
  adminMode?: boolean;
  token?: string | null;
  currentUser?: { name: string; role: string } | null;
  layout?: 'grid' | 'magazine';
  primaryColor?: string;
  accentColor?: string;
}

function getVisitorActorId(): string {
  try {
    const key = 'najah_blog_actor_id';
    let id = window.localStorage.getItem(key);
    if (!id) {
      id = `v-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'visitor';
  }
}

export const ArticlesBlogModule: React.FC<ArticlesBlogModuleProps> = ({
  mode,
  schoolSlug,
  adminMode = false,
  token = null,
  currentUser = null,
  layout = 'grid',
  primaryColor,
  accentColor,
}) => {
  const { isEn, t } = useLocale();
  const [articles, setArticles] = useState<ArticlePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ArticlePost | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Authoring state
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState(mode === 'platform' ? 'تطوير المدارس' : 'أخبار المدرسة');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [pinnedDraft, setPinnedDraft] = useState(false);

  // Comment state
  const [commentAuthor, setCommentAuthor] = useState(currentUser?.name || '');
  const [commentRole, setCommentRole] = useState(currentUser?.role || 'visitor');
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = adminMode
        ? mode === 'platform'
          ? '/api/owner/articles'
          : '/api/principal/articles'
        : mode === 'platform'
          ? '/api/public/articles'
          : `/api/public/school-site/${encodeURIComponent(schoolSlug || '')}/articles`;
      const res = await apiFetch<{ articles: ArticlePost[] }>(
        endpoint,
        {},
        adminMode ? token : null,
        { silent: true }
      );
      setArticles(Array.isArray(res.articles) ? res.articles : []);
    } catch {
      setArticles([]);
    } finally {
      setLoading(false);
    }
  }, [mode, schoolSlug, adminMode, token]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const sortedArticles = useMemo(() => sortArticlesForDisplay(articles), [articles]);
  const featuredArticle = layout === 'magazine' && !adminMode ? sortedArticles[0] || null : null;
  const secondaryArticles = featuredArticle ? sortedArticles.slice(1) : sortedArticles;

  const endpointForArticle = (id: string) =>
    mode === 'platform'
      ? `/api/owner/articles/${encodeURIComponent(id)}`
      : `/api/principal/articles/${encodeURIComponent(id)}`;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || !token) return;
    setSubmitting(true);
    try {
      const endpoint = mode === 'platform' ? '/api/owner/articles' : '/api/principal/articles';
      const res = await apiFetch<{ article: ArticlePost }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            summary: summary.trim(),
            content: content.trim(),
            category: category.trim(),
            coverImageUrl: coverImageUrl.trim() || undefined,
            commentsEnabled,
            pinned: pinnedDraft,
            published: true,
          }),
        },
        token
      );
      setArticles((prev) => [res.article, ...prev]);
      setTitle('');
      setSummary('');
      setContent('');
      setCoverImageUrl('');
      setPinnedDraft(false);
      setShowCreate(false);
      emitSaveFeedback('success', isEn ? 'Article published!' : 'تم نشر المقال بنجاح.');
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Failed to publish');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleComments = async (post: ArticlePost) => {
    if (!token) return;
    const next = !post.commentsEnabled;
    try {
      await apiFetch(
        endpointForArticle(post.id),
        { method: 'PATCH', body: JSON.stringify({ commentsEnabled: next }) },
        token
      );
      setArticles((prev) =>
        prev.map((a) => (a.id === post.id ? { ...a, commentsEnabled: next } : a))
      );
      if (selected?.id === post.id) {
        setSelected({ ...selected, commentsEnabled: next });
      }
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleTogglePin = async (post: ArticlePost) => {
    if (!token) return;
    const next = !post.pinned;
    try {
      const res = await apiFetch<{ article: ArticlePost }>(
        endpointForArticle(post.id),
        { method: 'PATCH', body: JSON.stringify({ pinned: next }) },
        token
      );
      setArticles((prev) =>
        prev.map((a) => (a.id === post.id ? { ...a, ...res.article, pinned: next } : a))
      );
      emitSaveFeedback(
        'success',
        next
          ? isEn
            ? 'Pinned as featured article.'
            : 'تم تثبيت المقال في الصدارة.'
          : isEn
            ? 'Article unpinned.'
            : 'تم إلغاء تثبيت المقال.'
      );
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    if (!token) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedArticles.length) return;

    const reordered = [...sortedArticles];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    // Assign contiguous displayOrder matching the new order
    const updates = reordered.map((item, idx) => ({ id: item.id, displayOrder: idx + 1 }));
    setArticles((prev) =>
      prev.map((a) => {
        const hit = updates.find((u) => u.id === a.id);
        return hit ? { ...a, displayOrder: hit.displayOrder } : a;
      })
    );

    try {
      await Promise.all(
        updates.map((u) =>
          apiFetch(
            endpointForArticle(u.id),
            { method: 'PATCH', body: JSON.stringify({ displayOrder: u.displayOrder }) },
            token,
            { silent: true }
          )
        )
      );
      emitSaveFeedback('success', isEn ? 'Display order saved.' : 'تم تحديث ترتيب العرض.');
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Order update failed');
      void loadArticles();
    }
  };

  const handleDeleteArticle = async (post: ArticlePost) => {
    if (!token) return;
    try {
      await apiFetch(endpointForArticle(post.id), { method: 'DELETE' }, token);
      setArticles((prev) => prev.filter((a) => a.id !== post.id));
      if (selected?.id === post.id) setSelected(null);
      emitSaveFeedback('success', isEn ? 'Article deleted.' : 'تم حذف المقال.');
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleLike = async (post: ArticlePost) => {
    const actorId = currentUser?.name || getVisitorActorId();
    try {
      const res = await apiFetch<{ likesCount: number; liked: boolean }>(
        `/api/articles/${encodeURIComponent(post.id)}/like`,
        { method: 'POST', body: JSON.stringify({ actorId }) },
        null,
        { silent: true }
      );
      setArticles((prev) =>
        prev.map((a) => (a.id === post.id ? { ...a, likesCount: res.likesCount } : a))
      );
      if (selected?.id === post.id) {
        setSelected({ ...selected, likesCount: res.likesCount });
      }
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !commentAuthor.trim() || !commentText.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ article: ArticlePost }>(
        `/api/articles/${encodeURIComponent(selected.id)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({
            authorName: commentAuthor.trim(),
            authorRole: commentRole,
            content: commentText.trim(),
          }),
        }
      );
      setSelected(res.article);
      setArticles((prev) => prev.map((a) => (a.id === res.article.id ? res.article : a)));
      setCommentText('');
      emitSaveFeedback('success', isEn ? 'Comment posted.' : 'تم نشر تعليقك بنجاح.');
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (articleId: string, commentId: string) => {
    if (!token) return;
    try {
      const res = await apiFetch<{ article: ArticlePost }>(
        `/api/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' },
        token
      );
      setSelected(res.article);
      setArticles((prev) => prev.map((a) => (a.id === res.article.id ? res.article : a)));
    } catch (err) {
      emitSaveFeedback('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleWhatsappShare = (post: ArticlePost) => {
    const shareText = `${post.title}\n${post.summary}\n${window.location.href}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  const formatReadTime = (post: ArticlePost) => {
    const mins = estimateReadingTimeMinutes(post.content || post.summary);
    return isEn ? `${mins} min read` : `${mins} د قراءة`;
  };

  const accentBg = primaryColor || '#0F766E';
  const secondaryTone = accentColor || '#0D9488';

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          {layout === 'magazine' && !adminMode && (
            <div
              className="text-[11.5px] font-bold tracking-wide uppercase mb-1"
              style={{ color: secondaryTone }}
            >
              {isEn ? 'School News & Spotlight' : 'أخبار ومقالات وأنشطة المدرسة'}
            </div>
          )}
          <h2 className="font-headline text-headline-sm md:text-headline-md text-light-on-surface">
            {mode === 'platform' ? t('blog.platformTitle') : t('blog.schoolTitle')}
          </h2>
          <p className="font-body text-[13.5px] text-light-on-surface-variant mt-1">
            {mode === 'platform' ? t('blog.platformSubtitle') : t('blog.schoolSubtitle')}
          </p>
        </div>

        {adminMode && (
          <button
            type="button"
            onClick={() => setShowCreate((p) => !p)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary text-[13px] font-bold shrink-0 cursor-pointer"
          >
            {showCreate ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreate ? t('dash.cancel') : t('blog.newArticle')}</span>
          </button>
        )}
      </div>

      {/* Admin Authoring Form */}
      {adminMode && showCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold mb-1">
                {isEn ? 'Article Title *' : 'عنوان المقال *'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">
                {isEn ? 'Category' : 'التصنيف'}
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              {isEn ? 'Summary' : 'ملخص قصير'}
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              {isEn ? 'Cover Image URL (optional)' : 'رابط صورة الغلاف (اختياري)'}
            </label>
            <input
              type="url"
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              {isEn ? 'Article Content *' : 'محتوى المقال *'}
            </label>
            <textarea
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3 rounded-xl border border-light-outline-variant bg-light-surface text-[13px]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={commentsEnabled}
                  onChange={(e) => setCommentsEnabled(e.target.checked)}
                />
                <span>{isEn ? 'Allow visitor comments' : 'السماح بالتعليقات على المقال'}</span>
              </label>
              <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinnedDraft}
                  onChange={(e) => setPinnedDraft(e.target.checked)}
                />
                <span>{isEn ? 'Pin as featured spotlight' : 'تثبيت في صدارة الأخبار'}</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-10 rounded-xl bg-light-primary text-light-on-primary font-bold text-[13px] cursor-pointer disabled:opacity-60"
            >
              {t('blog.newArticle')}
            </button>
          </div>
        </form>
      )}

      {/* Articles Display */}
      {loading ? (
        <div className="py-10 text-center text-[13px] text-light-on-surface-variant">
          {t('dash.loading')}
        </div>
      ) : sortedArticles.length === 0 ? (
        <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest py-10 text-center text-[13px] text-light-on-surface-variant">
          {t('blog.empty')}
        </div>
      ) : featuredArticle ? (
        /* Magazine-Style Bento / Featured Grid Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Featured Spotlight Card */}
          <article
            onClick={() => setSelected(featuredArticle)}
            className={`${
              secondaryArticles.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
            } group rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col cursor-pointer transition-shadow hover:shadow-md`}
          >
            <div className="relative w-full h-64 md:h-80 overflow-hidden bg-slate-900">
              {sanitizeSafeImageUrl(featuredArticle.coverImageUrl) ? (
                <img
                  src={sanitizeSafeImageUrl(featuredArticle.coverImageUrl)!}
                  alt={featuredArticle.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center p-6"
                  style={{
                    background: `linear-gradient(135deg, ${accentBg} 0%, #0F172A 100%)`,
                  }}
                >
                  <span className="font-headline text-2xl md:text-3xl text-white/90 text-center leading-snug max-w-md">
                    {featuredArticle.category}
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute top-4 start-4 flex items-center gap-2">
                <span
                  className="px-2.5 py-1 rounded-md text-[11px] font-bold text-white"
                  style={{ backgroundColor: accentBg }}
                >
                  {featuredArticle.category}
                </span>
                {featuredArticle.pinned && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-[11px] font-bold">
                    <Pin className="w-3 h-3" aria-hidden="true" />
                    <span>{isEn ? 'Featured' : 'مثبت'}</span>
                  </span>
                )}
              </div>
              <div className="absolute bottom-4 inset-x-5 flex flex-col gap-2 text-white">
                <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-white/85 tabular-nums">
                  <span>{featuredArticle.createdAt.slice(0, 10)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{formatReadTime(featuredArticle)}</span>
                  </span>
                </div>
                <h3 className="font-headline text-xl md:text-2xl font-bold leading-snug line-clamp-2">
                  {featuredArticle.title}
                </h3>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col gap-3">
              <p className="text-[13.5px] text-light-on-surface-variant leading-relaxed line-clamp-3">
                {featuredArticle.summary}
              </p>
              <div
                className="mt-auto pt-3 border-t border-light-outline-variant/60 flex items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-4 text-[12.5px] text-light-on-surface-variant tabular-nums">
                  <button
                    type="button"
                    onClick={() => void handleLike(featuredArticle)}
                    className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
                  >
                    <Heart className="w-4 h-4" aria-hidden="true" />
                    <span>{featuredArticle.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(featuredArticle)}
                    className="inline-flex items-center gap-1 hover:text-light-primary cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>{featuredArticle.comments.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsappShare(featuredArticle)}
                    aria-label={t('blog.shareWhatsapp')}
                    className="inline-flex items-center gap-1 hover:text-emerald-700 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(featuredArticle)}
                  className="text-[12.5px] font-bold hover:underline cursor-pointer"
                  style={{ color: accentBg }}
                >
                  {t('blog.readMore')}
                </button>
              </div>
            </div>
          </article>

          {/* Secondary Recent Articles Stack */}
          {secondaryArticles.length > 0 && (
            <div className="lg:col-span-5 grid grid-cols-1 gap-4 content-start">
              {secondaryArticles.slice(0, 4).map((post) => {
                const safeImg = sanitizeSafeImageUrl(post.coverImageUrl);
                return (
                  <article
                    key={post.id}
                    onClick={() => setSelected(post)}
                    className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-3.5 flex gap-3.5 cursor-pointer hover:shadow-sm transition-shadow"
                  >
                    {safeImg ? (
                      <img
                        src={safeImg}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-24 h-24 rounded-lg object-cover shrink-0 bg-light-surface-container-low"
                      />
                    ) : (
                      <div
                        className="w-24 h-24 rounded-lg shrink-0 flex items-center justify-center text-white text-[11px] font-bold text-center p-2"
                        style={{ backgroundColor: accentBg }}
                      >
                        {post.category}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold truncate" style={{ color: accentBg }}>
                          {post.category}
                        </span>
                        <span className="text-light-outline tabular-nums shrink-0">
                          {post.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <h3 className="font-title text-[14px] text-light-on-surface leading-snug line-clamp-2">
                        {post.title}
                      </h3>
                      <div
                        className="mt-auto flex items-center justify-between text-[11.5px] text-light-on-surface-variant tabular-nums"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleLike(post)}
                            className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{post.likesCount}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelected(post)}
                            className="inline-flex items-center gap-1 hover:text-light-primary cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{post.comments.length}</span>
                          </button>
                        </div>
                        <span className="inline-flex items-center gap-1 text-light-outline">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{formatReadTime(post)}</span>
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Extra Articles Overflow Grid */}
          {secondaryArticles.length > 4 && (
            <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
              {secondaryArticles.slice(4).map((post) => {
                const safeImg = sanitizeSafeImageUrl(post.coverImageUrl);
                return (
                  <article
                    key={post.id}
                    onClick={() => setSelected(post)}
                    className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col cursor-pointer hover:shadow-sm transition-shadow"
                  >
                    {safeImg && (
                      <img
                        src={safeImg}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-36 object-cover"
                      />
                    )}
                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold" style={{ color: accentBg }}>
                          {post.category}
                        </span>
                        <span className="text-light-outline tabular-nums">
                          {post.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <h3 className="font-title text-[14.5px] text-light-on-surface leading-snug line-clamp-2">
                        {post.title}
                      </h3>
                      <p className="text-[12.5px] text-light-on-surface-variant line-clamp-2">
                        {post.summary}
                      </p>
                      <div
                        className="mt-auto pt-2 border-t border-light-outline-variant/60 flex items-center justify-between text-[12px] text-light-on-surface-variant tabular-nums"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleLike(post)}
                            className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{post.likesCount}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelected(post)}
                            className="inline-flex items-center gap-1 hover:text-light-primary cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{post.comments.length}</span>
                          </button>
                        </div>
                        <span className="text-[11px] text-light-outline">
                          {formatReadTime(post)}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Standard Grid / Admin Management View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedArticles.map((post, idx) => {
            const safeImg = sanitizeSafeImageUrl(post.coverImageUrl);
            return (
              <article
                key={post.id}
                className={`rounded-2xl border bg-light-surface-container-lowest overflow-hidden flex flex-col ${
                  post.pinned ? 'border-amber-400/90 ring-1 ring-amber-300/60' : 'border-light-outline-variant'
                }`}
              >
                {safeImg && (
                  <img
                    src={safeImg}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-40 object-cover"
                    loading="lazy"
                  />
                )}
                <div className="p-4 flex-1 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-light-primary truncate">{post.category}</span>
                      {post.pinned && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold shrink-0">
                          <Pin className="w-3 h-3" aria-hidden="true" />
                          <span>{isEn ? 'Pinned' : 'مثبت'}</span>
                        </span>
                      )}
                    </div>
                    <span className="text-light-outline tabular-nums shrink-0">
                      {post.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <h3 className="font-title text-[15px] text-light-on-surface leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-[12.5px] text-light-on-surface-variant line-clamp-3 leading-relaxed">
                    {post.summary}
                  </p>

                  <div className="mt-auto pt-3 border-t border-light-outline-variant/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-[12px] text-light-on-surface-variant tabular-nums">
                      <button
                        type="button"
                        onClick={() => void handleLike(post)}
                        className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer"
                      >
                        <Heart className="w-4 h-4" aria-hidden="true" />
                        <span>{post.likesCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(post)}
                        className="inline-flex items-center gap-1 hover:text-light-primary cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        <span>{post.comments.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsappShare(post)}
                        aria-label={t('blog.shareWhatsapp')}
                        className="inline-flex items-center gap-1 hover:text-emerald-700 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelected(post)}
                      className="text-[12px] font-bold text-light-primary hover:underline cursor-pointer"
                    >
                      {t('blog.readMore')}
                    </button>
                  </div>

                  {adminMode && (
                    <div className="pt-2.5 border-t border-dashed border-light-outline-variant flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(post)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer ${
                            post.pinned
                              ? 'border-amber-400 bg-amber-50 text-amber-900 font-bold'
                              : 'border-light-outline-variant text-light-on-surface-variant hover:text-light-primary'
                          }`}
                        >
                          {post.pinned ? (
                            <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{post.pinned ? (isEn ? 'Unpin' : 'إلغاء التثبيت') : isEn ? 'Pin' : 'تثبيت'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveOrder(idx, -1)}
                          aria-label={isEn ? 'Move up' : 'تقديم للأعلى'}
                          title={isEn ? 'Move up' : 'تقديم للأعلى'}
                          className="p-1 rounded-md border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedArticles.length - 1}
                          onClick={() => void handleMoveOrder(idx, 1)}
                          aria-label={isEn ? 'Move down' : 'تأخير للأسفل'}
                          title={isEn ? 'Move down' : 'تأخير للأسفل'}
                          className="p-1 rounded-md border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleComments(post)}
                          className="inline-flex items-center gap-1 text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                        >
                          <MessageSquareOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {post.commentsEnabled
                              ? isEn
                                ? 'Mute'
                                : 'إيقاف التعليقات'
                              : isEn
                                ? 'Unmute'
                                : 'تفعيل التعليقات'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteArticle(post)}
                          className="inline-flex items-center gap-1 text-error hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('dash.delete')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Article Reader Modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-bold text-light-primary">
                  <span>{selected.category}</span>
                  {selected.pinned && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                      <Pin className="w-3 h-3" aria-hidden="true" />
                      <span>{isEn ? 'Featured' : 'مثبت'}</span>
                    </span>
                  )}
                </div>
                <h3 className="font-headline text-headline-sm text-light-on-surface mt-1">
                  {selected.title}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-light-outline mt-1 tabular-nums">
                  <span>{selected.authorName}</span>
                  <span>·</span>
                  <span>{selected.createdAt.slice(0, 10)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>{formatReadTime(selected)}</span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t('dash.close')}
                className="w-9 h-9 rounded-lg bg-light-surface-container-low inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sanitizeSafeImageUrl(selected.coverImageUrl) && (
              <img
                src={sanitizeSafeImageUrl(selected.coverImageUrl)!}
                alt={selected.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-cover rounded-xl"
              />
            )}

            <div className="whitespace-pre-line font-body text-[14px] leading-relaxed text-light-on-surface">
              {selected.content}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => void handleLike(selected)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[12.5px] font-bold cursor-pointer tabular-nums"
              >
                <Heart className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isEn ? 'Like' : 'أعجبني ❤️'} ({selected.likesCount})
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleWhatsappShare(selected)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[12.5px] font-bold cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>{t('blog.shareWhatsapp')}</span>
              </button>
            </div>

            {/* Comments Section */}
            <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-3">
              <h4 className="font-title text-[14px] text-light-on-surface">
                {t('blog.comments')} ({selected.comments.length})
              </h4>

              {selected.comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-light-outline-variant/70 bg-light-surface p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[12px]">
                      <span className="font-bold text-light-on-surface">{c.authorName}</span>
                      <span className="px-2 py-0.5 rounded bg-light-primary/10 text-[10.5px] font-semibold text-light-primary">
                        {isEn ? c.authorRoleLabelEn : c.authorRoleLabelAr}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-light-on-surface-variant mt-1">{c.content}</p>
                  </div>
                  {adminMode && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteComment(selected.id, c.id)}
                      aria-label={t('dash.delete')}
                      className="text-error p-1 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}

              {selected.commentsEnabled ? (
                <form onSubmit={(e) => void handleAddComment(e)} className="flex flex-col gap-2.5 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={commentAuthor}
                      onChange={(e) => setCommentAuthor(e.target.value)}
                      placeholder={isEn ? 'Your name *' : 'الاسم *'}
                      className="h-9 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-[12.5px]"
                    />
                    <select
                      value={commentRole}
                      onChange={(e) => setCommentRole(e.target.value)}
                      className="h-9 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-[12.5px]"
                    >
                      <option value="visitor">{isEn ? 'Visitor' : 'زائر'}</option>
                      <option value="parent">{isEn ? 'Parent' : 'ولي أمر'}</option>
                      <option value="student">{isEn ? 'Student' : 'طالب'}</option>
                      <option value="teacher">{isEn ? 'Teacher' : 'معلم'}</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={t('blog.addComment')}
                    className="p-2.5 rounded-lg border border-light-outline-variant bg-light-surface text-[12.5px]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 h-9 rounded-lg bg-light-primary text-light-on-primary text-[12.5px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {t('blog.submitComment')}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="text-[12px] text-light-outline">{t('blog.commentsDisabled')}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
