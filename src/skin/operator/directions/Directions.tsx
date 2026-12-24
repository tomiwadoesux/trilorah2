import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeftIcon, ArrowUpRightIcon, CloseIcon } from '../../../ui/icons';
import type { ConsoleProps } from '../ConsolePopup';
import { Controls, useControls } from './parts';
import { HiFi } from './HiFi';
import { Orbit } from './Orbit';
import { Relay } from './Relay';
import { Paper } from './Paper';
import './picker.css';
import './directions.css';

const studies = [
  { name: 'Hi-Fi', Device: HiFi, width: 854, height: 366, example: 'Marantz 2270', href: 'https://classicreceivers.com/marantz-2270' },
  { name: 'Orbit', Device: Orbit, width: 828, height: 412, example: 'Sony WM-EQ2', href: 'https://www.sony.com/en/SonyInfo/design/bside/01_throwback_walkman/' },
  { name: 'Relay', Device: Relay, width: 810, height: 412, example: 'Blackmagic ATEM', href: 'https://www.blackmagicdesign.com/products/atemtelevisionstudio' },
  { name: 'Paper', Device: Paper, width: 660, height: 486, example: 'Olivetti Divisumma 18', href: 'https://www.moma.org/collection/works/3805' },
];

function Instrument({ study, miniature = false }: { study: typeof studies[number]; miniature?: boolean }) {
  const { Device, width, height } = study;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const fit = () => node.style.setProperty('--scale', String(Math.min(
      node.clientWidth / width, node.clientHeight / height, miniature ? .98 : 1.27
    )));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [width, height, miniature]);
  return <div className="ds-viewport" ref={box} inert={miniature}>
    <div className="ds-model" style={{ width, height }}><Device /></div>
  </div>;
}

function Source({ id }: { id: number }) {
  const item = studies[id];
  return <a className="ds-source" href={item.href} target="_blank" rel="noreferrer"
    title={'Reference · ' + item.example}>{item.example}<ArrowUpRightIcon size={14} /></a>;
}

function Picker({ active, select }: { active: number; select: (id: number) => void }) {
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = nav.current!;
    const highlight = node.querySelector<HTMLElement>('.proto-picker-highlight')!;
    function measure() {
      const button = node.querySelector<HTMLElement>('[data-active]')!;
      highlight.style.width = button.offsetWidth + 'px';
      highlight.style.transform = 'translateX(' + button.offsetLeft + 'px)';
    }
    measure();
    window.addEventListener('resize', measure);
    requestAnimationFrame(() => requestAnimationFrame(() => node.setAttribute('data-ready', '')));
    return () => window.removeEventListener('resize', measure);
  }, [active]);
  return <nav ref={nav} className="proto-picker" aria-label="Prototype variants">
    <span className="proto-picker-highlight" aria-hidden="true" />
    {studies.map(({ name }, i) => <button key={name} type="button" className="proto-picker-item"
      data-active={active === i || undefined} aria-current={active === i || undefined}
      onClick={() => select(i)}>{name}</button>)}
  </nav>;
}

function initialStudy() {
  const params = new URLSearchParams(location.search);
  const index = Number(params.get('v')) - 1;
  return params.has('all') ? -1 : studies[index] ? index : 0;
}

export function Directions(props: ConsoleProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(initialStudy);
  const controls = useControls(props);
  const all = active === -1;
  const { returnFocus } = props;

  useLayoutEffect(() => {
    const node = dialog.current!;
    const trigger = returnFocus.current;
    node.showModal();
    node.focus({ preventScroll: true });
    return () => { node.close(); trigger?.focus({ preventScroll: true }); };
  }, [returnFocus]);

  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.delete(all ? 'v' : 'all');
    url.searchParams.set(all ? 'all' : 'v', all ? '' : String(active + 1));
    history.replaceState(null, '', url);
    const flip = (e: KeyboardEvent) => {
      const target = e.target;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
      const number = Number(e.key) - 1;
      if (studies[number]) setActive(number);
      if (e.key === 'ArrowRight') setActive((active + 1) % studies.length);
      if (e.key === 'ArrowLeft') setActive(all ? studies.length - 1 : (active + studies.length - 1) % studies.length);
    };
    document.addEventListener('keydown', flip);
    return () => document.removeEventListener('keydown', flip);
  }, [active, all]);

  return <dialog ref={dialog} className="ds-dialog" aria-label="Trilorah console studies"
    data-all={all} onCancel={event => { event.preventDefault(); if (all) props.onClose(); else setActive(-1); }}>
    <Controls.Provider value={controls}>
      {all ? <>
        <header className="ds-top">
          <h1>Trilorah <span>/</span> Console studies</h1>
          <a href="?console&skin=silver">Silver original <ArrowUpRightIcon size={14} /></a>
          <button type="button" aria-label="Return to desk" onClick={props.onClose}><CloseIcon size={17} /></button>
        </header>
        <div className="ds-grid">
          {studies.map((item, i) => <section key={item.name}>
            <div className="ds-example">
              <Instrument study={item} miniature />
              <button className="ds-target" type="button" aria-label={'Try ' + item.name} onClick={() => setActive(i)} />
            </div>
            <footer>
              <button type="button" onClick={() => setActive(i)}><kbd>0{i + 1}</kbd>{item.name}</button>
              <Source id={i} />
            </footer>
          </section>)}
        </div>
      </> : <>
        <header className="ds-top">
          <button type="button" onClick={() => setActive(-1)}><ArrowLeftIcon size={16} />All four</button>
          <Source id={active} />
        </header>
        <div className="ds-full">
          <Instrument key={active} study={studies[active]} />
        </div>
        <Picker active={active} select={setActive} />
      </>}
    </Controls.Provider>
  </dialog>;
}
