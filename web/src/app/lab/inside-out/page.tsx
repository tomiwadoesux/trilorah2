import type { Metadata } from 'next';
import { InsideOutLab } from './InsideOutLab';

export const metadata: Metadata = {
  title: 'Inside out — Trilorah',
  description: 'Internal playground: a picture turned inside out, its centre at the edges and its edges in the middle.',
  robots: { index: false },
};

export default function InsideOutPage() {
  return <InsideOutLab />;
}
