import type { Metadata } from 'next';
import { GiftLab } from './GiftLab';

export const metadata: Metadata = {
  title: 'Gift lab — Trilorah',
  description: 'Internal playground: faux-3D interactions on a flat SVG — tilt, parallax depth, and an open morph.',
  robots: { index: false },
};

export default function GiftLabPage() {
  return <GiftLab />;
}
