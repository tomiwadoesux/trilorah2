import { listedPosts } from '../content';
import { kindLabel, topicLabel } from '../posts';
import { SITE_URL } from '../site';

export const dynamic = 'force-static';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** /blog/rss.xml: published posts, newest first. */
export function GET() {
  const posts = listedPosts();
  const items = posts.map((post) => `
    <item>
      <title>${escape(post.title)}</title>
      <link>${SITE_URL}/blog/${post.slug}</link>
      <guid isPermaLink="true">${SITE_URL}/blog/${post.slug}</guid>
      <description>${escape(post.description)}</description>
      <pubDate>${new Date(`${post.date}T12:00:00Z`).toUTCString()}</pubDate>
      <category>${escape(kindLabel(post.kind))}</category>${post.topics.map((topic) => `
      <category>${escape(topicLabel(topic))}</category>`).join('')}
    </item>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Trilorah Blog</title>
    <link>${SITE_URL}/blog</link>
    <description>What we’re building for the presentation desk, and why.</description>
    <language>en</language>
    <atom:link href="${SITE_URL}/blog/rss.xml" rel="self" type="application/rss+xml" />${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
