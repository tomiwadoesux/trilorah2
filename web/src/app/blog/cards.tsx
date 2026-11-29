'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { formatDate, kindLabel, topicLabel, type BlogKind, type BlogPost } from './posts';

/** A small stable number from a string, so a blank cover looks the same on every visit. */
function seedOf(text: string) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash >>> 0;
}

export const KIND_TINT: Record<BlogKind, string> = {
  product: '#e4d87a',
  stories: '#e2b98c',
  'how-to': '#9cc8b2',
  'behind-the-build': '#b7c4e6',
  news: '#e5f3f2',
};

/** The post's picture, or a seeded placeholder in the brand greens until one exists. */
export function Cover({ post, seed, sizes, priority = false, chip }: { post?: BlogPost; seed: string; sizes: string; priority?: boolean; chip?: ReactNode }) {
  if (post?.cover) {
    return (
      <span className="blog-cover">
        <Image src={post.cover} alt="" fill sizes={sizes} priority={priority} />
        {chip && <span className="blog-cover-chip">{chip}</span>}
      </span>
    );
  }
  const value = seedOf(seed);
  const style = {
    '--cover-tint': post ? KIND_TINT[post.kind] : '#e4d87a',
    '--cover-x': `${25 + (value % 50)}%`,
    '--cover-y': `${35 + ((value >> 7) % 35)}%`,
    '--cover-x2': `${12 + ((value >> 13) % 76)}%`,
  } as CSSProperties;
  return (
    <span className="blog-cover blog-cover-blank" style={style}>
      {chip && <span className="blog-cover-chip">{chip}</span>}
    </span>
  );
}

/** One post in a grid: cover with its kind, title, date and reading time, a two-line summary, up to two topics. */
export function PostCard({ post, linked, heading: Heading = 'h2' }: { post: BlogPost; linked: boolean; heading?: 'h2' | 'h3' }) {
  const shown = post.topics.slice(0, 2);
  const body = (
    <>
      <Cover post={post} seed={post.slug} sizes="(max-width: 520px) 100vw, (max-width: 760px) 50vw, (max-width: 1100px) 33vw, 300px" chip={kindLabel(post.kind)} />
      <Heading className="blog-card-title">{post.title}</Heading>
      <span className="blog-card-date">
        <time dateTime={post.date}>{formatDate(post.date)}</time>
        {post.readMinutes ? <> · {post.readMinutes} min read</> : null}
        {post.draft && <span className="blog-card-draft"> · Draft</span>}
      </span>
      <span className="blog-card-desc">{post.description}</span>
      <span className="blog-card-topics">
        {shown.map((id) => <span key={id}>{topicLabel(id)}</span>)}
        {post.topics.length > shown.length && <span>+{post.topics.length - shown.length}</span>}
      </span>
    </>
  );
  return linked ? <Link href={`/blog/${post.slug}`} className="blog-card">{body}</Link> : <article className="blog-card">{body}</article>;
}
