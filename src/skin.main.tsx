import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './skin/chassis.css';
import { ChassisLab } from './skin/App';
import { OperatorDesk } from './skin/operator/OperatorDesk';
import { HardwareStudy } from './skin/operator/HardwareStudy';
import { Directions } from './skin/operator/directions/Directions';

/*
 * Entry point for the chassis lab window (skin.html).
 * Deliberately does NOT import index.css or ui/tokens.css: the machined
 * chrome kit lives on its own tokens so it can never bleed into the app.
 */
const params = new URLSearchParams(location.search);
const hardware = params.has('hardware');
const directions = params.has('directions');
const consolePreview = params.has('console');
const operator = params.has('operator');
if (hardware) document.title = 'Trilorah · Hardware study';
else if (directions) document.title = 'Trilorah · Console studies';
else if (consolePreview) document.title = 'Trilorah · Console rehearsal';
else if (operator) document.title = 'Trilorah · Operator rehearsal';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {hardware ? <HardwareStudy /> :
      directions ? <OperatorDesk startInConsole popup={Directions} /> :
      operator || consolePreview ? <OperatorDesk startInConsole={consolePreview} /> : <ChassisLab />}
  </StrictMode>,
);
