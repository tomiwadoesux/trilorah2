import { useCallback, useEffect, useRef, useState } from 'react';
import { deepgramModelName, deepgramModels, speechSpaceWarning, speechStorage, type DeepgramModel, type LocalSpeechId, type SpeechAction, type SpeechLibrary, type SpeechPack } from '../../../shared/speechModels';
import { currentServiceLanguage, serviceLanguages, type ServiceLanguage } from '../../../shared/serviceLanguage';
import { versionLabel } from '../../../shared/bibleVersions';
import { Button, ChevronDownIcon } from '../../ui';

const descriptions: Partial<Record<LocalSpeechId, string>> = {
  'moonshine-tiny': 'English · Lightest on older computers',
  'moonshine-small': 'English · Everyday services',
  'moonshine-medium': 'English · Needs more processing power',
  nemotron: 'Multilingual · Largest streaming model',
};

function message(error: unknown) {
  return String(error).replace(/^Error: Error invoking remote method '[^']+': /, '').replace(/^Error: /, '');
}

function CheckResult({ check }: { check: NonNullable<SpeechPack['check']> }) {
  const speed = (1 / Math.max(check.ratio, 0.001)).toFixed(1);
  return <p role="status" className="mt-2 leading-relaxed text-white/75">
    {check.text ? <>Heard “{check.text}”</> : <span className="text-[#e4d87a]">No words detected. Try another model.</span>}
    {' · '}{speed}× real time
    {check.ratio > 0.7 && <span className="text-[#e4d87a]"> · Try a smaller model while projecting.</span>}
  </p>;
}

function recommendationText(state: SpeechLibrary, name: string) {
  const { memoryGiB, processors, reason } = state.computer;
  if (reason === 'backlog') return 'Moonshine Small fell behind while listening. We recommend Moonshine Tiny to reduce the load.';
  const hardware = `${Number(memoryGiB.toFixed(1))} GB of memory (RAM) and ${processors} logical processor${processors === 1 ? '' : 's'}`;
  if (reason === 'sample') {
    const check = state.packs.find(p => p.id === 'moonshine-small')?.check;
    if (!check?.text) return 'Moonshine Small missed the sample. We recommend trying ' + name + '.';
    if (check.ratio > 0.7) return 'Moonshine Small left little time for projection. We recommend ' + name + '.';
    return 'We recommend ' + name + ' because it kept up with the recording.';
  }
  if (reason === 'space') return 'There isn’t enough storage to install Moonshine Small. ' + name + ' needs less space.';
  if (reason === 'language') return 'We recommend multilingual Whisper Base. One download works across languages.';
  if (reason === 'runtime') return 'Moonshine is unavailable on this computer. We recommend ' + name + '.';
  return 'Based on your ' + hardware + ', we recommend ' + name + '.';
}

type Props = {
  languageOnly?: boolean;
  onLanguage?: (state: SpeechLibrary) => void;
  onLock?: (locked: boolean) => void;
  refreshOnSave?: object | null;
};

export function SpeechModels({ languageOnly, onLanguage, onLock, refreshOnSave }: Props = {}) {
  const [state, setState] = useState<SpeechLibrary>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [changing, setChanging] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<LocalSpeechId>();
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [languages, setLanguages] = useState<string[]>([]);
  const alternatives = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    void window.api?.getAvailableLanguages?.().then(rows => setLanguages(rows.map(row => row.code)))
      .catch(() => setError('Could not load the service languages. Reopen Settings to try again.'));
  }, []);
  const refresh = useCallback(async () => {
    if (!window.api?.getSpeechLibrary) return setError('Open Trilorah on the service computer to manage speech models.');
    try { setState(await window.api.getSpeechLibrary()); }
    catch (e) { setError(message(e)); }
  }, []);

  // Downloads can also start in Live or voice training.
  const busy = pending || !!state?.job;
  const active = state?.listening;
  const locked = busy || !!active || changing;
  useEffect(() => { onLock?.(locked); }, [locked, onLock]);
  useEffect(() => {
    void refresh();
    const unsubscribe = window.api?.onAsrStatus?.(status => {
      // The timer shows progress. Inspect transitions immediately without
      // re-reading the entire model library for each percentage point.
      if (!/^Downloading .+ — [1-9]\d?%/.test(status)) void refresh();
    });
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, busy ? 400 : active ? 800 : 4000);
    return () => { unsubscribe?.(); window.clearInterval(timer); };
  }, [busy, active, refresh, refreshOnSave]);

  // A download can start on Live for the current choice while a different
  // model is recommended. Keep progress and Cancel in view.
  useEffect(() => {
    if (alternatives.current && state?.job?.kind === 'download' && state.job.id !== state.recommended) {
      alternatives.current.open = true;
    }
  }, [state?.job?.id, state?.job?.kind, state?.recommended]);

  async function changeLanguage(code: ServiceLanguage) {
    if (!window.api || pending || changing || state?.job || state?.listening) return;
    setError('');
    setConfirm(undefined);
    setNotice('');
    setChanging(true);
    try {
      const next = await window.api.setServiceLanguage(code);
      setState(next);
      onLanguage?.(next);
      setNotice('Service language saved.');
    } catch (e) { setError(message(e)); }
    finally { setChanging(false); }
  }

  async function act(action: SpeechAction | 'key', id?: LocalSpeechId) {
    if (!window.api) return;
    setError('');
    setConfirm(undefined);
    setPending(true);
    setNotice('');
    try {
      if (action === 'key') {
        if (!await window.api.setSetting('deepgramApiKey', key.trim())) throw new Error('Could not save the key.');
        setKey('');
        setSaved(true);
      } else {
        await window.api.speechModelAction(action, id);
        if (action === 'download' && state && id === state.recommended && !state.cloud && state.offline !== id) {
          await window.api.speechModelAction('use', id);
        }
      }
    } catch (e) { setError(message(e)); }
    finally { await refresh(); setPending(false); }
  }

  // Nova-3, or Nova-2 — the setup churches listened through before offline
  // speech became the default. A plain setting: the next listen opens it.
  async function chooseCloudModel(id: DeepgramModel) {
    if (!window.api || locked || id === state?.cloudModel) return;
    setError('');
    setNotice('');
    setPending(true);
    try {
      if (!await window.api.setSetting('deepgramModel', id)) throw new Error('Stop listening to change the Deepgram model.');
    } catch (e) { setError(message(e)); }
    finally { await refresh(); setPending(false); }
  }

  if (!state) return <p role="status" className="py-4 text-sm">{error || 'Checking speech models…'}</p>;
  const { offline, cloud, cloudModel, language, packs, job, listening, cloudAvailable, recommended } = state;
  const selected = packs.find(pack => pack.id === offline);
  const online = cloud && cloudAvailable;
  const preferred = packs.find(p => p.id === recommended);
  const other = packs.filter(p => p.id !== recommended);
  const code = currentServiceLanguage(language, state.engineLanguage);
  const service = serviceLanguages.find(l => l.code === code);
  const disk = state.computer.freeBytes;
  const offlineStatus = !selected?.installed ? 'Download before the service.'
    : selected.fellBehind ? 'The selected model fell behind while listening.'
    : selected.check && (!selected.check.text || selected.check.ratio > 0.7) ? 'Check the selected model again before the service.'
    : 'Offline speech is ready.';
  const languageField = <div className="flex flex-wrap items-center justify-between gap-3" data-guide="settings-serviceLanguage">
    <div className="min-w-0 flex-1 basis-64">
      <label htmlFor="service-language" className="text-[15px] font-medium">Service language</label>
      <p className="mt-1 max-w-md leading-relaxed text-white/70">Sets speech, Bible references, voice commands and song matching.</p>
    </div>
    <div className="relative w-52 max-w-full">
      <select id="service-language" value={code ?? ''} disabled={locked || !languages.length}
        className="tri-rounded-control h-[var(--tri-field-h)] w-full cursor-pointer appearance-none bg-black/20 pl-3 pr-9 text-sm text-[var(--tri-ink)] ring-1 ring-white/15 hover:ring-white/35 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 [color-scheme:dark]"
        onChange={e => void changeLanguage(e.target.value as ServiceLanguage)}>
        {!code && <option value="" disabled>Custom · {language}</option>}
        {serviceLanguages.filter(l => languages.includes(l.code)).map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"><ChevronDownIcon size={15} /></span>
    </div>
    <div className="w-full leading-relaxed text-white/70" role="status">
      {changing ? 'Updating the service language…' : <>
        {notice && <span className="text-[#a4ead7]">{notice} </span>}
        {service && !service.bible && <span className="text-[#e4d87a]">No bundled Hindi Bible. </span>}
        Default Bible · {versionLabel(state.displayVersion)}
        {languageOnly && <p className="mt-1">{selected?.installed ? offlineStatus : 'Prepare the offline download in Audio & speech.'} Song matching uses lyrics in your library.</p>}
      </>}
    </div>
  </div>;
  function model(pack: SpeechPack) {
    const { id, name, bytes, installed, unavailable, check } = pack;
    const active = id === offline;
    const task = job?.id === id ? job : undefined;
    const featured = recommended === id;
    const spaceWarning = !installed && !task ? speechSpaceWarning(bytes, disk) : null;
    return <li key={id} data-guide={'speech-model-' + id} className="py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-medium text-[length:max(13px,var(--tri-size))]">{name}</h4>
            {active && <span className="rounded bg-[#8fd3c0]/10 px-2 py-0.5 text-[#a4ead7]">{online ? 'Offline choice' : 'Selected'}</span>}
          </div>
          <p className="mt-1 text-white/65">{speechStorage(bytes)}{installed ? ' on disk' : ' download'}{!featured && <> · {unavailable || descriptions[id] || 'Whisper.cpp'}</>}</p>
        </div>
        <div role="group" aria-label={name} aria-describedby={spaceWarning ? 'speech-space-' + id : undefined} className="flex flex-wrap items-center gap-2">
          {task?.kind === 'download' ? <>
            <span role="status" className="tabular-nums">Downloading {task.progress}%</span>
            <Button label="Cancel" onClick={() => void act('cancel', id)} />
          </> : task ? <span role="status">Checking speed…</span>
            : !installed ? <Button label={featured && !active && !cloud ? 'Download & use' : 'Download'} guideId={'speech-download-' + id} disabled={locked || !!unavailable || !!spaceWarning} tone={featured ? 'go' : 'default'} onClick={() => void act('download', id)} />
            : confirm === id && !featured ? <>
              <span>Remove {speechStorage(bytes)}?</span>
              <Button label="Keep" onClick={() => setConfirm(undefined)} />
              <Button label="Remove" tone="danger" guideId={'speech-confirm-' + id} disabled={locked} onClick={() => void act('remove', id)} />
            </> : <>
              {!active && !featured && <Button label="Remove" guideId={'speech-remove-' + id} disabled={locked} onClick={() => setConfirm(id)} />}
              {!unavailable && <Button label="Check" guideId={'speech-test-' + id} disabled={locked} onClick={() => void act('test', id)} />}
              {!unavailable && (!active || cloud) && <Button label={cloud ? 'Use offline' : 'Use'} tone={featured ? 'go' : 'default'} guideId={'speech-use-' + id} disabled={locked} onClick={() => void act('use', id)} />}
            </>}
        </div>
      </div>
      {spaceWarning && <p id={'speech-space-' + id} className="mt-2 leading-relaxed text-[#e4d87a]">{spaceWarning}</p>}
      {task?.kind === 'download' && <progress aria-label={'Downloading ' + name} max="100" value={task.progress} className="mt-2 h-1 w-full accent-[#8fd3c0]" />}
      {pack.fellBehind && !task ? <p className="mt-2 text-[#e4d87a]">Fell behind while listening. Close busy apps and run Check again.</p>
        : check && !task && <CheckResult check={check} />}
    </li>;
  }

  const status = <>
    {listening && !job && <p role="status" className="mt-3 text-[#e4d87a]">Stop listening or finish voice training to change these settings.</p>}
    {error && <p role="alert" className="sticky top-2 z-10 mt-3 rounded bg-[#301f22] p-3 break-words text-[#ffb9b6]">{error}</p>}
  </>;
  if (languageOnly) return <section className="mt-7 border-b border-white/10 pb-5 text-sm">{languageField}{status}</section>;
  return <section aria-label="Speech models" data-guide="settings-asrProvider" className="py-4 text-[length:max(13px,var(--tri-size-xs))] text-[var(--tri-ink)]">
    {languageField}
    {status}
    {cloud && <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      {online ? <p className="max-w-md">Deepgram {deepgramModelName(cloudModel)} is on. Audio and preacher vocabulary go to Deepgram.</p>
        : <p role="alert" className="text-[#e4d87a]">Deepgram is unavailable. Trilorah will use offline speech.</p>}
      <Button label="Switch to offline" disabled={locked} guideId="speech-offline" onClick={() => void act('offline')} />
    </div>}
    <div data-guide="speech-offline-models" className="my-5 rounded-2xl border border-[#8fd3c0]/20 bg-[#8fd3c0]/[0.055] px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[16px] font-semibold">Recommended for this computer</h2>
        <p className="tabular-nums text-white/80" data-guide="speech-storage">
          {disk === null ? 'Couldn’t check free storage' : <><strong className="font-medium text-[var(--tri-ink)]">{speechStorage(disk, 'free')} free</strong> where models are stored</>}
        </p>
      </div>
      {preferred && <>
        <p data-guide="speech-recommendation" className="mt-1.5 text-balance leading-relaxed text-white/80">{recommendationText(state, preferred.name)}</p>
        <ul>{model(preferred)}</ul>
      </>}
      {offline !== recommended && <p className="mb-2 text-white/85">Current offline choice · {selected?.name}{selected?.installed ? '' : ' · Download needed'}</p>}
      <p className="leading-relaxed text-white/70" data-guide="speech-speed">
        {offlineStatus} {selected?.check?.text && !selected.fellBehind && selected.check.ratio <= 0.7
          ? 'Try a verse with the service microphone on Live.'
          : 'With the projector running, choose Check to time a short English recording.'}
      </p>
    </div>
    <details ref={alternatives} data-guide="settings-whisperModelSize" className="border-t border-white/10">
      <summary className="cursor-pointer py-4 text-sm font-medium">Advanced · Other offline models</summary>
      <p className="leading-relaxed text-white/70">Choose a model to keep on this computer. Offline speech keeps audio here.</p>
      <ul className="divide-y divide-white/10">{other.map(model)}</ul>
      {preferred?.installed && offline !== preferred.id && <div className="flex flex-wrap items-center gap-2 pb-3">
        {confirm === preferred.id ? <><span>Remove {preferred.name}?</span><Button label="Keep" onClick={() => setConfirm(undefined)} /><Button label="Remove" tone="danger" guideId={'speech-confirm-' + preferred.id} disabled={locked} onClick={() => void act('remove', preferred.id)} /></>
        : <Button label={'Remove ' + preferred.name} guideId={'speech-remove-' + preferred.id} disabled={locked} onClick={() => setConfirm(preferred.id)} />}
      </div>}
    </details>
    <details data-guide="speech-online-options" className="border-t border-white/10">
      <summary className="cursor-pointer py-4 font-medium text-[length:max(13px,var(--tri-size))]">Cloud speech · Deepgram</summary>
      <p className="max-w-xl leading-relaxed text-white/75">Optional. When you choose Deepgram, Trilorah sends audio and preacher vocabulary over the internet for transcription. Usage charges may apply.</p>
      {!online && cloudAvailable && <Button className="mt-3" label="Use Deepgram" guideId="speech-cloud" disabled={locked} onClick={() => void act('cloud')} />}
      <ul data-guide="speech-cloud-model" aria-label="Deepgram model" className="mt-4 divide-y divide-white/10 border-y border-white/10">
        {deepgramModels.map(({ id, name, note }) => {
          const current = id === cloudModel;
          return <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-medium text-[length:max(13px,var(--tri-size))]">Deepgram {name}</h4>
                {current && <span className="rounded bg-[#8fd3c0]/10 px-2 py-0.5 text-[#a4ead7]">{online ? 'In use' : 'Selected'}</span>}
              </div>
              <p className="mt-1 text-white/65">{note}</p>
            </div>
            {!current && <Button label="Use" guideId={'speech-cloud-model-' + id} disabled={locked} onClick={() => void chooseCloudModel(id)} />}
          </li>;
        })}
      </ul>
      <form className="mt-4 flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); if (!locked && key.trim()) void act('key'); }}>
        <label htmlFor="speech-cloud-key">{state.hasCloudKey ? 'Replace API key' : 'Deepgram API key'}</label>
        <input id="speech-cloud-key" type="password" autoComplete="off" spellCheck={false} value={key} disabled={locked} onChange={e => { setKey(e.target.value); setSaved(false); }}
          className="min-w-0 max-w-xs flex-1 rounded bg-black/20 px-3 py-2 ring-1 ring-white/20 focus:ring-white/60" />
        <Button type="submit" label="Save key" disabled={locked || !key.trim()} />
        {saved && <span role="status" className="text-[#a4ead7]">Key saved</span>}
      </form>
    </details>
  </section>;
}
