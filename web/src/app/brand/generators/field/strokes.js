import { Layouts } from './recipes.js';
import { Curves } from './curves.js';

// Six more families. The first two passes are the cool and warm inks.
// A third pass adds a soft fold, a crescent or a second spiral arm.
// Tables run along one axis. Their columns are distance along that axis,
// centre across it, negative and positive half widths, cool and warm load.
// Cubic Hermite interpolation keeps bends smooth without moving any knots.
(() => {
  const exp=Math.exp, min=Math.min, max=Math.max
  const mix=(a,b,t)=>a+(b-a)*t
  const sat=x=>min(1,max(0,x))
  const gauss=x=>exp(-.5*x*x)
  function table(points) {
    const n=points.length
    const slope=points.map((p,k)=>{
      const a=points[max(0,k-1)],b=points[min(n-1,k+1)]
      return p.map((_,c)=>(b[c]-a[c])/(b[0]-a[0]))
    })
    const lookup=[]
    for(let i=-24;i<=928;i++){
      let j=0
      while(j<n-2&&points[j+1][0]<i)j++
      const a=points[j],b=points[j+1],h=b[0]-a[0],t=sat((i-a[0])/h)
      lookup[i]=a.map((v,c)=>mix(v,b[c],t*t*(3-2*t))+h*t*(1-t)*((1-t)*slope[j][c]-t*slope[j+1][c]))
    }
    return lookup
  }
  function ribbon(rows) {
    const tape=table(rows)
    return (x,y,passes)=>{
      const l=x,q=y
      const i=Math.floor(l),a=tape[i],b=tape[i+1],t=l-i
      const v=q-mix(a[1],b[1],t)
      const left=max(5,mix(a[2],b[2],t)),right=max(5,mix(a[3],b[3],t))
      const mean=(left+right)*.5
      // Off-centre washes must never change their width at the centreline.
      // Only the main stroke has asymmetric shoulders, joined continuously.
      const across=sat(.5+v/(1.2*mean))
      const w=mix(left,right,across*across*(3-2*across)),u=v/w
      const k=max(0,mix(a[4],b[4],t)),h=max(0,mix(a[5],b[5],t))
      const d=k*gauss(u)
      let e=h*gauss((v+27)/max(10,mean*1.28))
      if(passes===3)e+=.85*gauss((v+85)/72)*gauss((l-568)/91)
      return [d,e]
    }
  }
  function band(rows) {
    // Perturb the original control stations once, then rebuild the spline.
    // Keep the stations and the taper fixed along the drawing direction.
    const build=ribbon
    return {
      fn:build(rows),
      vary:random=>build(rows.map(([l,centre,left,right,k,h])=>{
        const spread=1+.065*random()
        const displacement=Math.min(14,(left+right)*.105)*random()
        return [l,centre+displacement,left*spread,right*spread,k,h]
      }))
    }
  }
  const flow=band([
    [-15,379,114,79,1.15,0],[119,287,88,103,1.78,0],[218,313,106,97,1.63,0],
    [329,424,97,72,1.31,.12],[404,480,91,52,1,.49],[512,508,59,34,.52,1.15],
    [574,568,65,22,.12,1.87],[620,662,73,27,.02,.65],[652,712,48,19,0,.08],[699,776,21,11,0,0]
  ])
  const {shift,fold,smoke}=Curves
  function radiance(x,y,passes,tilt=.25,scale=1) {
    const u=(x-433)/scale,v=y-444
    const r=Math.hypot(u/326,v/263)
    const d=2.15*gauss((u-116+tilt*v)/153)*gauss((v+12)/(151-25*Math.tanh(v/85)))
    const bound=.1+.9/(1+exp((r-1.05)*13))
    const w=.77*gauss((u+98)/179)*gauss((v-35)/186)
    return [d*bound,w+(passes===3?.83*gauss((r-.918)/.11)*gauss((v-220)/85):0)]
  }
  function spiral(x,y,passes,rotation=0,pitch=.0105) {
    const u=x-371,v=y-447
    const r=Math.hypot(u,v),angle=Math.atan2(v,u)
    const phase=angle+rotation-pitch*r-1.24*Math.log(1+r/38)+1.9
    const body=(1-exp(-r/59))*gauss((r-102)/137)
    const arc=(off,k)=>exp((Math.cos(phase-off)-1)*k)
    const a=arc(.32,2.8),b=arc(2.05,2.85)
    const c=passes===3?arc(-2.26,3.2):0
    return [body*(1.15*a+.55*c),body*(.99*b+.39*c)]
  }
  const halo={
    fn:radiance,
    vary:random=>{
      const dx=14*random(),dy=12*random(),tilt=.25+.06*random(),scale=1+.045*random()
      return (x,y,n)=>radiance(x-dx,y-dy,n,tilt,scale)
    }
  }
  const cycle={
    fn:spiral,
    vary:random=>{
      const dx=9*random(),dy=9*random(),rotation=.15*random(),pitch=.0105+.0004*random()
      return (x,y,n)=>spiral(x-dx,y-dy,n,rotation,pitch)
    }
  }
  function spec(name,shape,axisY,defaults,windows) {
    return {name,...shape,axisY,defaults,windows}
  }
  Object.assign(Layouts,{
    flow:spec('Flow',flow,449,['B3','C3',3],[[143,293,128,87,26,1.12],[476,529,100,83,22,1.18],[365,323,86,80,-8,.89]]),
    shift:spec('Shift',shift,433,['B2','C1',3],[[401,309,90,102,16,1.17],[261,598,112,95,5,1.03],[462,743,59,76,-25,.81]]),
    radiance:spec('Radiance',halo,451,['B1','C2',3],[[554,491,96,155,7,1.2],[341,283,149,77,-18,1.21],[255,626,70,75,31,.82]]),
    fold:spec('Balance',fold,413,['B5','C5',3],[[319,313,133,58,36,.98],[437,532,79,119,26,1.15],[311,710,116,53,-18,.95]]),
    spiral:spec('Cycle',cycle,447,['B2','C6',3],[[491,316,116,73,30,1.01],[226,504,74,106,-34,1.2],[473,661,116,65,-20,1.03]]),
    smoke:spec('Echo',smoke,460,['B6','C1',2],[[351,171,77,120,-31,.93],[287,407,66,80,-27,1.24],[426,551,77,86,28,1.14]])
  })
})();

// Small, reproducible edits to each family's own geometry. A zero variant
// always means the untouched drawing, independently of colour and logo pair.
export function drawing(layout,variant) {
  const source=Layouts[layout]
  if(!variant)return source
  let state=Math.imul(variant,0x9e3779b1)
  function random(){
    state^=state<<13;state^=state>>>17;state^=state<<5
    return (state>>>0)/2147483648-1
  }
  if(source.brush)return {...source,...source.vary(random)}
  if(source.vary)return {...source,fn:source.vary(random)}

  // Move each formation as one unit so the ink and its accent stay together.
  const groups=source.groups.map(group=>{
    const dx=14*random(),dy=11*random(),turn=4*random()
    const width=1+.057*random(),height=1+.052*random()
    const move=([x,y,w,h,a,k])=>[x+dx,y+dy,w*width,h*height,a+turn,k]
    return {ink:group.ink.map(move),accent:group.accent.map(move)}
  })
  return {...source,groups}
}

export { Layouts };
