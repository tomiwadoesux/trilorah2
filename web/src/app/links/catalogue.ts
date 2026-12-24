import fs from 'node:fs';
import path from 'node:path';
import { preProcessFile } from 'typescript';
import type { BlogPost } from '../blog/posts';
import type { GuideTask } from '../guide/lessons';
import { guideFile, sourceFolders, sourceHistory } from './history';

export type SiteLink = {
  href: string;
  title: string;
  category: 'Site' | 'Account' | 'Guide' | 'Blog' | 'Preview' | 'Draft' | 'Redirect';
  updated: number;
  detail?: string;
};

const app = 'web/src/app/';
const assets = 'web/public/';

// Only exceptions need labels. Adding a page never requires adding a record here.
const titles: Record<string, string> = {
  '/': 'Home', '/home': 'Home (alternate address)', '/app': 'Sign in', '/app/signup': 'Sign up',
  '/app/services': 'Saved services', '/mic': 'Phone microphone', '/live/preview': 'Live service preview',
  '/hero3': 'Hero 3', '/hero/preview': 'Interactive app preview', '/hero/skeleton': 'Loading states',
  '/hero/variations': 'Hero variations', '/brand/companion-preview': 'Companion brand preview',
  '/lab/dots': 'Dots lab', '/lab/glass': 'Glass lab', '/lab/gift': 'Gift lab',
  '/downlaod': 'Download shortcut', '/link': 'Links shortcut', '/links': 'Site links', '/blog/rss.xml': 'Blog RSS feed',
  '/feature-demos/phone.html': 'Phone demo', '/feature-demos/screens.html': 'Screens demo',
  '/feature-demos/service.html': 'Service demo', '/hero-preview/app.html': 'App preview',
  '/hero-service/app.html': 'Service preview', '/mountain-scene/index.html': 'Mountain scene',
};

function label(href: string) {
  const words = href.split('/').pop()!.replace(/\.html$/, '').replace(/[-_]/g, ' ');
  return titles[href] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

function category(href: string): SiteLink['category'] {
  if (href === '/downlaod' || href === '/link') return 'Redirect';
  if (/^\/app(\/|$)/.test(href)) return 'Account';
  if (/^\/guide(\/|$)/.test(href)) return 'Guide';
  if (/^\/blog(\/|$)/.test(href)) return 'Blog';
  if (/^\/(brand|hero|home\/|lab\/|logo|live\/preview)/.test(href) || href.endsWith('.html')) return 'Preview';
  return 'Site';
}

function filesBelow(root: string, folder: string): string[] {
  const dir = path.join(root, folder);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('.')) return [];
    const file = path.posix.join(folder, entry.name);
    return entry.isDirectory() ? filesBelow(root, file) : entry.isFile() ? [file] : [];
  });
}

function routePath(file: string) {
  if (!file.startsWith(app) || !/\/page\.[jt]sx?$/.test(file)) return null;
  const parts = file.slice(app.length).split('/').slice(0, -1);
  if (parts.some(part => /^[_@]/.test(part)) || parts[0] === 'api') return null;
  return '/' + parts.filter(part => !/^\(.*\)$/.test(part)).join('/');
}

// A visible directory refreshes often. Parse only changed sources, but resolve
// their references each time so that creating or removing a file takes effect.
const importCache = new Map<string, { mtime: number; names: string[] }>();
function importsOf(file: string, mtime: number) {
  if (!/\.(?:[jt]sx?|css|html|wgsl|mdx)$/.test(file)) return [];
  const cached = importCache.get(file);
  if (cached?.mtime === mtime) return cached.names;
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const names = /\.[jt]sx?$/.test(file)
    ? preProcessFile(text, true, true).importedFiles.map(ref => ref.fileName).filter(name => /^(\.|@\/|\/)/.test(name))
    : Array.from(text.matchAll(/(?:@import\s+|(?:src|href)=|url\()['"]?([^'"\s)]+)/g), match => match[1]);
  for (const match of text.matchAll(/['"](\/[^'"\s?#]+\.[a-z0-9]+)['"]/gi)) names.push(match[1]);
  importCache.set(file, { mtime, names });
  return names;
}

// Follow local references without executing the pages themselves.
function sourceGraph(root: string, files: Set<string>) {
  const history = sourceHistory(root);
  const dates = new Map<string, { mtime: number; updated: number }>();
  const imports = new Map<string, string[]>();
  function datesFor(file: string) {
    if (!dates.has(file)) {
      const stat = fs.statSync(path.join(root, file), { throwIfNoEntry: false });
      dates.set(file, { mtime: stat?.mtimeMs ?? 0, updated: stat ? history.file(file, stat.mtimeMs) : 0 });
    }
    return dates.get(file)!;
  }
  const modified = (file: string) => datesFor(file).updated;
  function dependencies(file: string) {
    if (imports.has(file)) return imports.get(file)!;
    const found = new Set<string>();
    for (const name of importsOf(path.join(root, file), datesFor(file).mtime)) {
      const base = name.startsWith('@/') ? 'web/src/' + name.slice(2)
        : name.startsWith('/') ? assets + name.slice(1)
        : path.posix.join(path.posix.dirname(file), name);
      for (const ext of ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx']) {
        if (!files.has(base + ext)) continue;
        found.add(base + ext);
        break;
      }
    }
    const result = [...found];
    imports.set(file, result);
    return result;
  }
  function updated(file: string, visited = new Set<string>()): number {
    if (visited.has(file)) return 0;
    visited.add(file);
    return Math.max(modified(file), ...dependencies(file).map(dep => updated(dep, visited)));
  }
  return { updated, modified, lesson: (task: GuideTask) => history.lesson(task, modified(guideFile)) };
}

export function collectLinks(root: string, lessons: GuideTask[], posts: BlogPost[]) {
  const files = new Set(sourceFolders.flatMap(folder => filesBelow(root, folder)));
  const graph = sourceGraph(root, files);
  const links: SiteLink[] = [];
  const directEdits = new Set<string>();
  const add = (href: string, updated: number, title = label(href), kind = category(href), detail?: string) => {
    links.push({ href, title, updated, category: kind, detail });
  };
  for (const file of files) {
    if (file.startsWith(assets) && file.endsWith('.html')) {
      add('/' + file.slice(assets.length), graph.updated(file));
      continue;
    }
    if (file === app + 'blog/rss.xml/route.ts') add('/blog/rss.xml', graph.updated(file));
    const href = routePath(file);
    if (!href) continue;
    const updated = graph.updated(file);
    if (updated === graph.modified(file)) directEdits.add(href);
    if (href === '/guide/[task]') {
      for (const lesson of lessons) add('/guide/' + lesson.id, Math.max(updated, graph.lesson(lesson)), lesson.title);
    } else if (href === '/blog/[slug]') {
      for (const post of posts) {
        const stamp = graph.updated('web/content/blog/' + post.slug + '.mdx');
        add('/blog/' + post.slug, Math.max(updated, stamp), post.title, post.draft ? 'Draft' : 'Blog');
      }
    } else if (!href.includes('[')) {
      add(href, updated);
      if (href === '/brand') add('/brand?section=components', updated, 'Component library');
    }
  }
  // These routes require real identifiers. Use the destination that lets a visitor
  // preview a service or choose their own, never a made-up ID or a private URL.
  for (const [template, target] of [['/live/[slug]', '/live/preview'], ['/app/services/[id]', '/app/services']]) {
    const link = links.find(row => row.href === target);
    const source = app + template.slice(1) + '/page.tsx';
    if (link && files.has(source)) {
      link.detail = template;
      link.updated = Math.max(link.updated, graph.updated(source));
    }
  }
  // When one route re-exports another (such as / and /home), put the edited one first.
  return links.sort((a, b) => b.updated - a.updated
    || Number(directEdits.has(b.href)) - Number(directEdits.has(a.href))
    || a.href.localeCompare(b.href));
}
