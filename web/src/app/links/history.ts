import { execFileSync } from 'node:child_process';
import type { GuideTask } from '../guide/lessons';

export const guideFile = 'docs/product-guide/product-map.json';
export const sourceFolders = ['web/src', 'web/public', 'web/content/blog', 'shared', 'src/design/screens', 'src/assets'];
const paths = [...sourceFolders, guideFile];

function git(root: string, ...args: string[]) {
  try {
    return execFileSync('git', args, {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024,
    });
  } catch {
    // A source archive may have neither Git nor its history.
    return '';
  }
}

function lessonContent(task: GuideTask) {
  return JSON.stringify([task.status, task.title, task.asks, task.lesson, task.since, task.consequential]);
}

type Revision = { content: string; time: number };

// One edit to the product map must not give every guide page the same date.
function lessonHistory(root: string, revisions: { hash: string; time: number }[]) {
  const latest = new Map<string, Revision>();
  for (const { hash, time } of revisions.reverse()) {
    const raw = git(root, 'show', hash + ':' + guideFile);
    if (!raw) continue;
    try {
      const { tasks } = JSON.parse(raw) as { tasks?: GuideTask[] };
      for (const task of tasks ?? []) {
        const content = lessonContent(task);
        if (latest.get(task.id)?.content !== content) latest.set(task.id, { content, time });
      }
    } catch {
      // An unreadable historical map should not break the current directory.
      continue;
    }
  }
  return latest;
}

function readHistory(root: string, head: string) {
  const log = head ? git(root, 'log', '--format=@%ct %H', '--name-only', '--no-renames', head, '--', ...paths) : '';
  const times = new Map<string, number>();
  const revisions: { hash: string; time: number }[] = [];
  let time = 0;
  let hash = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) {
      const [seconds, commit] = line.slice(1).split(' ');
      time = Number(seconds) * 1000;
      hash = commit;
    } else if (line) {
      if (line === guideFile) revisions.push({ hash, time });
      if (!times.has(line)) times.set(line, time);
    }
  }
  return { root, head, times, savedLessons: lessonHistory(root, revisions), workingLessons: new Map<string, Revision>() };
}

// Keep the lesson comparisons through development hot reloads of the product map.
// Always check the working tree, and rebuild the history when Git moves.
const cache = globalThis as typeof globalThis & { trilorahLinkHistory?: ReturnType<typeof readHistory> };
export function sourceHistory(root: string) {
  const head = git(root, 'rev-parse', '--verify', 'HEAD').trim();
  const previous = cache.trilorahLinkHistory;
  if (!previous || previous.root !== root || previous.head !== head) cache.trilorahLinkHistory = readHistory(root, head);
  const { times, savedLessons, workingLessons } = cache.trilorahLinkHistory!;
  const dirty = new Set(head ? git(root, 'diff', '--name-only', '--no-renames', head, '--', ...paths).split('\n') : []);
  return {
    // A fresh checkout changes every mtime. Only use it for local edits and new files.
    file(path: string, modified: number) {
      return dirty.has(path) ? modified : times.get(path) ?? modified;
    },
    lesson(task: GuideTask, modified: number) {
      const saved = savedLessons.get(task.id);
      const content = lessonContent(task);
      const working = workingLessons.get(task.id);
      if (working?.content === content) return working.time;
      const time = saved?.content === content ? saved.time : modified;
      workingLessons.set(task.id, { content, time });
      return time;
    },
  };
}
