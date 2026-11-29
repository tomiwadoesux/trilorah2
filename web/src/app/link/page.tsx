import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Links — Trilorah',
  description: 'Every route on the site, in the order it was last updated, and the pages still to be written.',
};

/*
 * Shipped routes, newest edit first.
 *
 * `updated` is the author date of the last commit that touched that route's
 * page file — read from git, not guessed:
 *   git log -1 --format=%ad --date=short -- src/app/<route>/page.tsx
 *
 * It therefore goes stale the moment a page is edited. Re-run the command
 * above for the route you changed and move its row, rather than hand-editing
 * a date to something that looks about right.
 */
type Shipped = {
  href: string;
  name: string;
  note: string;
  updated: string;
  commit: string;
  kind: 'public' | 'app' | 'internal';
};

const SHIPPED: Shipped[] = [
  {
    href: '/hero3',
    name: 'Hero 3',
    note: 'Hero study: one width, the app’s own dots, downloads pointed at a release.',
    updated: '2026-11-21',
    commit: '6157d5c',
    kind: 'internal',
  },
  {
    href: '/',
    name: 'Home',
    note: 'The live front door at trilorah.com. Replaced the old landing page.',
    updated: '2026-11-01',
    commit: '58a27fe',
    kind: 'public',
  },
  {
    href: '/logo',
    name: 'Logo',
    note: 'The mark on its own, for grabbing a clean copy.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/live/preview',
    name: 'Live preview',
    note: 'The congregation page with stand-in content, no service needed.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/live/preview',
    name: 'Live service',
    note: 'The real QR destination, /live/[slug]. Needs a service slug — preview stands in here.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'public',
  },
  {
    href: '/home',
    name: 'Home (LED box)',
    note: 'The WebGPU hero experiment, with every glow knob in look.ts.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/hero/variations',
    name: 'Hero variations',
    note: 'Side-by-side hero treatments.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/hero/skeleton',
    name: 'Hero skeleton',
    note: 'The hero’s loading state on its own.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/hero/preview',
    name: 'Hero preview',
    note: 'A single hero, full bleed.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/hero',
    name: 'Hero',
    note: 'The hero index.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/guide',
    name: 'Guide',
    note: 'Short lessons read from the product map — the same ones the in-app Messenger uses.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'public',
  },
  {
    href: '/guide',
    name: 'Guide — one task',
    note: 'A single lesson, /guide/[task]. Reached from the guide index.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'public',
  },
  {
    href: '/download',
    name: 'Download',
    note: 'Installers for Mac and Windows, pointed at the current release.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'public',
  },
  {
    href: '/downlaod',
    name: 'Download (misspelled)',
    note: 'Catches the typo and redirects to /download. Not a page to link to.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/brand',
    name: 'Brand',
    note: 'Colour, type and the mark in use.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/brand/companion-preview',
    name: 'Brand — companion preview',
    note: 'The phone page dressed in brand colours.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/brand-directions',
    name: 'Brand directions',
    note: 'The directions considered before the current look.',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'internal',
  },
  {
    href: '/app/services',
    name: 'Service detail',
    note: 'One saved service, /app/services/[id].',
    updated: '2026-10-18',
    commit: '7b08d67',
    kind: 'app',
  },
  {
    href: '/home/navigation-preview',
    name: 'Navigation preview',
    note: 'Header and nav treatments on their own.',
    updated: '2026-10-10',
    commit: '5174aee',
    kind: 'internal',
  },
  {
    href: '/app/services',
    name: 'Services',
    note: 'The list of saved services on the account.',
    updated: '2026-10-09',
    commit: 'f91b813',
    kind: 'app',
  },
  {
    href: '/app/dashboard',
    name: 'Dashboard',
    note: 'The account’s home once signed in.',
    updated: '2026-10-09',
    commit: 'f91b813',
    kind: 'app',
  },
  {
    href: '/mic',
    name: 'Phone microphone',
    note: 'Pair a phone over Wi-Fi and send its microphone to the desktop app.',
    updated: '2026-10-07',
    commit: '53154ab',
    kind: 'public',
  },
  {
    href: '/app/signup',
    name: 'Sign up',
    note: 'Account creation. Dates to the recovery baseline — older than everything above.',
    updated: '2026-07-12',
    commit: 'f9e7a06',
    kind: 'app',
  },
  {
    href: '/app',
    name: 'App',
    note: 'The signed-in root. Also from the recovery baseline.',
    updated: '2026-07-12',
    commit: 'f9e7a06',
    kind: 'app',
  },
];

/*
 * Planned pages, in the order the website brief sets out.
 * Source: docs/content-launch/WEBSITE-WRITING.md — "Work to write first"
 * and "Main website pages". The order is the brief's, not a guess, and the
 * blockers are the brief's "what still needs confirmation" column.
 */
type Planned = {
  order: number;
  name: string;
  note: string;
  blocked: string;
};

const PLANNED: Planned[] = [
  {
    order: 1,
    name: 'Shared agent context and brief pattern',
    note: 'Product context, tone links and evidence rules — the groundwork the other pages are written against.',
    blocked: 'Kept current as the product and brand move.',
  },
  {
    order: 2,
    name: 'Source licence, privacy and service terms',
    note: 'The applied licence, a legal facts record, then privacy and terms drafts.',
    blocked: 'Third-party release scope, contact activation; paid-service terms still deferred.',
  },
  {
    order: 3,
    name: 'Getting started and requirements',
    note: 'One clear beginner route, adapted from the guides that already exist.',
    blocked: 'Release, platform, hardware and provider checks.',
  },
  {
    order: 4,
    name: 'Support and data requests',
    note: 'A contact page that gives a next action, plus reusable replies.',
    blocked: 'Active inboxes, who responds, how data requests are handled.',
  },
  {
    order: 5,
    name: 'Welcome and first-use messages',
    note: 'Pointing a new person at installation, one rehearsal and help.',
    blocked: 'The actual signup flow and delivery setup.',
  },
  {
    order: 6,
    name: 'First release note and launch announcement',
    note: 'Built from shipped behaviour and the founder’s own account.',
    blocked: 'A real release date, availability and a demonstration.',
  },
  {
    order: 7,
    name: 'Product sections, FAQ, About, What’s new, Blog',
    note: 'Written as each page is built from its brief. Not every section needs its own route at launch.',
    blocked: 'Written alongside the implementation, not ahead of it.',
  },
];

const KIND_LABEL: Record<Shipped['kind'], string> = {
  public: 'Public',
  app: 'Account',
  internal: 'Internal',
};

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function LinkPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <header className="mb-14">
        <p className="mb-3 text-xs uppercase tracking-[0.18em] text-neutral-500">
          Site index
        </p>
        <h1 className="text-4xl font-medium leading-[1.1] tracking-[-0.02em] text-neutral-100 sm:text-5xl">
          Every page, newest first.
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-neutral-400">
          What is built, in the order it was last touched, and what is still to be
          written underneath. Dates come from the last commit on each page.
        </p>
      </header>

      <section aria-labelledby="built">
        <div className="mb-5 flex items-baseline justify-between border-b border-neutral-800 pb-3">
          <h2 id="built" className="text-sm font-medium text-neutral-200">
            Built
          </h2>
          <span className="text-xs tabular-nums text-neutral-600">
            {SHIPPED.length} routes
          </span>
        </div>

        <ol className="divide-y divide-neutral-900 border-b border-neutral-900">
          {SHIPPED.map((page, i) => (
            <li key={`${page.href}-${page.name}`}>
              <Link
                href={page.href}
                className="group flex flex-col gap-1 py-4 transition-colors hover:bg-neutral-900/40 sm:flex-row sm:items-baseline sm:gap-5 sm:px-3 sm:-mx-3 sm:rounded-[6px]"
              >
                <span className="w-7 shrink-0 text-xs tabular-nums text-neutral-700">
                  {String(i + 1).padStart(2, '0')}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span className="text-[15px] text-neutral-100 transition-colors group-hover:text-white">
                      {page.name}
                    </span>
                    <code className="font-mono text-xs text-neutral-500">
                      {page.href}
                    </code>
                    {page.kind !== 'public' && (
                      <span className="rounded-[4px] border border-neutral-800 px-1.5 py-px text-[10px] uppercase tracking-wider text-neutral-500">
                        {KIND_LABEL[page.kind]}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-neutral-500">
                    {page.note}
                  </span>
                </span>

                <span className="shrink-0 text-xs tabular-nums text-neutral-600 sm:text-right">
                  <time dateTime={page.updated}>{formatDate(page.updated)}</time>
                  <span className="ml-2 font-mono text-neutral-700">{page.commit}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="to-write" className="mt-16">
        <div className="mb-5 flex items-baseline justify-between border-b border-neutral-800 pb-3">
          <h2 id="to-write" className="text-sm font-medium text-neutral-200">
            Still to write
          </h2>
          <span className="text-xs text-neutral-600">In brief order</span>
        </div>

        <ol className="divide-y divide-neutral-900 border-b border-neutral-900">
          {PLANNED.map((item) => (
            <li
              key={item.order}
              className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-5"
            >
              <span className="w-7 shrink-0 text-xs tabular-nums text-neutral-700">
                {String(item.order).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-neutral-300">{item.name}</span>
                <span className="mt-1 block text-[13px] leading-relaxed text-neutral-500">
                  {item.note}
                </span>
                <span className="mt-1.5 block text-[13px] leading-relaxed text-neutral-600">
                  Waiting on: {item.blocked}
                </span>
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-6 text-[13px] leading-relaxed text-neutral-600">
          Order and blockers come from the website writing brief
          (<code className="font-mono text-neutral-500">docs/content-launch/WEBSITE-WRITING.md</code>).
          Page copy gets written as each page is built, not before.
        </p>
      </section>
    </main>
  );
}
