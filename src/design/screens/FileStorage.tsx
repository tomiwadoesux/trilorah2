import { useEffect, useMemo, useState } from 'react';
import {
  FILE_MB, TOTAL_MB, fileSize, largeFile, storageGroups, storageTotals,
  type FileWarnings, type StorageAsset, type StorageGroup, type StorageReport,
} from '../../../shared/fileStorage';
import { publishStorage, storageKey } from '../../stores/fileStorage';
import { Button, FolderIcon, ResetIcon, SearchField, WarningIcon } from '../../ui';
import { useMediaLibrary } from './mediaLibrary';
import './fileStorage.css';

const PAGE = 25;
const filesText = (count: number) => count + (count === 1 ? ' file' : ' files');

export function PackageFiles({ assets, limit, query = '' }: { assets: StorageAsset[]; limit: number; query?: string }) {
  const [count, setCount] = useState(PAGE);
  const large = assets.filter(item => item.bytes >= limit).length;
  const matches = query ? assets.filter(item => item.name.toLowerCase().includes(query)) : [];
  const list = matches.length ? matches : assets;
  if (!assets.length) return null;
  return <details className="storage-contents" open={matches.length > 0 || undefined}>
    <summary>{filesText(assets.length)} inside · {fileSize(assets.reduce((sum, item) => sum + item.bytes, 0))}
      {large > 0 && <strong> · {large} large</strong>}
      {matches.length > 0 && <> · {matches.length} matching</>}
    </summary>
    <ul>{list.slice(0, count).map((item, i) => <li key={i}>
      <span>{item.name}</span>
      <span className={item.bytes >= limit ? 'storage-flag' : ''}>{item.bytes >= limit && 'Large · '}{fileSize(item.bytes)}</span>
    </li>)}</ul>
    {count < list.length && <Button tone="ash" label="show more" onClick={() => setCount(count + PAGE)} />}
  </details>;
}

export function FileStorage() {
  const [report, setReport] = useState<StorageReport>();
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState('');
  const [revision, setRevision] = useState(0);
  const [group, setGroup] = useState<StorageGroup>();
  const [query, setQuery] = useState('');
  const [onlyLarge, setOnlyLarge] = useState(false);
  const [count, setCount] = useState(PAGE);
  const library = useMediaLibrary();
  const desktop = !!window.api?.triStorage;

  useEffect(() => {
    if (!window.api?.triStorage) return;
    let current = true;
    setBusy(true);
    setError('');
    setMissing('');
    void window.api.triStorage(true).then(next => {
      if (!current) return;
      setReport(next);
      publishStorage(next);
    }).catch(() => {
      if (current) setError('Couldn’t check the files on this computer. Try Refresh.');
    }).finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [revision]);

  const files = useMemo(() => {
    const names = new Map(library.filter(item => item.url).map(item => [storageKey(item.url), item.label]));
    return (report?.files ?? []).map(file => {
      const name = names.get(storageKey(file.path));
      return name ? { ...file, name } : file;
    });
  }, [library, report]);
  const refresh = <Button guideId="storage-refresh" label={busy ? 'checking…' : 'refresh'} tone="ash"
    icon={<ResetIcon size={14} />} disabled={busy || saving} onClick={() => setRevision(v => v + 1)} />;
  if (!desktop) return <p>Open the Trilorah desktop app to check files on this computer.</p>;
  if (!report) return <div role="status" className="flex items-center gap-3">{error || 'Checking service files and media…'}{!busy && refresh}</div>;

  const { warnings } = report;
  const { bytes, flagged, overTotal } = storageTotals(files, warnings);
  const available = files.filter(file => file.problem !== 'unavailable').length;
  const search = query.trim().toLowerCase();
  const visible = (onlyLarge ? flagged : files).filter(file => (!group || file.group === group) &&
    (!search || file.name.toLowerCase().includes(search) || file.path.toLowerCase().includes(search) ||
      file.assets?.some(item => item.name.toLowerCase().includes(search))));
  const groups = report.folders.map(folder => ({
    ...folder, bytes: files.reduce((sum, file) => sum + (file.group === folder.group ? file.bytes : 0), 0),
  }));

  async function show(path: string) {
    setMissing('');
    if (!await window.api?.triShowInFolder?.(path).catch(() => false)) {
      setMissing(path);
    }
  }
  const problem = (path: string) => missing === path &&
    <p role="alert" className="storage-flag">Couldn’t find that location. Check the drive and choose Refresh.</p>;
  async function save(next: FileWarnings) {
    if (!report) return;
    setSaving(true);
    setError('');
    try {
      if (!await window.api?.setSetting('fileWarnings', next)) throw new Error();
      const updated = { ...report, warnings: next };
      setReport(updated);
      publishStorage(updated);
    } catch { setError('Couldn’t save those warning levels. Your previous settings still apply.'); }
    finally { setSaving(false); }
  }
  const level = (label: string, key: keyof FileWarnings, values: number[]) => <label>{label}
    <select disabled={saving || busy} value={warnings[key]} onChange={event => void save({ ...warnings, [key]: Number(event.target.value) })}>
      {values.map(mb => <option key={mb} value={mb}>{fileSize(mb * 1e6)}</option>)}
    </select>
  </label>;

  return <section className="file-storage" aria-label="Service and library files">
    <div className="storage-line" data-guide="storage-summary">
      <div>
        <h2>{fileSize(bytes)} <span>{available ? 'across ' + filesText(available) : 'in available files'}</span></h2>
        {report.freeBytes !== null && <p>{fileSize(report.freeBytes)} free on the library drive</p>}
      </div>
      {refresh}
    </div>
    {bytes > 0 && <div className="storage-bar" aria-hidden>{groups.map(item =>
      <span key={item.group} data-group={item.group} style={{ width: 100 * item.bytes / bytes + '%' }} />)}</div>}
    <div className="storage-groups" role="group" aria-label="Filter by location">
      {groups.map(item => <button type="button" key={item.group} aria-pressed={group === item.group}
        onClick={() => { setGroup(group === item.group ? undefined : item.group); setCount(PAGE); }}>
        <span data-group={item.group} />{storageGroups[item.group]} <b>{fileSize(item.bytes)}</b>
      </button>)}
    </div>
    <details className="storage-folders">
      <summary data-guide="storage-folders">Storage folders</summary>
      <p>Trilorah checks the Services folder and any active or recent .tri files saved elsewhere. Imports are separate copies from packages.</p>
      {groups.map(item => <div className="storage-line" key={item.group}>
        <div><b>{item.group === 'services' ? 'Default Services folder' : storageGroups[item.group]}</b><p>{item.path}</p>{problem(item.path)}</div>
        {item.available ? <Button tone="ash" label="open folder" icon={<FolderIcon size={14} />} onClick={() => void show(item.path)} />
          : <span className="shrink-0">No folder found</span>}
      </div>)}
    </details>
    <fieldset data-guide="storage-warnings" className="storage-limits">
      <legend>Size warnings</legend>
      {level('Per file', 'fileMb', FILE_MB)}
      {level('Combined size', 'totalMb', TOTAL_MB)}
    </fieldset>
    <div role="status">
      {overTotal && <p className="storage-flag"><WarningIcon size={15} /> Combined size has reached your {fileSize(warnings.totalMb * 1e6)} warning level.</p>}
      {report.incomplete && <p className="storage-flag">Some folders couldn’t be checked. The total includes only files Trilorah could read.</p>}
      {available < files.length && <p>{filesText(files.length - available)} unavailable and excluded from the total.</p>}
      {error && <p className="storage-flag">{error}</p>}
    </div>
    <div className="storage-line storage-search">
      <SearchField guideId="storage-search" ariaLabel="Find a file or picture inside a service" placeholder="Find a file or picture inside a service"
        value={query} onChange={value => { setQuery(value); setCount(PAGE); }} />
      <label><input type="checkbox" data-guide="storage-large" checked={onlyLarge} onChange={e => { setOnlyLarge(e.target.checked); setCount(PAGE); }} />
        Large files ({flagged.length})</label>
    </div>
    <div className="storage-line">
      <p>{group ? storageGroups[group] + ' · ' : ''}{visible.length} {visible.length === 1 ? 'result' : 'results'}{available > 0 && ' · Largest first'}</p>
      {(group || query || onlyLarge) && <Button label="clear filters" tone="ash" onClick={() => { setGroup(undefined); setOnlyLarge(false); setQuery(''); setCount(PAGE); }} />}
    </div>
    <p className="storage-note">Removing a media card keeps its file. Moving or deleting a library file can break a service that uses it.</p>
    {!visible.length && <p className="py-5">{files.length ? 'No files match these filters.' : 'Your saved services and imported media will appear here.'}</p>}
    <ul className="storage-files">{visible.slice(0, count).map(file => <li key={file.path}>
      <div className="storage-line">
        <div>
          <h3>{file.name}</h3>
          <p>{storageGroups[file.group]} · <span className={largeFile(file, warnings) ? 'storage-flag' : ''}>
            {file.problem === 'unavailable' ? 'Unavailable' : <>{file.bytes >= warnings.fileMb * 1e6 && 'Large · '}{fileSize(file.bytes)}</>}
          </span></p>
        </div>
        {file.problem !== 'unavailable' && <Button label="show in folder" title={file.path} tone="ash" icon={<FolderIcon size={14} />} onClick={() => void show(file.path)} />}
      </div>
      <p className="storage-path">{file.path}</p>
      {problem(file.path)}
      {file.problem === 'contents' && <p className="storage-flag">Couldn’t read the contents of this service.</p>}
      {file.assets && <PackageFiles assets={file.assets} limit={warnings.fileMb * 1e6} query={search} />}
    </li>)}</ul>
    {count < visible.length && <Button label="show more files" onClick={() => setCount(count + PAGE)} />}
  </section>;
}
