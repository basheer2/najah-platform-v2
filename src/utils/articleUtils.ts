import type { ArticlePost } from '../types';

/**
 * Sorts articles for display:
 * 1. Pinned/featured articles first
 * 2. Lower explicit `displayOrder` first (unset defaults to MAX_SAFE_INTEGER)
 * 3. Newer `createdAt` first
 */
export function sortArticlesForDisplay<
  T extends Pick<ArticlePost, 'pinned' | 'displayOrder' | 'createdAt'>
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aPin = a.pinned ? 1 : 0;
    const bPin = b.pinned ? 1 : 0;
    if (aPin !== bPin) return bPin - aPin;

    const aOrder =
      typeof a.displayOrder === 'number' && Number.isFinite(a.displayOrder)
        ? a.displayOrder
        : Number.MAX_SAFE_INTEGER;
    const bOrder =
      typeof b.displayOrder === 'number' && Number.isFinite(b.displayOrder)
        ? b.displayOrder
        : Number.MAX_SAFE_INTEGER;
    if (aOrder !== bOrder) return aOrder - bOrder;

    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

/**
 * Estimates reading time in minutes (minimum 1 minute) based on word count.
 */
export function estimateReadingTimeMinutes(text: string): number {
  const words = (text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}
