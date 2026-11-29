/**
 * Reads blog posts from web/content/blog/*.mdx. Server only (uses the file
 * system); pages call it at build time.
 *
 * A broken front matter field throws with the file name, so a typo fails the
 * build instead of publishing a post in the wrong place.
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { isKind, isTopic, slugify, type BlogPost, type PostAuthor, type PostCta, type PostLink } from './posts';

export type PostHeading = { id: string; text: string };
export type LoadedPost = BlogPost & { body: string; headings: PostHeading[] };

const showDrafts = process.env.NODE_ENV !== 'production';
const WORDS_PER_MINUTE = 230;

function contentDir() {
  const candidates = [path.join(process.cwd(), 'content', 'blog'), path.join(process.cwd(), 'web', 'content', 'blog')];
  return candidates.find((dir) => fs.existsSync(dir)) ?? candidates[0];
}

function fail(file: string, message: string): never {
  throw new Error(`content/blog/${file}: ${message}`);
}

/** YAML turns 2026-11-24 into a Date; keep everything as YYYY-MM-DD. */
function isoDate(value: unknown, file: string, field: string, required = true): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) fail(file, `"${field}" is required (YYYY-MM-DD).`);
    return undefined;
  }
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) fail(file, `"${field}" must be YYYY-MM-DD, not "${text}".`);
  return text;
}

function text(value: unknown, file: string, field: string): string {
  if (typeof value !== 'string' || !value.trim()) fail(file, `"${field}" is required.`);
  return value.trim();
}

/** Words a reader actually reads: no code blocks, no component tags, no link targets. */
function readingMinutes(body: string) {
  const words = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\]\([^)]*\)/g, ']')
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word)).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** Inline components whose words belong in running text; every other component is dropped. */
const INLINE_COMPONENTS = new Set(['Control', 'Kbd']);

/** Plain paragraphs of prose: no components (bar inline ones), headings, lists, tables or code. */
function proseOf(markdown: string): string[] {
  return markdown
    .replace(/```[\s\S]*?```/g, '\n\n')
    .replace(/<([A-Z]\w*)\b[^>]*?\/>/g, (match, name: string) => (INLINE_COMPONENTS.has(name) ? match : '\n\n'))
    .replace(/<([A-Z]\w*)\b[^>]*>[\s\S]*?<\/\1>/g, (match, name: string) => (INLINE_COMPONENTS.has(name) ? match : '\n\n'))
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => /^[\p{L}“"‘'(]/u.test(block) && !/^\d+\.\s/.test(block))
    .map((block) => block
      .replace(/<\/?[A-Za-z][^>]*>/g, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`]+/g, '')
      .replace(/\s+/g, ' ')
      .trim())
    .filter(Boolean);
}

/**
 * The post's opening prose as plain text, for the lead card: about `limit`
 * characters, cut on a word, ending in an ellipsis while more follows. Taken
 * from before the first ## heading when the opening is long enough. Internal
 * notes, components, headings, lists, tables and code never make it in.
 */
function excerptOf(body: string, limit = 220): string | undefined {
  const everything = proseOf(body).join(' ');
  if (!everything) return undefined;
  const opening = proseOf(body.split(/^##\s/m)[0]).join(' ');
  const text = opening.length >= 120 ? opening : everything;
  const tidy = (value: string) => value.replace(/[\s.,;:!?—–-]+$/, '');
  if (text.length <= limit) return text.length < everything.length ? `${tidy(text)}…` : text;
  const cut = text.slice(0, limit + 1);
  const end = cut.lastIndexOf(' ');
  return `${tidy(cut.slice(0, end > limit * 0.6 ? end : limit))}…`;
}

/** The ## headings, in order, for the contents list. Skips code blocks. */
function sectionHeadings(body: string): PostHeading[] {
  const headings: PostHeading[] = [];
  let inFence = false;
  for (const line of body.split('\n')) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const match = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const label = match[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
    headings.push({ id: slugify(label), text: label });
  }
  return headings;
}

function readPost(file: string): LoadedPost {
  const raw = fs.readFileSync(path.join(contentDir(), file), 'utf8');
  const { data, content } = matter(raw);
  const slug = file.replace(/\.mdx$/, '');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail(file, 'file names are the address, so use lowercase words joined by hyphens.');

  if (!isKind(data.kind)) fail(file, `"kind" must be one of product, stories, how-to, behind-the-build, news (got "${data.kind}").`);
  const topics = Array.isArray(data.topics) ? data.topics : [];
  for (const topic of topics) if (!isTopic(topic)) fail(file, `"${topic}" is not a topic. Add it to TOPICS in posts.ts first.`);

  const series = data.series && typeof data.series === 'object'
    ? { name: text(data.series.name, file, 'series.name'), part: Number(data.series.part), of: Number(data.series.of) || 0 }
    : undefined;
  if (series && !(series.part >= 1)) fail(file, '"series.part" must be 1 or more.');

  const cta = data.cta === false ? false : data.cta ? {
    title: text(data.cta.title, file, 'cta.title'),
    text: typeof data.cta.text === 'string' ? data.cta.text : undefined,
    label: text(data.cta.label, file, 'cta.label'),
    href: text(data.cta.href, file, 'cta.href'),
  } satisfies PostCta : undefined;

  return {
    slug,
    title: text(data.title, file, 'title'),
    description: text(data.description, file, 'description'),
    date: isoDate(data.date, file, 'date')!,
    updated: isoDate(data.updated, file, 'updated', false),
    kind: data.kind,
    topics,
    cover: typeof data.cover === 'string' ? data.cover : undefined,
    series,
    featured: data.featured === true,
    reviewed: data.reviewed ? String(data.reviewed) : undefined,
    authors: Array.isArray(data.authors) ? (data.authors as PostAuthor[]).filter((author) => author?.name) : undefined,
    actions: Array.isArray(data.actions) ? (data.actions as PostLink[]).filter((link) => link?.label && link?.href) : undefined,
    cta,
    draft: data.draft === true,
    listed: data.listed !== false,
    readMinutes: readingMinutes(content),
    excerpt: excerptOf(content),
    body: content,
    headings: sectionHeadings(content),
  };
}

let cache: LoadedPost[] | null = null;

/** Every post this build may show, newest first. Re-read on each call in development. */
export function allPosts(): LoadedPost[] {
  if (cache && !showDrafts) return cache;
  const dir = contentDir();
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((file) => file.endsWith('.mdx')) : [];
  const posts = files.map(readPost).filter((post) => showDrafts || !post.draft);
  // A series' length is the posts in it, unless the front matter says more are coming.
  for (const post of posts) {
    if (!post.series) continue;
    const count = posts.filter((other) => other.series?.name === post.series!.name).length;
    post.series.of = Math.max(post.series.of, count, post.series.part);
  }
  posts.sort((a, b) => b.date.localeCompare(a.date));
  cache = posts;
  return posts;
}

/** A post without its body and headings: what cards and lists need. */
export function postMeta(post: LoadedPost): BlogPost {
  const { body, headings, ...meta } = post;
  void body;
  void headings;
  return meta;
}

/**
 * What /blog lists, without bodies. The live site lists published posts only.
 * In development drafts list too (cards say Draft), so the page can be designed
 * with real posts; reference pages opt out with `listed: false`.
 */
export function listedPosts(): BlogPost[] {
  return allPosts().filter((post) => post.listed !== false).map(postMeta);
}

export function getPost(slug: string) {
  return allPosts().find((post) => post.slug === slug);
}

export function seriesPosts(post: BlogPost): BlogPost[] {
  if (!post.series) return [];
  return allPosts()
    .filter((other) => other.series?.name === post.series!.name && (!other.draft || post.draft))
    .sort((a, b) => a.series!.part - b.series!.part)
    .map(postMeta);
}

/** Up to three posts to read next: shared topics first, then the same kind, then newest. */
export function relatedPosts(post: BlogPost, limit = 3): BlogPost[] {
  return listedPosts()
    .filter((other) => other.slug !== post.slug && (!post.series || other.series?.name !== post.series.name))
    .map((other) => ({ other, score: other.topics.filter((topic) => post.topics.includes(topic)).length * 2 + (other.kind === post.kind ? 1 : 0) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.other.date.localeCompare(a.other.date))
    .slice(0, limit)
    .map(({ other }) => other);
}
