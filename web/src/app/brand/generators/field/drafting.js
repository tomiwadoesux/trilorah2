// Coordinates are in print units. The path, its preview and the two symbol
// positions all come from the same parametrisation, including rotated arcs.
const round = v => +v.toFixed(3)
const vec = p => p.map(round).join(' ')
const radians = degrees => degrees * Math.PI / 180

export function line(a,b) {
  return {
    d: 'M'+vec(a)+'L'+vec(b), bounds:[a,b],
    at: t => a.map((v,i) => v + (b[i]-v)*t),
  }
}

export function arc(rx,ry,tilt,from,to,cx=0,cy=0) {
  const c=Math.cos(radians(tilt)), s=Math.sin(radians(tilt))
  function at(t) {
    const a=radians(from+(to-from)*t)
    const u=rx*Math.cos(a), v=ry*Math.sin(a)
    return [cx+c*u-s*v,cy+s*u+c*v]
  }
  // Keep spans below 180° so rounding the endpoints leaves the centre stable.
  const count=Math.ceil(Math.abs(to-from)/120)
  const command='A'+[rx,ry,tilt,0,to>from?1:0].join(' ')+' '
  let d='M'+vec(at(0))
  for(let i=1;i<=count;i++)d+=command+vec(at(i/count))
  return {d,at}
}

export const circle = (radius,start=0,end=360,x=0,y=0) => arc(radius,radius,0,start,end,x,y)

// The first cubic takes both handles. Each later segment reflects the last
// handle around the join, so both sides there have exactly the same tangent.
export function curve(a,b,c,d,...rest) {
  const pieces=[[a,b,c,d]]
  for(let i=0;i<rest.length;i+=2) {
    const [, , handle, p]=pieces[pieces.length-1]
    pieces.push([p,p.map((x,j)=>2*x-handle[j]),rest[i],rest[i+1]])
  }
  const path='M'+vec(a)+pieces.map(p=>'C'+p.slice(1).map(vec).join(' ')).join('')
  function at(t) {
    const index=Math.min(Math.floor(t*pieces.length),pieces.length-1)
    const u=t*pieces.length-index, v=1-u
    const [p,q,r,s]=pieces[index]
    return [0,1].map(i=>v**3*p[i]+3*v*v*u*q[i]+3*v*u*u*r[i]+u**3*s[i])
  }
  return {d:path,at}
}

// The small drawing in the picker gets its own line weights, larger terminals
// and fewer subdivisions. These adjustments never reach an exported SVG.
export function pen(track, style='main', alpha=1) {
  const [width,mini,spacing]={
    main:[1.07,1.12,0], hair:[.84,.81,0], fine:[.73,.67,0],
    dots:[1.68,1.24,8.3],
  }[style]
  return {
    track,
    draw(scale){
      const w=scale ? mini*scale : width
      const dash=spacing ? ' stroke-dasharray=".1 '+round(scale?scale*3.2:spacing)+'"' : ''
      return '<path d="'+track.d+'" stroke-width="'+round(w)+'" opacity="'+alpha+'"'+dash+'/>'
    },
  }
}

export function pin(at,open=false) {
  return {
    track:{bounds:[at]},
    draw(scale){
      const r=scale ? scale*(open?1.94:1.5) : open?4.1:2.43
      const paint=open?'stroke-width="'+round(scale||1)+'"':'fill="currentColor" stroke="none"'
      return '<circle cx="'+round(at[0])+'" cy="'+round(at[1])+'" r="'+round(r)+'" '+paint+'/>'
    },
  }
}

// Subdivide along the local normal so a curved dial and a straight ruler have
// the same graduation system. The sign of length determines the tick side.
export function ticks(track,count,length,every=4,centred=false) {
  return Array.from({length:count+1},(_,i)=>{
    const t=i/count, major=i%every===0
    const [x,y]=track.at(t)
    const [x1,y1]=track.at(Math.max(0,t-.0001))
    const [x2,y2]=track.at(Math.min(1,t+.0001))
    const norm=Math.hypot(x2-x1,y2-y1)
    const nx=(y1-y2)/norm, ny=(x2-x1)/norm
    function segment(len) {
      const offset=centred?-.5*len:0
      return line([x+offset*nx,y+offset*ny],[x+(len+offset)*nx,y+(len+offset)*ny])
    }
    const tick=pen(segment(length*(major?1:.42)),major?'hair':'fine',major ? .96 : .7)
    return {
      track:tick.track,
      draw:scale=>scale ? major ? pen(segment(Math.sign(length)*scale*3.1),'hair').draw(scale) : '' : tick.draw(0),
    }
  })
}

export function stations(track,left=[0,.13,.23,.31],right=[1,.87,.77,.69]) {
  return (end,index)=>track.at((end?right:left)[index])
}

export function draft(id,name,parts,site,{miniature,...options}={}) {
  const marks=parts.flat()
  // Include the full sweep, not just the endpoints. The box is also used to
  // fit linework on off-centre layouts such as Tide.
  const samples=marks.flatMap(({track})=>track.bounds??Array.from({length:49},(_,i)=>track.at(i/48)))
  const xs=samples.map(p=>p[0]),ys=samples.map(p=>p[1])
  const x=Math.min(...xs)-6,y=Math.min(...ys)-6
  const w=Math.max(...xs)+6-x,h=Math.max(...ys)+6-y
  const box=[x,y,w,h].map(round)
  const render=(scale,drawing)=>'<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"> '+drawing.map(m=>m.draw(scale)).join('')+'</g>'
  return {id,name,box,body:render(0,marks),thumbnail:render(Math.max(w,h)/34,miniature?.flat()??marks),site,...options}
}

