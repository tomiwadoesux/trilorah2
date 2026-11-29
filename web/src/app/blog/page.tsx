import type { Metadata, Viewport } from 'next';
import { BlogLanding } from './BlogLanding';
import { listedPosts } from './content';
import '../home/home.css';
import '../hero/hero.css';
import '../hero/landing.css';
import './blog.css';

export const metadata: Metadata = {
  title: 'Trilorah Blog',
  description: 'What we’re building for the presentation desk, and why.',
  // An empty shelf has nothing worth indexing. Lifts itself with the first post.
  robots: listedPosts().length ? undefined : { index: false, follow: true },
  alternates: { types: { 'application/rss+xml': '/blog/rss.xml' } },
};
export const viewport: Viewport = { themeColor: '#131313' };

export default function BlogPage() {
  return <BlogLanding posts={listedPosts()} />;
}
