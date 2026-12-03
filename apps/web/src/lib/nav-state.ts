/**
 * Cookie listing the sidebar groups the user has collapsed (their labels, comma-separated), so
 * the server renders the sidebar as it was left. Kept in a plain module: server components cannot
 * read values exported from 'use client' files.
 */
export const NAV_COLLAPSED_COOKIE = 'flux_nav';

export function parseCollapsedGroups(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    return decodeURIComponent(raw).split(',').filter(Boolean);
  } catch {
    return [];
  }
}
