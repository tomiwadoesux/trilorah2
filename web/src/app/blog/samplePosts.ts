import data from '../../../content/blog/drafts.json';
import type { BlogPost } from './posts';

/**
 * Development only (`/blog?sample`): the drafts in docs/content-launch, as
 * cards, from content/blog/drafts.json. None of these are published and the
 * dates are placeholders.
 */
const drafts = (data as { drafts: (Omit<BlogPost, 'date'> & { source: string })[] }).drafts;

const start = Date.UTC(2026, 10, 20);
export const samplePosts: BlogPost[] = drafts.map((entry, index) => {
  const { source, ...draft } = entry;
  void source;
  return { ...draft, date: new Date(start - index * 4 * 86_400_000).toISOString().slice(0, 10) };
});
