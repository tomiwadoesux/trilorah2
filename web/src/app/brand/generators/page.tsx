import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import StudioMark from '../StudioMark';
import FieldStudies from './FieldStudies';
import './generators.css';

export const metadata: Metadata = {
  title: 'Field Studies — Trilorah',
  description: 'Compose a still print with gradients, halftones and SVG paths.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#f8f8f4' };

export default function GeneratorsPage() {
  return (
    <main className="gs">
      <header className="gs-header">
        <Link href="/brand" className="gs-brand" aria-label="Back to Trilorah Brand">
          <StudioMark /> trilorah <span>/ brand</span>
        </Link>
        <h1>Field Studies</h1>
      </header>
      <FieldStudies />
    </main>
  );
}
