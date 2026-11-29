import type { Metadata } from 'next';
import { DotsLab } from './DotsLab';

export const metadata: Metadata = {
  title: 'Dots lab — Trilorah',
  description: 'Internal playground: the app’s dot patches, with their click ripples and the heart and flower.',
  robots: { index: false },
};

export default function DotsLabPage() {
  return <DotsLab />;
}
