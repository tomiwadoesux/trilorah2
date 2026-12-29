# shadcn/ui in Trilorah

Owner, 29 Dec 2026, on a call: "Let's use everything in shadcn, all the latest
things that they have. Put the right components where they are meant to be in
the current app, so that we can keep designing and keep updating the app from
there."

## What is installed

- `components.json` at the root: the **radix-vega** style (Radix primitives,
  Lucide icons), CSS variables, no prefix. `@/` is `src/` (tsconfig and
  vite).
- Every component the registry offers, under `src/components/ui/` (63 files on
  the day), with `src/lib/utils.ts` (`cn`) and `src/hooks/`.
- The packages they need: `radix-ui`, `lucide-react`, `cn`,
  `class-variance-authority`, `tw-animate-css`, `sonner`, `cmdk`, `vaul`,
  `recharts`, `react-day-picker`, `date-fns`, `embla-carousel-react`,
  `react-resizable-panels`, `input-otp`, `next-themes`, `shiki`,
  `@base-ui/react`, `@shadcn/react`, `shadcn` (the CLI, for `npx shadcn`).

To add or refresh a component: `npx shadcn@latest add <name>` (or
`add --all --overwrite` to refresh everything). Components are plain files in
the repo, so they can be edited like any other.

## The palette and the fonts

`src/index.css` holds shadcn's variables. The light set is on the app's own
paper and ink; the dark set (`.dark`) is the Studio screen's own tones from
`design/studio-canvas/studio.css`: its greys, its yellow for the one primary
action (Go live), its green for Ready, its red for Live. `--radius` is 5px, the
owner's "a bit rounded". The font is the app's (`--font-ui`, Helvetica), not
the preset's Inter.

Two of shadcn's variables wear a prefix, `--sh-primary` and `--sh-muted` (with
their `-foreground`s): the Studio sheet has tokens called `--primary` and
`--muted` on the same element, and whichever sheet loads later would win.
The Tailwind names the components use (`bg-muted`, `text-primary`) are
unchanged; only the mapping in `@theme inline` points at the prefixed ones.
A refreshed component that writes `var(--muted)` by hand (`bubble.tsx` did)
needs the prefix put back.

## In the Studio screen

The Studio screen's own sheet is scoped `@scope (.s6) to (.s6-foreign)`. A
shadcn control carries `s6-foreign` (`FOREIGN` in
`src/design/screens/studio6/ui.tsx`), so it keeps shadcn's look while the
panel around it keeps the owner's drawing. The screen root carries `dark`;
anything that opens in a portal (a tooltip, a dialog, a select's list) is
outside that root and carries `dark` itself. `Tip` in `ui.tsx` is the tooltip
helper.

Where the components went on the Live screen, 29 Dec 2026:

| Where | Component |
| --- | --- |
| Keys dialog, Everything heard | `Dialog`, `Kbd`, `ScrollArea`, `Empty` |
| Passing notices, microphone trouble | `Sonner` (`toast`) |
| Verse search | `InputGroup`, `Select` (the Bible) |
| Empty list, loading | `Empty`, `Skeleton` |
| Key hints | `Kbd` |
| Library header | `Toggle` (Schedule), `Badge` (count), `Button` (collapse) |
| Schedule rows and heading | `Button`, `Empty` |
| View tabs | the canvas's drawing, with `Tooltip`; utilities `Button`; rules `Separator` |
| Output screen, ratio, microphone | `Select` (through `Pick` in `parts.tsx`) |
| Fit picture, Clear text, Blackout | `Toggle` |
| QR code, Undo, Previous, Next | `Button`, `ButtonGroup`, `Badge` (the Bible) |
| Ready card | `Button` (Go live, the name), `Kbd` |
| Listening card | `Button`, `Separator`, `Spinner` (while starting) |

Not converted, on purpose: the verse rows, the Ready thumbnail's frame, the
picture and its pickers' row, the dock's card frames and the view tabs' icons,
which are the owner's settled drawings (`docs/engineering/STUDIO-V6-DECISIONS.md`).
The classic screens (`src/screens`, `src/ui/primitives`) are untouched.
