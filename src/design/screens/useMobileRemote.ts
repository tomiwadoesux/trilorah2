import { lyricScore, recentSongWords } from '../../lib/songMatch';
import { useSongListeningStore } from '../../stores/songListeningStore';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { consoleDesk, consoleHistory } from '../../ui/console/desk';
import { useEngine, fitRules } from './engine';
import { useProjector, type LiveItem } from './projector';
import { useRun } from './run';
import { useMediaLibrary, mediaSrc } from './mediaLibrary';
import { buildVerseSlides } from '../../../shared/verseDisplay';
import { versionCredit, versionName } from '../../../shared/bibleVersions';
import { deckPage, type DeckPageSpec } from './deckPage';
import { BOOKS, CHAPTER_COUNTS, bookIdFromName } from '../../lib/books';
import { parts } from '../../../shared/referenceParts';
import { editSongCard, songCards } from '../../../shared/songCards';
import { isTextPosition, TEXT_ALIGNMENTS } from '../../../shared/textPosition';
import { scriptureFaceById } from '../../../shared/displayFont';
import { readingStep } from '../../lib/readingStep';
import { capitalizeScriptureNames } from '../../../shared/scriptureNames';

export function useMobileRemote() {
  const engine = useEngine();
  const projector = useProjector();
  const run = useRun();
  const media = useMediaLibrary();
  const current = useRef({engine,projector,run,media});
  useLayoutEffect(() => { current.current = {engine,projector,run,media}; });
  // A manual preview (including a different Bible for the same verse) can
  // exist only here. Share the two monitor readings, never the media files.
  const revision = useRef('');
  const history = useRef<ReturnType<typeof consoleHistory> | null>(null);
  const monitor = useRef<ReturnType<typeof consoleDesk> | null>(null);
  const transcript = engine.spoken.lines.slice(-8).map(line => line.text).join(' ');
  useLayoutEffect(() => {
    if (!window.api?.publishConsoleDesk) return;
    revision.current = crypto.randomUUID();
    const desk = consoleDesk(projector.live, projector.preview, projector.slide, revision.current);
    history.current ??= consoleHistory();
    desk.canUndo = history.current.observe(projector.live, projector.slide);
    monitor.current = desk;
  }, [projector.live, projector.preview, projector.slide]);
  // Opening the console halfway through a reading should show what the
  // desk already heard. A new sentence must not invalidate a reviewed cue.
  useLayoutEffect(() => {
    if (!monitor.current || !window.api?.publishConsoleDesk) return;
    const catches = engine.proposals.filter(item => !item.missing)
      .map(({ reference, text, version }) => ({ reference, text, version }));
    window.api.publishConsoleDesk({ ...monitor.current, transcript, catches });
  }, [projector.live, projector.preview, projector.slide, transcript, engine.proposals]);
  useLayoutEffect(() => () => {
    revision.current = '';
    monitor.current = null;
    window.api?.publishConsoleDesk?.(null);
  }, []);
  const order = JSON.stringify(run.segments.map(s => ({ type: s.type, title: s.label })));
  const hadRunOrder = useRef(false);
  useEffect(() => {
    // An initially empty rail must not overwrite a saved service schedule.
    if (order !== '[]' || hadRunOrder.current) window.api?.setRunOrderContext(JSON.parse(order));
    hadRunOrder.current = order !== '[]';
  }, [order]);
  const lyrics = projector.live?.source === 'song' ? projector.live.lines?.join(' ') ?? '' : '';
  useEffect(() => { window.api?.setCurrentSongLyrics(lyrics); }, [lyrics]);
  useEffect(() => {
    const api=window.api;
    if (!api) return;
    const offMedia=api.onShowMedia?.((path,kind)=>{
      const existing=current.current.media.find(m=>m.url===path || mediaSrc(m)===path);
      const qr=path.includes('trilorah-companion-qr');
      current.current.projector.reflect({source:'media',id:existing?.id || path,label:qr ? 'Congregation QR' : existing?.label || 'Desktop media',path,mediaKind:kind});
    });
    const offContent=api.onLiveContent?.(content=>{
      // A deck slide is a picture: without its path the LIVE pane drew "nothing on the projector".
      current.current.projector.reflect({source:content.kind==='song' ? 'song' : 'presentation',id:content.id || 'desktop-content',label:content.title,title:content.title,section:content.label,lines:content.lines,
        ...(content.kind==='slide' && content.path ? {path:content.path,mediaKind:'photo' as const} : {})});
    });
    const offClear=api.onShowCleanBackground(()=>current.current.projector.reflect(null));
    return()=>{offMedia?.();offContent?.();offClear?.();};
  },[]);
  useEffect(() => {
    const api = window.api;
    if (!api?.onMobileRequest) return;
    const text = (v: unknown, max=200) => typeof v === 'string' ? v.slice(0,max) : '';
    const index = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0 ? Number(v) : 0;
    // An online Bible's copyright line travels with its words (YouVersion: "always display" it).
    const publicItem = (item: LiveItem | null) => item && ({source:item.source,id:item.id,label:capitalizeScriptureNames(item.label),reference:item.reference,version:item.version,
      text:item.text && capitalizeScriptureNames(item.text),
      lines:item.lines && (item.lines.length ? capitalizeScriptureNames(item.lines.join('\n')).split('\n') : []),
      credit:item.source === 'scripture' ? versionCredit(item.version) ?? undefined : undefined});
    async function decks(): Promise<{id:string;title:string;slides:string[]}[]> {
      const imported=await api!.loadPresentations();
      try {
        const custom=JSON.parse(localStorage.getItem('trilorah_custom_presentation_decks') || '[]') as {id:string;title:string;seed:number;rendered:number;spec:DeckPageSpec}[];
        return [...imported,...custom.filter(d=>d.id && d.spec && d.rendered>0).map(d=>({id:d.id,title:d.title,slides:Array.from({length:Math.min(d.rendered,300)},(_,i)=>deckPage(d.seed,i,d.spec))}))];
      } catch { return imported; }
    }
    async function verse(reference: string, version: string, live=false): Promise<LiveItem> {
      const d = await api!.mobileVerse(reference,version,live);
      const ref = `${d.book} ${d.chapter}:${d.verse}${d.endVerse ? `–${d.endVerse}` : ''}`;
      /* Named for the Bible its words are in: main reads an online chapter
         that did not come in time in the fallback, and "· NIV" over KJV
         words would put licensed initials on public-domain text. */
      return {source:'scripture',id:`${ref}@${d.version}`,label:ref,reference:ref,version:d.version,text:d.text,verses:d.verses,
        slides:buildVerseSlides({book:d.book,chapter:d.chapter,version:d.version},d.verses,fitRules(d.verses)),origin:'operator'};
    }
    async function execute(command: string, a: Record<string,unknown>): Promise<unknown> {
      const {engine:e,projector:p,run:r,media:m} = current.current;
      /* The phone names its Bible; otherwise it reads in the one the service is using. */
      if (a.consoleRevision !== undefined && (!revision.current || a.consoleRevision !== revision.current)) {
        throw new Error('The desktop preview changed. Review it before pressing Go live again.');
      }
      if (command === 'console-restore') {
        if (!a.consoleRevision || !history.current) throw new Error('Open the operator desk first.');
        await history.current.undo(p.send, p.setSlide);
        return true;
      }
      const version = command === 'state' || command === 'live' ? '' : text(a.version,40)
        || String(await (api!.getSessionVersion?.() ?? api!.getSetting('displayVersion')) || (a.consoleRevision ? '' : 'KJV'));
      switch(command) {
        case 'sermon': {
          if (!['start','confirm','not-yet','end'].includes(String(a.action))) throw new Error('Invalid sermon action');
          return api!.respondSermonStart(a.action as import('../../../shared/sermonStart').SermonStartAction, typeof a.requestId === 'number' ? a.requestId : undefined);
        }
        case 'state': {
          const songSearchActive = useSongListeningStore.getState().active;
          const heard = recentSongWords(e.spoken);
          const [songs, cloud, sermon, timers] = await Promise.all([
            songSearchActive ? api!.songs?.list().then(s => s ?? []) ?? Promise.resolve([]) : Promise.resolve([]),
            api!.cloudStatus(), api!.getSermonStart(), api!.listTimers?.() ?? Promise.resolve([]),
          ]);
          const songMatches = songs.flatMap(song => song.sections.map((section, index) => ({ id: song.id, title: song.title, index, label: section.label, lines: section.lines, score: lyricScore(heard, section.lines.join(' '), undefined, e.serviceLanguage) })))
            .filter(match => match.score > 0).sort((a,b) => b.score-a.score).filter((match,index,all) => all.findIndex(other => other.id===match.id)===index).slice(0,4);
          return {sermon,aurora:document.documentElement.dataset.aurora || 'fern',songSearchActive,songMatches,run:r.segments.map(s=>({label:s.label,items:s.items.map(i=>({key:i.key,label:i.label,source:i.source}))})),preview:publicItem(p.preview),live:publicItem(p.live),screen:e.screen,asr:e.asr,asrMessage:e.asrMessage,
            proposals:e.proposals.map(x=>({id:x.id,reference:x.reference,version:x.version,text:x.text,missing:x.missing,recognition:x.recognition,credit:versionCredit(x.version) ?? undefined})),
            sharing:!!cloud.activeServiceId,cloudReady:cloud.configured && cloud.signedIn,
            timers};
        }
        case 'thumbnail': {
          const item=a.target==='live' ? p.live : p.preview;
          if (!item?.path || item.mediaKind==='video') return null;
          const image=await api!.mobileThumbnail(item.path);
          return image && image.length<4_000_000 ? image : null;
        }
        case 'library': {
          const [songs,presentations,versions,using] = await Promise.all([api!.songs?.list(),decks(),api!.getAvailableVersions(),api!.getSessionVersion?.()]);
          const themeKeys=['verseLayout','safeMargin','scriptureFontPreset','defaultFontSize','defaultTextColor','overlayOpacity'];
          const theme=Object.fromEntries(await Promise.all(themeKeys.map(async k=>[k,await api!.getSetting(k)])));
          return {songs:(songs || []).map(s=>({id:s.id,title:s.title,sections:s.sections})),
            decks:presentations.map(d=>({id:d.id,title:d.title,count:d.slides?.length || 0})),theme,
            media:m.filter(x=>x.url).map(x=>({id:x.id,title:x.label,kind:x.kind})),versions,
            version:using,versionNames:Object.fromEntries(versions.map(v=>[v,versionName(v)])),
            books:BOOKS,run:r.segments.map(s=>({label:s.label,items:s.items.map(i=>({key:i.key,label:i.label,source:i.source}))}))};
        }
        case 'search': return api!.searchBibleText?.(text(a.query),{version,limit:40}) || [];
        case 'suggest': {
          const query=text(a.query); const parsed=parts(query); const book=bookIdFromName(parsed.book);
          if (parsed.chapter===null) {
            const matches=BOOKS.filter(b=>b.toLowerCase().startsWith(query.trim().toLowerCase()));
            if (!matches.length && book) matches.push(book.name);
            if (matches.length) return matches.slice(0,8).map(b=>({label:b,value:`${b} `,complete:false}));
            const hits=await api!.searchBibleText?.(query,{version,limit:8}) || [];
            return hits.map(h=>({label:`${h.book} ${h.chapter}:${h.verse}`,value:`${h.book} ${h.chapter}:${h.verse}`,detail:h.text,complete:true}));
          }
          if (!book) return [];
          if (parsed.verse===null) return Array.from({length:CHAPTER_COUNTS[book.id]},(_,i)=>i+1).filter(n=>String(n).startsWith(parsed.chapter || '')).slice(0,8).map(n=>({label:`${book.name} ${n}`,value:`${book.name} ${n}:`,complete:false}));
          const chapter=Number(parsed.chapter);
          if (chapter<1 || chapter>CHAPTER_COUNTS[book.id]) return [];
          const result=await api!.getChapter(book.id,chapter,version);
          const prefix=parsed.rangeEnd ?? parsed.verse;
          return (result.data || []).filter(v=>String(v.id).startsWith(prefix || '') && (parsed.rangeEnd===null || v.id>=Number(parsed.verse))).slice(0,8).map(v=>{
            const ref=`${book.name} ${chapter}:${parsed.rangeEnd===null ? v.id : `${parsed.verse}-${v.id}`}`;
            return {label:ref,value:ref,detail:v.text,complete:true};
          });
        }
        case 'verse': {
          if (!version) throw new Error('Choose a Bible version in Trilorah first.');
          const item = await verse(text(a.reference), version);
          if (a.consoleRevision !== undefined && a.consoleRevision !== revision.current) throw new Error('The desktop selection changed. Try again.');
          p.stage(item);
          if (a.live === true) await p.send(item);
          return true;
        }
        case 'proposal': {
          const proposal=e.proposals.find(x=>x.id===a.id);
          if (!proposal || proposal.missing) throw new Error('This detected scripture is no longer available.');
          if (a.dismiss) e.dismissProposal(proposal.id);
          else p.stage(await verse(proposal.reference,proposal.version));
          return true;
        }
        case 'song': {
          const song=await api!.songs?.get(text(a.id)); const n=index(a.index); const section=song?.sections[n];
          if (!song || !section) throw new Error('Song section not found. Refresh the library.');
          const card=songCards(song).find(c=>c.sectionIndex===n && c.offset===index(a.offset));
          if (!card) throw new Error('Lyric card not found. Refresh the library.');
          const item:LiveItem={source:'song',id:card.id,label:`${song.title} · ${card.label}`,title:song.title,section:card.label,lines:card.lines,origin:'operator'};
          p.stage(item); if(a.live===true) await p.send(item); return true;
        }
        case 'song-edit': {
          const song=await api!.songs?.get(text(a.id));
          if (!song || !Array.isArray(a.lines) || !a.lines.length || a.lines.length>40 || a.lines.some(line=>typeof line!=='string' || line.length>1000)) throw new Error('Invalid lyric edit. Refresh the song and try again.');
          const sections=editSongCard(song.sections,a.index as number,a.offset as number,a.count as number,a.lines as string[]);
          const saved=await api!.songs!.update(song.id,{sections});
          if (!saved) throw new Error('The lyrics could not be saved. Try again.');
          return {id:saved.id,title:saved.title,sections:saved.sections};
        }
        case 'deck': {
          const deck=(await decks()).find(d=>d.id===a.id); const n=index(a.index);
          if (!deck || typeof deck.slides?.[n] !== 'string') throw new Error('Slide not found. Import a presentation on the desktop first.');
          p.stage({source:'presentation',id:`${deck.id}:${n}`,label:`${deck.title} · ${n+1}`,title:deck.title,path:deck.slides[n],deckPaths:deck.slides,deckIndex:n,deckId:deck.id,mediaKind:'photo',origin:'operator'}); return true;
        }
        case 'media': {
          const item=m.find(x=>x.id===a.id && x.url); if (!item) throw new Error('Media not found.');
          p.stage({source:'media',id:item.id,label:item.label,path:item.url,mediaKind:item.kind,origin:'operator'}); return true;
        }
        case 'run': {
          const item=r.segments.flatMap(s=>s.items).find(i=>i.key===a.id);
          if (!item || item.source==='note') throw new Error('This run item cannot be presented.');
          if (item.source==='scripture') p.stage(await verse(item.label,version));
          else p.stage({...item,id:item.key,source:item.source,origin:'operator'});
          return true;
        }
        case 'live': {
          const item=p.preview;
          if (!item) throw new Error('Select something for preview first.');
          if (a.consoleRevision === undefined && a.id !== item.id) throw new Error('The desktop preview changed. Review it before pressing Go live again.');
          await p.promote(); return true;
        }
        case 'step': {
          const item=p.live; if (!item) throw new Error('Nothing is live.');
          const delta=a.delta===-1 ? -1 : 1;
          if (item.reference) {
            /* Pages of a long reading first, as on the desktop (readingStep). */
            const page=readingStep(p.slide,item.slides?.length ?? 0,delta);
            if (page!==null) { p.setSlide(page); return true; }
            const match=/^(.+) (\d+):(\d+)(?:[–-](\d+))?$/.exec(item.reference);
            if (!match) throw new Error('Select a verse first.');
            const n=Number(delta>0 ? match[4] || match[3] : match[3])+delta;
            if (n<1) throw new Error('This is the first verse of the chapter.');
            const next=await verse(`${match[1]} ${match[2]}:${n}`,item.version || version); await p.send(next); p.stage(next);
          } else if (item.source==='song' || item.source==='presentation') {
            if (item.source==='song') {
              const songs=await api!.songs?.list() || [];
              const song=songs.find(s=>item.id.startsWith(`${s.id}/`) || item.id.startsWith(`${s.id}:`));
              if (!song) throw new Error('Open the song and select a lyric card first.');
              const cards=songCards(song), at=cards.findIndex(c=>c.id===item.id);
              const legacyIndex=Number(item.id.slice(song.id.length+1));
              const current=at>=0 ? at : cards.findIndex(c=>c.sectionIndex===legacyIndex);
              const card=cards[current+delta]; if(current<0 || !card) throw new Error(delta<0 ? 'First lyric card reached.' : 'Last lyric card reached.');
              const next:LiveItem={source:'song',id:card.id,label:`${song.title} · ${card.label}`,title:song.title,section:card.label,lines:card.lines,origin:'operator'}; await p.send(next); p.stage(next);
            } else {
              const split=item.id.lastIndexOf(':'); const id=item.id.slice(0,split); const n=Number(item.id.slice(split+1))+delta;
              if (split<0 || n<0) throw new Error('This is the first slide.');
              const d=(await decks()).find(d=>d.id===id); if (!d?.slides?.[n]) throw new Error('Last slide reached.');
              const next:LiveItem={source:'presentation',id:`${id}:${n}`,label:`${d.title} · ${n+1}`,title:d.title,path:d.slides[n],deckPaths:d.slides,deckIndex:n,deckId:d.id,mediaKind:'photo',origin:'operator'}; await p.send(next); p.stage(next);
            }
          } else throw new Error('Use the media playback controls for this item.');
          return true;
        }
        case 'screen': {
          if (!['live','clear','black','logo'].includes(String(a.value))) throw new Error('Invalid screen mode');
          const s=a.value as 'live'|'clear'|'black'|'logo'; await api!.setScreenState?.(s); p.setScreen(s); return true;
        }
        case 'song-search': useSongListeningStore.getState().setActive(a.enabled===true); if(a.enabled===true && e.asr!=='listening') e.listen(true); return true;
        case 'listen': e.listen(a.enabled===true); return true;
        case 'openOutput': e.openProjector(); return true;
        case 'playback': {
          if (!['play','pause','restart','volume','loop'].includes(String(a.action))) throw new Error('Invalid playback action');
          return api!.mediaControl?.({type:a.action as 'play',value:typeof a.value==='number' ? Math.min(1,Math.max(0,a.value)) : a.value===true});
        }
        case 'alert': return a.dismiss ? api!.dismissAlert?.() : api!.showAlert?.(text(a.text,500),{target:'all',durationSec:15});
        case 'timer': {
          const id=text(a.id);
          if (a.action==='create') return api!.createTimer?.({name:text(a.name,80)||'Service timer',kind:'countdown',durationSec:Math.min(86400,Math.max(1,Number(a.seconds)||300))});
          if (a.action==='start') return api!.startTimer?.(id);
          if (a.action==='pause') return api!.pauseTimer?.(id);
          if (a.action==='reset') return api!.resetTimer?.(id);
          throw new Error('Invalid timer action');
        }
        case 'sharing': {
          const status=await api!.cloudStatus();
          if (a.enabled===true && (!status.configured || !status.signedIn)) throw new Error('Sign in and configure the church in the desktop Cloud tab first.');
          if (a.enabled===true && status.activeServiceId) return true;
          const result=a.enabled===true ? await api!.cloudStartService({isPublic:true,publishTranscript:true}) : await api!.cloudEndService();
          if (!result.success) throw new Error(result.error || 'Could not change public sharing.');
          return true;
        }
        case 'qr': {
          const result=await api!.showQr?.(); if (!result?.success) throw new Error(result?.error || 'Set up the public church link first.'); return {url:result.url};
        }
        case 'theme': {
          const key=text(a.key); const ranges:Record<string,[number,number]>={safeMargin:[3,20],refScale:[0.4,2],refGap:[0,10],defaultFontSize:[0.5,2],overlayOpacity:[0,1],defaultFontWeight:[100,900],textShadow:[0,100]};
          if (key==='backgroundId') { const bg=m.find(x=>x.id===a.value && x.url); if(!bg) throw new Error('Background not found'); return api!.setSetting('defaultBackgroundUrl',bg.url); }
          if (key==='scriptureFontPreset' && scriptureFaceById(String(a.value))) return api!.setSetting(key,a.value);
          if (key==='defaultTextColor' && /^#[0-9a-f]{6}$/i.test(String(a.value))) return api!.setSetting(key,a.value);
          if (key==='verseLayout' && (isTextPosition(a.value) || a.value === 'bottom')) return api!.setSetting(key,a.value);
          if (key==='textAlign' && TEXT_ALIGNMENTS.includes(a.value as never)) return api!.setSetting(key,a.value);
          if (ranges[key] && typeof a.value==='number' && Number.isFinite(a.value)) return api!.setSetting(key,Math.max(ranges[key][0],Math.min(ranges[key][1],a.value)));
          throw new Error('Unsupported theme setting');
        }
        default: throw new Error('Unsupported remote command');
      }
    }
    return api.onMobileRequest(request => {
      if (request.deadline < Date.now()) { api.mobileReply({id:request.id,error:'Command expired. Please try again.'}); return; }
      void execute(request.command,request.args).then(result=>api.mobileReply({id:request.id,result}),error=>api.mobileReply({id:request.id,error:error instanceof Error ? error.message : 'Command failed'}));
    });
  },[]);
}
