// Run with node src/ui/console/casting.mjs after changing the curves.
// Bake only the unlit hardware at 2x. All lettering, glass, lights and
// controls are live elements. No per-frame lighting work in the rehearsal.
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const scale = 2;
const width = 840 * scale;
const height = 470 * scale;
const out = new PNG({ width, height });
const { hypot, sin, cos, exp, sqrt, min, max, abs, round } = Math;
const clamp = x => min(1, max(0, x));
function fade(t) {
  const u=clamp(t);
  return u*u*(3-2*u);
}
const bell = x => exp(-x*x);

// Each run starts at a point. The subsequent segments are lines or cubic
// Béziers, measured in the same coordinate system as the illuminated rail.
const body = [[12,138],
  [10,80,38,51,110,36], [294,-3,579,-5,748,31],
  [817,46,844,56,823,98], [782,179,790,299,816,359],
  [850,437,814,468,746,460], [639,448,617,424,460,425],
  [187,426], [114,427,97,413,70,363], [44,314,14,211,12,138]];
const port = [[407,67],[403,35,520,37,592,50],[635,58,590,76,519,77],
  [436,77],[416,77,408,74,407,67]];
const window = [[86,213],[86,104,121,82,265,82],[647,82],
  [752,82,779,100,779,172],[779,325],[779,391,743,408,687,408],
  [168,408],[107,408,86,388,86,338],[86,213]];
const channel = [[42,163],[37,70,106,33,253,28],
  [224,82,158,77,117,109],[78,139,70,181,73,236],
  [67,203,55,178,42,163]];
const ridge = [[26,201],[15,76,97,33,286,23],[462,11,645,10,794,52]];
const scoop = [[39,157],[88,235,42,322,123,414]];
const wing = [[594,31],[668,35,796,49,811,73],[817,84,800,112,780,107],
  [753,99,726,65,629,57],[607,54,594,46,594,31]];
const rebound = [[327,417],[587,405,610,439,707,425],[766,417,809,363,822,394]];
const seam = [[105,391],[154,441,651,385,765,451]];
const track = [[807,116],[777,185,780,292,807,355]];
const rail = [[801,120],[773,191,776,281,801,351]];

// Compute a distance field in a band along each contour. Crossing counts
// give us signed distance for the through-hole and recessed surfaces.
function contour(curve, band = 40) {
  const grid = new Float32Array(width*height).fill(band*band);
  const crossings = new Uint8Array(grid.length);
  let [px,py] = curve[0];
  function line(x,y) {
    const dx=x-px, dy=y-py, len=dx*dx+dy*dy;
    const left=max(0,Math.floor((min(px,x)-band)*scale));
    const right=min(width,Math.ceil((max(px,x)+band)*scale));
    const top=max(0,Math.floor((min(py,y)-band)*scale));
    const bottom=min(height,Math.ceil((max(py,y)+band)*scale));
    for (let j=top;j<bottom;j++) {
      const v=(j+.5)/scale-py;
      if ((v>=0)!==(v>=dy)) crossings[j*width+round((px+v*dx/dy)*scale)] ^= 1;
      for (let i=left,k=j*width+i;i<right;i++,k++) {
        const u=(i+.5)/scale-px;
        const t=clamp((u*dx+v*dy)/len);
        const a=u-t*dx, b=v-t*dy;
        grid[k]=min(grid[k], a*a+b*b);
      }
    }
    px=x;
    py=y;
  }
  for (const coords of curve.slice(1)) {
    if (coords.length===2) { line(...coords); continue; }
    const ox=px, oy=py;
    const [a,b,c,d,e,f]=coords;
    const n=Math.ceil((hypot(a-ox,b-oy)+hypot(c-a,d-b)+hypot(e-c,f-d))/2);
    for (let i=1;i<=n;i++) {
      const t=i/n,s=1-t;
      line(ox*s**3+3*t*s*(a*s+c*t)+e*t**3, oy*s**3+3*t*s*(b*s+d*t)+f*t**3);
    }
  }
  const closed=px===curve[0][0] && py===curve[0][1];
  let inside=false;
  for (let k=0;k<grid.length;k++) {
    if (closed && crossings[k]) inside=!inside;
    grid[k]=(inside ? -1 : 1)*sqrt(grid[k]);
  }
  return grid;
}

const edge=contour(body,65), slot=contour(port), lip=contour(window);
const keyway=contour(channel), border=contour(ridge), left=contour(scoop);
const panel=contour(wing), sweep=contour(rebound), cut=contour(seam,5);
const flute=contour(track,15), ribbon=contour(rail,9);
const z = new Float32Array(width*height);
for (let k=0;k<z.length;k++) {
  const x=(k%width)/scale, y=Math.floor(k/width)/scale;
  // A rolled die-cast edge, a softer outer shoulder and a sharp silver
  // return where the glass and microphone sit down into the mould.
  const bevel=fade((198-y)/74)*fade((795-x)/84);
  const bow=fade((y-168)/40)*fade((402-y)/56);
  const base=fade((x-325)/155)*fade((824-x)/56);
  const light=fade((y-122)/52)*fade((349-y)/55);
  const d=max(-3,-edge[k]), h=max(-3,slot[k]), g=max(-4,lip[k]), m=keyway[k];
  z[k]= -12*exp(-d/9) - 10*exp(-d/30) - 9*exp(-h/9)
    - 7*exp(-g/6) - 4*exp(-g/19) + 1.6*bell((g-6)/7)
    - 2.7*exp(-max(-1.5,m)/5) + 2*fade((222-y)/59)*bell((m-8)/11)
    - bevel*(2.5*bell(border[k]/8) + .48*bell(border[k]/1.15))
    + bow*(4*bell((left[k]-2)/12) - 1.4*bell(left[k]/3))
    - 1.2*bell(panel[k]/5) - .6*bell(panel[k]/1.1)
    + base*(3*bell((sweep[k]-8)/12) - 3*bell(sweep[k]/6))
    - light*(3*bell(flute[k]/6) + 1.1*bell(ribbon[k]/2.6))
    + 1.8*sin(x/92+y/31)+4*cos(x/140-y/180);
}

// Soften the transitions between intersecting bevels before lighting.
const soft=new Float32Array(z.length);
for (const step of [1,width]) {
  for (let k=4*step;k<z.length-4*step;k++) {
    for (let j=-4;j<=4;j++) soft[k]+=z[k+j*step]*bell(j/2.65);
  }
  for (let k=0;k<z.length;k++) z[k]=.26*z[k]+.74*soft[k]/4.622;
  soft.fill(0);
}

// Broad overhead diffuser, dark horizon, edge strips and a narrow kick
// from the floor. Reflect the light sources in the local surface normal.
function silver(dx,dy) {
  const s=2/(1+dx*dx+dy*dy), u=-dx*s, v=-dy*s, w=s-1;
  const a=v+.16*u;
  return 134 - v*51 + w*19 + 88*bell((a+.38)/.31)
    - 75*bell((a-.38)/.24) + 118*bell((a-.75)/.13)
    + 80*bell((u+.69)/.16) - 45*bell((u-.64)/.18)
    + 90*bell((u-.88)/.07) - 42*bell((w+.32)/.29);
}
const byte = n => round(min(255,max(0,n)));
let seed=93;
for (let k=0;k<z.length;k++) {
  const d=min(-edge[k],slot[k]);
  if (d<-.25 || lip[k]<-26) continue;
  const x=(k%width)/scale, y=Math.floor(k/width)/scale;
  const dx=(z[k+1]-z[k-1])*scale/2, dy=(z[k+width]-z[k-width])*scale/2;
  let value=silver(dx,dy);
  const m=keyway[k];
  const inset=clamp(.5-m*scale);
  value+=inset*(61+dy*10-y*.12+17*bell((x-177)/71)-value);
  value*=1-.87*bell(m/.95);
  value*=1-.23*bell(border[k]/1.2)*fade((198-y)/74)-.43*bell(panel[k]/.9)-.43*bell(ribbon[k]/1.9);
  value*=1-.42*bell(cut[k]/.72)*fade((x-193)/80)*fade((766-x)/35);
  value*=1-.59*bell(slot[k]/5)-.25*bell(edge[k]/1.5);
  // Leave a continuous satin backplate behind the polished glass lip.
  const bed=clamp(-lip[k]*scale);
  value+=bed*((159-y*.1+18*cos(x/108))*(1-.75*exp(lip[k]/3))-value);
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  value+=(seed/4294967296-.5)*5;
  const tint=bell((value-126)/100);
  out.data[4*k]=byte(value-5*tint-inset*5);
  out.data[4*k+1]=byte(value-1+inset*2);
  out.data[4*k+2]=byte(value+8*tint+inset*11);
  out.data[4*k+3]=byte(255*min(clamp(.5+d*scale),clamp(26+lip[k])));
}
writeFileSync(new URL('./casting.png',import.meta.url), PNG.sync.write(out));
