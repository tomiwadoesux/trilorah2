import type { Metadata } from 'next';
import { GlassLab } from './GlassLab';

export const metadata: Metadata = {
  title: 'Glass lab — Trilorah',
  description: 'Internal playground: a glass-block wall in one WebGL2 shader.',
  robots: { index: false },
};

export default function GlassLabPage() {
  return <GlassLab />;
}
