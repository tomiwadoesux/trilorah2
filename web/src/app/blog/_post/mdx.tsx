/**
 * Everything a post's MDX can use. Markdown elements on the left are restyled
 * automatically; the capitalised names are components a writer drops in.
 * docs/content-launch/BLOG-AUTHORING.md shows each one; the dev-only post at
 * /blog/component-reference renders them all.
 */
import type { ComponentType } from 'react';
import { A, Callout, Control, DataTable, Details, Download, GuideLink, H2, H3, Internal, Kbd, P, PullQuote, Quotes, Scripture, Step, Steps, Table } from './blocks';
import { BarChart, Checklist, CodeBlock, Command } from './interactive';
import { Audio, Embed, Figure, FigureRow, Gallery, MarkdownImage, TabbedFigure, Video } from './media';

export const mdxComponents: Record<string, ComponentType<any>> = {
  // Markdown, restyled
  h2: H2,
  h3: H3,
  a: A,
  p: P,
  img: MarkdownImage,
  pre: CodeBlock,
  table: Table,
  // Pictures and media
  Figure,
  FigureRow,
  Gallery,
  TabbedFigure,
  Video,
  Audio,
  Embed,
  // Words
  PullQuote,
  Quotes,
  Scripture,
  Callout,
  Steps,
  Step,
  Kbd,
  Control,
  Details,
  // Data
  DataTable,
  BarChart,
  // Doing things
  Checklist,
  Command,
  GuideLink,
  Download,
  // Ours only
  Internal,
};
