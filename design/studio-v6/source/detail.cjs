// The pixel art is shared with the 98.css study.
const glyph=require('./fixtures/glyphs.cjs')
module.exports=(html,icons)=>{
 const both=(vector,pixel)=>'<span class="glyph">'+glyph(pixel)+vector+'</span>'
 const mapping={air:'Live',songs:'Songs',presentation:'Slides',media:'Media',tuning:'Themes',dashboard:'Dashboard',phone:'Mobile',settings:'settings',keyboard:'keys',bible:'verse',calendar:'calendar'}
 for(const [name,pixel] of Object.entries(mapping)){
  if(name==='tuning')html=html.replace(icons[name],()=>both(icons[name],pixel))
  else if(name==='presentation'){
   html=html.replace(icons[name],()=>both(icons[name],pixel))
   html=html.replace('title="Output screen">'+icons[name],()=>'title="Output screen">'+both(icons[name],'screen'))
  } else html=html.replaceAll(icons[name],()=>both(icons[name],pixel))
 }
 html=html.replace(/(<button class="sc-queue"[^>]*>)(<svg.*?<\/svg>)/g,(_,start,vector)=>start+both(vector,'plus'))
 html=html.replace('>Go live<kbd>',()=>'>'+glyph('go')+'Go live<kbd>')
 html=html.replace('<time class="clock">','<time class="clock">'+glyph('clock'))
 html=html.replace('data-stub title="Settings"','id="settings" aria-expanded="false" title="Settings"')
 html=html.replace('</header>\n  <section class="work">','<aside id="preferences" hidden><h3>Controls</h3><button data-controls="classic">'+glyph('Live')+'Classic</button><button data-controls="line">'+icons.air+'Outline</button></aside></header>\n  <section class="work">')
 return html.replace('lang="en" data-tone="Dark"','lang="en" data-tone="Dark" data-controls="classic"')
}
