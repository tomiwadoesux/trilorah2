# Writing a Trilorah blog post

A post is one MDX file: Markdown with a few components you can drop in. The file name is the address. `web/content/blog/connect-a-microphone.mdx` becomes `trilorah.com/blog/connect-a-microphone`.

To see every component rendered, run the site (`npm --prefix web run dev`) and open `/blog/component-reference`. That page is a draft, so it only exists in development.

## Publish a post

1. Copy the draft's words from `docs/content-launch/` into a new `.mdx` file in `web/content/blog/`. Use lowercase words joined by hyphens for the file name.
2. Fill in the front matter (below). Take the title, summary, kind, topics and series from the draft's entry in `web/content/blog/drafts.json`, then delete that entry.
3. Turn internal lines (such as "**Release check:**") into `<Internal>` notes. They show in development and are left out of the live site.
4. Put pictures in `web/public/blog/<post-name>/` and point to them as `/blog/<post-name>/picture.webp`.
5. Check the post in development, on a phone width as well as a laptop.
6. Remove `draft: true`. The post now goes to the live site: it lists on `/blog`, joins the RSS feed at `/blog/rss.xml`, and the empty-blog notice and "don't index" tag lift by themselves.

While `draft: true` is set, the post is left out of the live site entirely. In development it still lists on `/blog`, marked Draft, so the page can be judged with real posts.

A broken field fails the build with the file name and the problem, so a typo can't publish a post in the wrong place.

## Front matter

```yaml
---
title: "Connect a microphone and check it in Trilorah"
description: "Walks you through picking a microphone and checking words arrive."
date: 2026-12-01
kind: how-to
topics: [sound]
reviewed: "0.4.17"
---
```

| Field | Needed | What it does |
| --- | --- | --- |
| `title` | Yes | The heading on the post and on its card. |
| `description` | Yes | The two-line summary on the card, under the title on the post, and in search results. Keep it to about 70 characters so it fits two lines on a card. Say what the post walks the reader through. |
| `date` | Yes | Publication date, `YYYY-MM-DD`. The newest post leads `/blog`. |
| `kind` | Yes | One of `product`, `stories`, `how-to`, `behind-the-build`, `news`. Sets the pill it files under and the second half of `Blog / How-to`. |
| `topics` | Yes | Any of `scripture`, `songs`, `media`, `screens`, `sound`, `planning`, `team`, `phone`, `congregation`, `other-apps`. To add a topic, add it to `TOPICS` in `web/src/app/blog/posts.ts` first. |
| `updated` | No | Date of a real change. Shows "Updated …" beside the date. |
| `reviewed` | How-tos | The app version the steps were checked against. Shows "Checked against Trilorah 0.4.17". |
| `authors` | No | `- name: …` and `role: …` (and `avatar: /path.webp`). Leave out to speak as Trilorah. |
| `actions` | No | Buttons under the summary: `- label: …` and `href: …`. The first is the filled one. |
| `cta` | No | The closing card: `title`, `text`, `label`, `href`. Leave out for "Try it at your next rehearsal / Download Trilorah", or set `cta: false` for none. |
| `series` | No | `name:` and `part:`. Posts with the same name link to each other at the end. Add `of:` if more parts are coming than are published. |
| `cover` | No | A picture for the card and the top of `/blog`, e.g. a GlassArt export. Without one, the card gets a placeholder tinted by kind. |
| `featured` | No | `true` pins the post to the top of `/blog` instead of the newest. |
| `draft` | No | `true` leaves the post out of the live site. In development it lists, marked Draft. |
| `listed` | No | `false` keeps a post off `/blog` and the feed even in development. For reference pages. |

Reading time is counted from the words (230 a minute) and shown as `4 min read · Blog / How-to` at the top.

## Plain Markdown

These need no components and are styled for you:

- Paragraphs, **bold**, *italic*, links, `inline code`.
- `##` section headings. Each one joins the "On this page" list on wide screens and gets a link on hover. Keep section titles unique within a post.
- `###` smaller headings.
- Bullet and numbered lists.
- `> quotes` for a line quoted from somewhere else.
- `---` for a break between parts.
- Tables, which scroll sideways on phones.
- Fenced code blocks with a language (```` ```json ````), shown with a copy button.
- Footnotes: `text[^1]`, then `[^1]: the note` at the end.
- Images: `![what the picture shows](/blog/post/picture.webp "Optional caption")`. These sit at the text width.

## Components

Write a component on its own line, with a blank line before and after. Inside a component, leave blank lines around Markdown so it is read as Markdown.

### Pictures and media

Pictures can reach past the text. `width` is `text`, `wide` (80px past the text on each side, the default), `wider` (160px), or `full` (edge to edge). On phones everything fits the screen. Every picture opens full screen when clicked.

| Component | Use it for |
| --- | --- |
| `<Figure src="…" alt="…" caption="…" width="wide" />` | A screenshot, photo or diagram. Always describe the picture in `alt`. |
| `<FigureRow images={[{ src, alt, label: 'Before' }, { src, alt, label: 'After' }]} />` | Two or three pictures side by side, such as before and after. |
| `<TabbedFigure tabs={[{ label: 'Preview', src, alt }, …]} />` | Several views of the same thing, one at a time. |
| `<Gallery images={[{ src, alt, label }, …]} />` | A run of pictures on a full-width band, scrolled sideways. |
| `<Video src="…" poster="…" caption="…" />` | A short clip of something changing. Add `autoPlay` for a silent loop (it stays still for readers who ask for less motion) and `captions="….vtt"` for subtitles. |
| `<Audio src="…" title="…" />` | A sermon excerpt or a sound check. |
| `<Embed src="…" title="…" />` | A video or page from another site. Use the `youtube-nocookie.com` address for YouTube. |

### Words

| Component | Use it for |
| --- | --- |
| `<PullQuote by="Name" role="Role, Church">…</PullQuote>` | One sentence worth slowing down for. Real words from a real person, with permission. |
| `<Quotes items={[{ org, quote, by, role }, …]} />` | Several people at once, such as churches in a pilot. Same rule: real and approved. |
| `<Scripture reference="Psalm 46:10" version="NKJV">…</Scripture>` | A verse, set like a slide on the wall. |
| `<Callout type="note">…</Callout>` | Something beside the main line. `type` is `note`, `tip`, `warning` ("Careful", for anything that changes what the congregation sees) or `sunday` ("Before Sunday"). `title` replaces the label. |
| `<Steps>` with `<Step title="…" image="…" alt="…">…</Step>` | Numbered steps, each with an optional screenshot. |
| `<Checklist title="…" items={['…', '…']} />` | A rehearsal or readiness list the reader can tick on the page. |
| `<Kbd>⌘</Kbd><Kbd>K</Kbd>` | Keys to press. |
| `<Control>Go live</Control>` | The exact label of a button or menu in Trilorah. |
| `<Details summary="Question?">Answer.</Details>` | A question only some readers have. Stays closed until opened. |

### Numbers

| Component | Use it for |
| --- | --- |
| `<DataTable columns={[…]} rows={[[…], …]} highlight={2} caption="…" />` | A comparison where one column matters most. |
| `<BarChart title="…" datasets={[{ label, unit, max, bars: [{ label, value, highlight }] }]} caption="…" />` | Numbers as bars. More than one dataset adds tabs under the chart. Every real chart needs its source in the caption, and no accuracy figure goes in without a measured evaluation behind it. |

### Next steps

| Component | Use it for |
| --- | --- |
| `<GuideLink task="audio.choose-input" />` | A card to the matching lesson in `/guide`. The id comes from `docs/product-guide/product-map.json`. A missing lesson fails the build. |
| `<Download href="…" name="…" size="…" note="…" />` | A file to take away, such as a sample `.tri` service. |
| `<Command>…</Command>` | One line to paste into a terminal, with a copy button. |

### For us only

| Component | Use it for |
| --- | --- |
| `<Internal>…</Internal>` | Release checks, open questions and source notes. Shown in development, gone from the live site. |

## What every post gets without asking

- At the top: the date as a small stamp, the title, the summary, the authors, then a small row with the read time, a Copy URL button, `Blog / Kind` ("Blog" goes to `/blog`, the kind to `/blog?kind=…` with that pill already chosen) and the version stamp, plus any buttons.
- The reading rail on screens 1024px and wider: one line per `##` section (plus the opening), each as long as its section takes to read, with the current one filling as you read. Section names stay hidden until the reader hovers, drags or tabs to a line; the label then says how far away that point is ("3 min more", "You’re here") and counts down live while they scroll. Dragging scrubs the page and shows the time left; a click glides to that point. Pictures, video and tables count about ten seconds each toward a section's length.
- At the end: the series box (for series), the topics as links to `/blog?topic=…`, a Copy link button, an "Ask about this post" row (Ask ChatGPT and Ask Claude open with the question already typed; Copy as Markdown copies the whole post), the closing card, and up to three posts to keep reading (shared topics first, then the same kind).
- Share-card details for search and social sites, and the post in `/blog/rss.xml`.
