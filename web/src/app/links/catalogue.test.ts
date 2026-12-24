import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, test } from 'vitest';
import type { BlogPost } from '../blog/posts';
import type { GuideTask } from '../guide/lessons';
import { collectLinks } from './catalogue';
import { guideFile } from './history';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true });
});

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-links-'));
  dirs.push(root);
  function write(file: string, content = '', time = 1700000000000) {
    const absolute = path.join(root, file);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, content);
    fs.utimesSync(absolute, new Date(time), new Date(time));
  }
  function commit(date: string) {
    const git = (...args: string[]) => execFileSync('git', args, {
      cwd: root, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
    if (!fs.existsSync(path.join(root, '.git'))) git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Save');
  }
  const links = (lessons: GuideTask[] = [], posts: BlogPost[] = []) => collectLinks(root, lessons, posts);
  return { root, write, commit, links };
}

test('discovers new pages and removes deleted ones without requiring Git or a list of routes', () => {
  const { root, write, links } = fixture();
  write('web/src/app/(site)/first/page.tsx');
  write('web/src/app/api/private/route.ts');
  write('web/src/app/_parts/page.tsx');
  write('web/src/app/@dialog/page.tsx');
  write('web/src/app/blog/rss.xml/route.ts', '', 1700000000100);
  write('web/public/demo/index.html', '<img src="picture.png">', 1700000000200);
  const hrefs = () => links().map(link => link.href);
  expect(hrefs()).toEqual(['/demo/index.html', '/blog/rss.xml', '/first']);
  write('web/src/app/new/page.tsx', 'new', 1700000000500);
  expect(hrefs()[0]).toBe('/new');
  write('web/public/demo/picture.png', 'changed', 1700000000800);
  expect(hrefs()[0]).toBe('/demo/index.html');
  fs.unlinkSync(path.join(root, 'web/src/app/new/page.tsx'));
  expect(hrefs()).not.toContain('/new');
});

test('orders committed pages by Git history and picks up saves to imported components and styles', () => {
  const { write, commit, links } = fixture();
  write('web/src/app/page.tsx', "export { default } from './home/page'");
  write('web/src/app/home/page.tsx', "import '@/components/hero'");
  write('web/src/components/hero/index.tsx', "import './hero.css'");
  write('web/src/components/hero/hero.css', '.hero {}');
  commit('2024-01-01T12:00:00Z');
  write('web/src/app/other/page.tsx');
  commit('2024-01-01T12:01:00Z');
  write('web/src/app/home/page.tsx', "import '@/components/hero'", 1800000000000);
  expect(links()[0]).toMatchObject({ href: '/other', updated: Date.parse('2024-01-01T12:01:00Z') });
  write('web/src/components/hero/hero.css', '.hero { color: red }', 1800000000200);
  expect(links().map(link => link.href)).toEqual(['/', '/home', '/other']);
  write('web/src/app/home/page.tsx', "import '@/components/hero'; export default 1", 1800000000500);
  expect(links()[0].href).toBe('/home');
  commit('2024-01-01T12:02:00Z');
  expect(links()[0].updated).toBe(Date.parse('2024-01-01T12:02:00Z'));
});

test('a change to one lesson leaves other lessons at their original times', () => {
  const { write, commit, links } = fixture();
  write('web/src/app/guide/[task]/page.tsx');
  const tasks = ['one', 'two'].map(id => ({ id, title: id, area: 'audio', entry: 'test', status: 'wired' }));
  write(guideFile, JSON.stringify({ tasks }));
  commit('2024-01-01T12:00:00Z');
  tasks[1].title = 'Updated second';
  write(guideFile, JSON.stringify({ tasks }));
  commit('2024-01-02T12:00:00Z');
  expect(links(tasks)[0].href).toBe('/guide/two');
  tasks[0].title = 'Updated first';
  write(guideFile, JSON.stringify({ tasks }), 1800000000000);
  expect(links(tasks)[0]).toMatchObject({ href: '/guide/one', updated: 1800000000000 });
  tasks[1].title = 'Another update';
  write(guideFile, JSON.stringify({ tasks }), 1800000000500);
  expect(links(tasks).map(link => link.updated)).toEqual([1800000000500, 1800000000000]);
});

test('uses the post file for the edit time and safe destinations for service pages', () => {
  const { write, links } = fixture();
  for (const route of ['blog/[slug]', 'live/[slug]', 'live/preview', 'app/services', 'app/services/[id]']) {
    write('web/src/app/' + route + '/page.tsx');
  }
  const post: BlogPost = {
    slug: 'notes', title: 'Notes', description: '', topics: [], kind: 'news', date: '2020-01-01', draft: true,
  };
  write('web/content/blog/notes.mdx', 'Body', 1800000000000);
  const rows = links([], [post]);
  expect(rows.map(row => row.href)).toEqual(['/blog/notes', '/app/services', '/live/preview']);
  expect(rows[0]).toMatchObject({ title: 'Notes', category: 'Draft', updated: 1800000000000 });
  expect(rows[1].detail).toBe('/app/services/[id]');
  expect(rows[2].detail).toBe('/live/[slug]');
});
