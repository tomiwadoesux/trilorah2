process.chdir(__dirname)
const {repo,read,data,fs}=require('./tools.cjs')
const icons=require('./icons.json'),plates=require('./plates.json')
const from=v=>require('./fixtures/'+v+'.json')
const {dock:[mic,matches,order,ready,transport]}=from('Live')
const fontCSS=read(repo+'/src/ui/fonts.css').replace(/url\('\.\/fonts\/([^']+)'\)/g,(_,f)=>'url("'+data(repo+'/src/ui/fonts/'+f,'font/woff2')+'")')
const license=[repo+'/public/fonts/GEIST-LICENSE.txt',repo+'/icons-LICENSE.txt'].map(read).join('\n')
const art=read('./art/panes.css').split('.pagenav,.composition')[0].replace(/\.page-tools span,\.page-tools button\{[^\n]+\n/,'')
const svg=parts=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+parts+'</svg>'
Object.assign(icons,{
 air:svg('<path d="M8.3 8.2a5.4 5.4 0 0 0 0 7.6M5.4 5.3a9.5 9.5 0 0 0 0 13.4M15.7 8.2a5.4 5.4 0 0 1 0 7.6m2.9-10.3a9.5 9.5 0 0 1 0 13.4"/><circle fill="currentColor" cx="12" cy="12" r="1.8" stroke="none"/>'),
 keyboard:svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"/>'),
 light:svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'),
 dark:svg('<path d="M19.7 14.8A8.6 8.6 0 0 1 9.2 4.3a8.3 8.3 0 1 0 10.5 10.5Z" />'),
 shuffle:svg('<path d="m17 3 4 4-4 4m4-4h-3.2C12 7 12 17 6 17H3m14 4 4-4-4-4m4 4h-3.2c-1.8 0-3.1-1.1-4.4-2.7M3 7h3c1.8 0 3 1.1 4.3 2.7"/>'),
 enter:svg('<path d="M20 5v10H4m5-5-5 5 5 5"/>'),
 expandFrame:svg('<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>'),
 panel:svg('<rect x="2.5" y="4" width="19" height="16" rx="1.3"/><path d="M9 4v16m7-11-3 3 3 3"/>'),
 wave:svg('<path d="M2 11v2m4-5v8m4-12v16m4-13v10m4-8v6m4-4v2"/>')
})
const nav=['Live','Songs','Slides','Media','Themes','Dashboard'].map((name,i)=>'<button class="dest" '+(i<5?'data-open="'+name+'"':'data-stub')+'>'+icons[['air','songs','presentation','media','tuning','dashboard'][i]]+name+'</button>').join('<i class="sep"></i>')
const panels=['Live','Songs','Slides','Media','Schedule'].map(name=>{
 let pane=from(name).library.replace('Search song titles, artists or lyrics','Search songs or lyrics')
 pane=pane.replace(/(<div class="searchrow"><div><svg.*?<\/svg>)([^<]+)<kbd>/,(_,pre,word)=>pre+'<input type="text" aria-label="'+word+'" placeholder="'+word+'"><kbd>')
 pane=pane.replace('<input aria-label="Find a verse"','<input type="text" aria-label="Find a verse"')
 pane=pane.replace(/(\sclass="ad-number">)(\d)(<\/span>)/g,'$1'+'0'+'$2$3')
 if(name==='Schedule')pane=read('rail.html').replace(/\[\[([\w-]+)\]\]/g,(_,id)=>icons[id])+pane
 return '<section class="view" data-view="'+name+'"'+(name==='Live'?'':' hidden')+'>'+pane+'</section>'
}).join('')
const bulk=plates.map(p=>'<script type="application/x-trilorah" id="data-'+p.id+'">'+read('./art/'+p.id+'.svg')+'</script>').join('\n')
const sounds=mic.match(/<div class="sk-wave".*?<\/div>/)[0]
const tokens={...icons,nav,panels,
 css:'/*\n'+license+'\n*/\n'+fontCSS+'\n:root{--grain:url("'+data(repo+'/src/design/screens/field-paper.png')+'")}\n@layer art{\n'+art+'\n}\n'+['design.css','panels.css','themes.css','refine.css','detail.css','compact.css'].map(read).join('\n'),
 mic:mic.slice(mic.indexOf('<button class="sk-transcript"'),-10),
 matches:matches.slice(matches.indexOf('<div class="sk-results">'),-10),
 order:order.slice(order.indexOf('<div class="cuebar">'),-8),
 transport:transport.replace('Ctrl Z','Ctrl Z'),
 meter:sounds,bulk,
 engine:read('./art/field.js'),
 js:'(()=>{\nconst psalms='+JSON.stringify(require('./psalms.json'))+',plates='+JSON.stringify(plates)+';\n'+['viewer.js','service.js','projector.js','themes.js','compact.js'].map(read).join('\n')+'\n})();'
}
let html=read('window.html').replace(/\[\[([a-zA-Z-]+)\]\]/g,(_,name)=>{if(!tokens[name])throw new Error(name);return tokens[name]})
html=require('./detail.cjs')(html,icons)
fs.writeFileSync('../Trilorah-Studio-v6.html',html)
