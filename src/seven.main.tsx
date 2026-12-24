import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '7.css/dist/7.css';
import './skin/seven/seven.css';
import { SevenLab } from './skin/seven/SevenLab';

/*
 * Entry point for the 7.css look test (seven.html). Like the chassis lab it
 * imports none of the app's own CSS, so nothing here can reach the real UI.
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SevenLab />
  </StrictMode>,
);
