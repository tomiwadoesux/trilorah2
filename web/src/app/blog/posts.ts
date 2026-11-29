/**
 * What a blog post is, and the two ways it is sorted. Shared by the server
 * loader (content.ts), the /blog list and the post page, so it holds no Node
 * code.
 *
 * Posts are MDX files in web/content/blog. The file name is the address
 * (/blog/<file name>), the front matter fills a BlogPost, and the body is
 * Markdown plus the components in post/mdx.tsx. See
 * docs/content-launch/BLOG-AUTHORING.md.
 *
 * - kind: what the piece is. One per post, shown on its card, and the pills
 *   across the top of /blog.
 * - topics: which part of the service it is about. Any number per post, and
 *   the Topics menu. Add a topic here when a post needs one; the menu grows by
 *   itself, so the row of pills never has to.
 */

export const KINDS = [
  { id: 'product', label: 'Product', blurb: 'What a feature does and who it helps.' },
  { id: 'stories', label: 'Stories', blurb: 'The founder’s account, and churches using Trilorah.' },
  { id: 'how-to', label: 'How-to', blurb: 'Longer walkthroughs, checklists and fixes.' },
  { id: 'behind-the-build', label: 'Behind the build', blurb: 'Why we built it the way we did.' },
  { id: 'news', label: 'News', blurb: 'Launches, releases and announcements.' },
] as const;

export const TOPICS = [
  { id: 'scripture', label: 'Scripture' },
  { id: 'songs', label: 'Songs & lyrics' },
  { id: 'media', label: 'Slides & media' },
  { id: 'screens', label: 'Screens & outputs' },
  { id: 'sound', label: 'Sound & microphones' },
  { id: 'planning', label: 'Service planning' },
  { id: 'team', label: 'Training & handoff' },
  { id: 'phone', label: 'Phone & remote' },
  { id: 'congregation', label: 'Congregation' },
  { id: 'other-apps', label: 'Other presentation apps' },
] as const;

export type BlogKind = (typeof KINDS)[number]['id'];
export type BlogTopic = (typeof TOPICS)[number]['id'];

export type PostLink = { label: string; href: string };
export type PostAuthor = { name: string; role?: string; avatar?: string };
export type PostCta = { title: string; text?: string; label: string; href: string };

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  /** Publication date, YYYY-MM-DD. Newest is listed first. */
  date: string;
  kind: BlogKind;
  topics: BlogTopic[];
  /** Optional cover in /public, e.g. a GlassArt poster export. */
  cover?: string;
  /** `of` is worked out from the other posts in the series when left out. */
  series?: { name: string; part: number; of: number };
  /** Pins the post to the wide card at the top of /blog. Otherwise the newest takes it. */
  featured?: boolean;
  /** Minutes to read, counted from the body. */
  readMinutes?: number;
  /** The opening prose, about 220 characters, ending in an ellipsis. Built from the body. */
  excerpt?: string;
  /** Last real change, YYYY-MM-DD. Shown as "Updated" when it differs from date. */
  updated?: string;
  /** App version the steps were checked against, e.g. "0.4.17". How-tos should carry it. */
  reviewed?: string;
  authors?: PostAuthor[];
  /** Buttons under the summary. The first is the filled one. */
  actions?: PostLink[];
  /** The closing card. Leave out for the default, or set to false for none. */
  cta?: PostCta | false;
  /** Drafts are left out of the live site entirely; in development they list, marked Draft. */
  draft?: boolean;
  /** false keeps a post off /blog and the feed even in development (reference pages). */
  listed?: boolean;
};

export const isKind = (value: unknown): value is BlogKind => KINDS.some((kind) => kind.id === value);
export const isTopic = (value: unknown): value is BlogTopic => TOPICS.some((topic) => topic.id === value);
export const kindLabel = (id: BlogKind) => KINDS.find((kind) => kind.id === id)?.label ?? id;
export const topicLabel = (id: BlogTopic) => TOPICS.find((topic) => topic.id === id)?.label ?? id;

/** Where a kind or topic link goes: back to /blog with that filter already chosen. */
export const kindHref = (id: BlogKind) => `/blog?kind=${id}`;
export const topicHref = (id: BlogTopic) => `/blog?topic=${id}`;

/** Section ids for headings and the contents list. Both sides must use this. */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[’'"]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function formatDate(iso: string, style: 'short' | 'long' = 'short') {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: style === 'short' ? 'short' : 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
