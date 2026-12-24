import path from 'node:path';
import type { Metadata } from 'next';
import { allPosts, listedPosts } from '../blog/content';
import { lessons } from '../guide/lessons';
import { collectLinks } from './catalogue';
import { Directory } from './Directory';
import './links.css';

export const metadata: Metadata = {
  title: 'Site links — Trilorah',
  description: 'Find a Trilorah page, lesson or preview by name or address.',
  robots: { index: false, follow: false },
};

// Next renders this on demand in development and snapshots it during the site
// build. The deployed page needs neither the checkout nor a Git executable.
export const dynamic = 'force-static';

export default function LinksPage() {
  const posts = process.env.NODE_ENV === 'production' ? listedPosts() : allPosts();
  const links = collectLinks(path.resolve(process.cwd(), '..'), lessons, posts);
  return <Directory links={links} />;
}
