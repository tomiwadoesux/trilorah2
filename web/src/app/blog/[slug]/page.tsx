import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { evaluate } from '@mdx-js/mdx';
import * as runtime from 'react/jsx-runtime';
import remarkGfm from 'remark-gfm';
import { allPosts, getPost, postMeta, relatedPosts, seriesPosts } from '../content';
import { mdxComponents } from '../_post/mdx';
import { PostShell } from '../_post/PostShell';
import { samplePosts } from '../samplePosts';
import { SITE_URL } from '../site';
import '../../home/home.css';
import '../../hero/hero.css';
import '../../hero/landing.css';
import '../blog.css';
import '../_post/post.css';

// Only files in content/blog exist. Drafts are added in development only.
export const dynamicParams = false;
export function generateStaticParams() {
  return allPosts().map((post) => ({ slug: post.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  return {
    title: `${post.title} · Trilorah Blog`,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    robots: post.draft ? { index: false, follow: false } : undefined,
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      url: `${SITE_URL}/blog/${post.slug}`,
      publishedTime: post.date,
      modifiedTime: post.updated ?? post.date,
      images: post.cover ? [{ url: post.cover }] : undefined,
    },
  };
}
export const viewport: Viewport = { themeColor: '#131313' };

export default async function PostPage({ params }: Params) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  // Posts are our own files, compiled at build time. React comes from this bundle (Next's
  // React 19), not from a library outside it, so elements and renderer match.
  const { default: Content } = await evaluate(post.body, { ...runtime, remarkPlugins: [remarkGfm] });

  // A draft with nothing related yet borrows three sample cards, unlinked, so the end of the page can be judged.
  const related = relatedPosts(post);
  const previewRelated = post.draft && !related.length;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    url: `${SITE_URL}/blog/${post.slug}`,
    author: post.authors?.length ? post.authors.map((author) => ({ '@type': 'Person', name: author.name })) : { '@type': 'Organization', name: 'Trilorah' },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PostShell post={postMeta(post)} headings={post.headings} series={seriesPosts(post)} related={previewRelated ? samplePosts.slice(1, 4) : related} relatedLinked={!previewRelated} markdown={`# ${post.title}\n\n${post.description}\n\n${SITE_URL}/blog/${post.slug}\n\n${post.body.trim()}\n`}>
        <Content components={mdxComponents} />
      </PostShell>
    </>
  );
}
