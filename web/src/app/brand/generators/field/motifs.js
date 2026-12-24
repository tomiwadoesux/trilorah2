import { paths } from './paths.js';
import { axes } from './axes.js';

// All coordinates are print units on a 720 x 900 sheet. Every symbol has an
// explicit local origin (0,0). Colour and composition are handled by the print renderer.
export const Motifs = (() => {
  const list = [...paths, ...axes]
  const f = n => +n.toFixed(3)
  const seq = (n, fn) => Array.from({ length:n }, (_,i) => fn(i)).join('')
  const dot = (x,y,r=2.7,a=1) => `<circle fill="currentColor" stroke="none" cx="${x}" cy="${y}" r="${r}" opacity="${a}"/>`
  const stroke = (d,w=1,a=1,dash='') => `<path d="${d}" stroke-width="${w}" opacity="${a}"${dash?' stroke-dasharray="'+dash+'"':''}/>`
  const cross = (x,y,r) => stroke(`M${x-r} ${y}h${r*2}M${x} ${y-r}v${r*2}`,1,.86)
  const trail = (x,y,dx,dy,n,r1,r2) => seq(n,i=>dot(x+i*dx,y+i*dy,f(r1+(r2-r1)*i/Math.max(1,n-1))))
  function add(id,name,x,y,w,h,parts) {
    list.push({id,name,parts,box:[x,y,w,h],body:`<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`})
  }
  // D · Individual registration marks, composed into margin arrangements later.
  add('D1','Pin grid',-32,-49,64,98,[
    seq(5,i=>seq(8,j=>dot(-20+10*i,-35+10*j,1.03)))
  ])
  add('D2','Parallel lines',-27,-111,54,222,[
    seq(5,i=>stroke('M'+(i*8-16)+' -101V101',.9,i===0||i===4?.62:.95))
  ])
  add('D3','Depth scale',-25,-73,50,146,[
    seq(19,i=>stroke('M-13 '+(i*7-63)+'H'+(i%3?5:14),.92,1-i*.025))
  ])
  add('D4','Registration',-24,-50,48,100,[
    cross(0,0,9),dot(0,-34,2.08),dot(0,34,1.3),dot(0,42,.8)
  ])
  add('D5','Dot train',-11,-92,22,184,[
    trail(0,-78,0,9,18,2.42,.45)
  ])
  add('D6','Fan',-54,-37,108,74,[
    seq(6,i=>stroke('M-43 '+(i*10-25)+'H'+(43-i*5),.95,.94-i*.085)),
    trail(43,-15,0,10,5,1.35,.7)
  ])
  const byId = Object.fromEntries(list.map(m=>[m.id,m]))
  const family = prefix => list.filter(m=>m.id[0]===prefix)
  const svg = id => {
    const {box,name,body}=byId[id]
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}" role="img"><title>${id} · ${name}</title>${body}</svg>`
  }
  return {list,byId,family,svg}
})()
