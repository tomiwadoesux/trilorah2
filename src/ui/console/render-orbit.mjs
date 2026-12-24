/* Regenerate with node src/ui/console/render-orbit.mjs (--compact or --short for vertical cases)
 * Orthographic relief in Orbit's 828 x 412 layout units. Bake the stationary
 * case and the moving key faces separately, with the same studio lights.
 * The print, lamps, display and all interaction stay live in ConsoleFace.tsx.
 */
import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';

const { sin, cos, exp, sqrt, abs, min, max, hypot, round, PI } = Math;
const short = process.argv.includes('--short');
const compact = short || process.argv.includes('--compact');
const scale = 4, width = (compact ? 400 : 828) * scale, height = (short ? 446 : compact ? 680 : 412) * scale;
const field = () => new Float32Array(width * height);
const sat = n => max(0, min(1, n));
const bell = x => exp(-x*x);
const step = (from, to, value) => {
  const s = sat((value-from)/(to-from));
  return s*s*(3-2*s);
};
const roundMin = (a,b,k) => min(a,b) - .25*k*sat(1-abs(a-b)/k)**2;
const pill = (x,y,half,r) => hypot(max(0,abs(x)-half),y)-r;
const coat = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
const light = (a,gain,white=0) => [a[0]*gain+white, a[1]*gain+white, a[2]*gain+white];
const byte = n => round(min(255,max(0,n)));

// Signed distance to a smooth, clockwise series of cubic curves. Only
// evaluate the band where the surface turns over. The broad interior is flat.
function mould(curve, band) {
  const d = field().fill(band*band);
  const crossing = new Uint8Array(d.length);
  let [x,y] = curve[0];
  for (const [a,b,c,e,u,v] of curve.slice(1)) {
    const px=x, py=y;
    const n=Math.ceil((hypot(a-x,b-y)+hypot(c-a,e-b)+hypot(c-u,e-v))/2);
    for (let p=1; p<=n; p++) {
      const t=p/n, s=1-t;
      const x1=px*s**3+3*s*t*(s*a+t*c)+u*t**3, y1=py*s**3+3*s*t*(s*b+t*e)+v*t**3;
      const dx=x1-x, dy=y1-y, len=dx*dx+dy*dy;
      const i0=max(0,round((min(x,x1)-band)*scale)), i1=min(width,round((max(x,x1)+band)*scale));
      const j0=max(0,round((min(y,y1)-band)*scale)), j1=min(height,round((max(y,y1)+band)*scale));
      for(let j=j0;j<j1;j++) {
        const h=(j+.5)/scale-y;
        if ((h>=0)!==(h>=dy)) crossing[j*width+round((x+h*dx/dy)*scale)]^=1;
        for(let i=i0,k=j*width+i;i<i1;i++,k++) {
          const w=(i+.5)/scale-x, f=sat((w*dx+h*dy)/len);
          d[k]=min(d[k], (w-dx*f)**2+(h-dy*f)**2);
        }
      }
      x=x1; y=y1;
    }
  }
  let inside=0;
  for(let k=0;k<d.length;k++) {
    inside^=crossing[k];
    d[k]=(inside ? 1 : -1)*sqrt(d[k]);
  }
  return d;
}

// All dies use the same wheel, microphone, exit button and lamp.
const outline=short ? mould([[7,124],[7,36,43,6,200,6],[356,6,393,36,393,124],
  [393,232,356,244,323,321],[292,397,281,429,200,429],
  [119,429,108,397,77,321],[44,244,7,232,7,124]],86) : compact ? mould([[7,135],[7,40,46,6,200,6],[356,6,393,40,393,135],
  [393,240,380,256,380,337],[380,402,388,428,388,480],
  [388,587,311,660,200,660],[88,660,12,587,12,480],
  [12,427,20,405,20,337],[20,260,7,230,7,135]],86) : mould([[9,202],[9,94,94,16,218,16],[316,16,373,43,438,43],
  [524,43,554,8,641,8],[744,8,819,87,819,201],
  [819,310,743,390,641,390],[562,390,517,360,438,360],
  [354,360,305,388,212,388],[89,388,9,312,9,202]],86);
const lens=short ? mould([[32,123],[32,73,51,62,112,62],[188,62,213,62,288,62],
  [349,62,368,73,368,123],[368,174,344,186,282,186],
  [215,186,185,186,118,186],[56,186,32,174,32,123]],55) : compact ? mould([[32,162],[32,87,41,67,115,67],[186,67,202,67,285,67],
  [357,67,368,87,368,161],[368,241,359,266,285,266],
  [213,266,195,266,115,266],[41,266,32,241,32,162]],55) : mould([[48,203],[48,112,116,78,210,78],[315,78,355,85,425,85],
  [514,85,530,144,530,202],[530,288,492,318,422,318],
  [338,318,309,323,215,323],[112,323,48,290,48,203]],55);

const [cx,cy,mx,my,sx,sy,lx,ly] = short
  ? [200,325,137,212,327,43,282,212]
  : compact ? [200,480,137,297,327,46,282,297]
  : [639,201,220,349,521,58,373,338];
const shape=field(), cap=field(), pad=field(), radius=field(), mic=field(), stop=field(), slot=field();
const caseZ=field(), keyZ=field();
for (let k=0;k<caseZ.length;k++) {
  const x=(k%width+.5)/scale, y=(Math.floor(k/width)+.5)/scale;
  // Leave the LCD and its keys at full size on a short display.
  const a=(x-cx)/(short ? .56 : 1),b=(y-cy)/(short ? .56 : 1);
  const r=radius[k]=hypot(a,b);
  const e=outline[k], g=lens[k];
  const m=mic[k]=pill(x-mx,y-my,61,17);
  const s=stop[k]=hypot(x-sx,y-sy)-14;
  // The groove follows the actual perimeter of each rounded sector.
  const diagonal=abs(abs(a)-abs(b))/Math.SQRT2;
  const key=pad[k]=roundMin(min(135-r,r-75),diagonal-5.4,15);
  const lamp=slot[k]=pill(x-lx,y-ly,36,2.3);
  const corner=min(m,s);
  const axis=sin(x/94+y/112);
  const shoulder=38 - 20*exp(-max(-3,e)/9) - 13*exp(-max(-3,e)/36) + 2.4*axis - .014*y;
  const moulding=shoulder - 1.2*bell((e-7)/1.35) + 1.5*bell((e-13)/4)
    - 1.15*bell((e-18)/1.15) - 3.5*bell((g+18)/9) + 2*bell((g+26)/15)
    - 3*bell((r-157)/6) + 3.2*bell((r-169)/14)
    - 1.8*bell((corner-1)/4) - 1.4*bell(lamp/2);
  // Turn the reveal back up to the satin case. The glass sits well
  // below this return and rolls towards its black perimeter gasket.
  const lip=32-4.9*bell((g+3)/3.6) + 1.8*bell((g+11)/4) - 1.6*bell((g+14)/1.1);
  const glass=29 + 5*(1-exp(-max(0,g)/13)) - .00017*(x-279)**2*.18 - .00013*(y-223)**2;
  let z=moulding+(lip-moulding)*step(-23,-12,g);
  z+=(glass-z)*step(-2,2,g);
  // The outer metal flange blends into the shoulder on its outside
  // edge. The bore on its inside drops into a rubber-lined key well.
  const flange=42 + 4*bell((r-145)/5.7) - 3*bell((r-139)/2.3)
    - 5*bell((r-152)/2.2) + 1.6*bell((r-149)/1.3);
  z+=(flange-z)*step(164,151,r);
  const deck=37 - 8*step(-5,-1,key) + 4*bell((r-71)/3.3) + 3.5*bell((r-67)/1.5)
    - 7*step(65,62,r) - 1.2*bell((r-70)/.8);
  z+=(deck-z)*step(141,138,r);
  z-=step(2,-1,corner)*9;
  caseZ[k]=z;
  // Caps are independent. Crown the edges and hollow out the centre of
  // each outer key for the thumb. The central action is a convex lens.
  const depth=cap[k]=max(key,61-r,-corner);
  const dish=key>0 ? key : 0;
  const dome=58-.00245*r*r-5.4*exp(-max(-1,61-r)/3);
  keyZ[k]=r<68 ? dome : r<140 ?
    48 - 6*exp(-max(-1,key)/3.3) + 1.4*bell((dish-9)/7) - 1.15*bell((r-105)/14)
    : 36 - 5*exp(-max(-1,-corner)/3.3) + 1.4*step(0,10,-corner);
  shape[k]=depth>0?keyZ[k]:caseZ[k];
}

// Measure the horizon in the direction of the overhead light and the
// ambient occlusion from the surrounding keys and sockets.
const offsets=Array.from({length:8},(_,i)=>{
  const a=(i-3)*PI/4;
  return [1,2,4,8,15,26].map(d=>[round(cos(a)*d*scale)+width*round(sin(a)*d*scale),d]);
});
function exposure(k,z) {
  let shadow=0;
  for(let i=0;i<offsets.length;i++) {
    const ray=offsets[i];
    let slope=0;
    for(let j=0;j<ray.length;j++) {
      const [offset,d]=ray[j];
      const dz=shape[k+offset]-z;
      if(dz>0) slope=max(slope,dz/(d+1.1));
    }
    shadow+=slope/(slope+1.4)*(i===0?.37:i===1?.19:.095);
  }
  return clampLight(1-shadow);
}
const clampLight = x => .17+.83*sat(x);

// Reflect a broad softbox, black flags and two narrow light strips in
// each local normal. Buffed metal, polymer and glass have different lobes.
function optics(k,map) {
  const dx=scale*(map[k+1]-map[k-1])*.5, dy=scale*(map[k+width]-map[k-width])*.5;
  const d=2/(1+dx*dx+dy*dy);
  const u=-dx*d, v=-dy*d, w=d-1;
  const a=v+.17*u;
  const sun=bell((a+.38)/.27)*step(-.4,.35,w);
  const silk=bell((u+.53)/.26)*bell((v+.29)/.8);
  const band=bell((a-.68)/.14)+.73*bell((u-.85)/.08);
  const glint=bell((a+.62)/.09)*step(-.3,.28,w)+bell((u+.79)/.07)*step(-.6,.16,w);
  const flag=bell((a-.32)/.19)+.5*bell((u-.55)/.14);
  const metal=122-52*v+20*w + 92*sun+72*silk + 96*band + 70*glint -70*flag-34*bell((w+.45)/.24);
  const shine=max(0,.28*sun+.28*silk+.69*band+.82*glint-.12*flag);
  return {u,v,w,metal,shine,sun,silk,glint,band};
}

let seed=37;
function grain() {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296-.5;
}
function finish(k,x,y) {
  const {metal,shine,glint}=optics(k,caseZ);
  const r=radius[k], e=outline[k], g=lens[k], cut=min(mic[k],stop[k]);
  const angle=Math.atan2(y-cy,x-cx);
  const green=light([7,52,37],metal/150,shine*56);
  const silver=light([.98,1,.99],metal,grain()*5);
  let paint=coat(green,silver,.04+.10*step(0,55,e)+.14*step(240,143,r));
  paint=light(paint,1+.08*sin(x/49),grain()*4);
  // Outside of the die, part line and narrow polished bevel.
  if (e<19) {
    const trim=step(3,7,e)*step(18,15,e);
    paint=coat(paint,silver,.88*trim);
    paint=light(paint,1-.65*bell((e-7)/.78)-.63*bell((e-18)/.75));
  }
  if (g>-18) {
    const seal=light([6,12,10],.28+metal/196,12*shine);
    const bevel=light(silver,.8,13*glint);
    paint=coat(paint,bevel,step(-16,-13,g));
    paint=coat(paint,seal,step(-7,-5.8,g));
    if(g>-.25) {
      const breadth=((x-264)/210)**2;
      const t=(y-78)/245;
      const reflection=step(0,.035,.212-t-.27*breadth-.00078*(x-254));
      const bulb=bell((g-4.2)/2.7)*step(219,109,y);
      const optical=bell((g-2.4)/1.2)*step(156,62,y);
      const haze=bell((x-163)/196)*bell((y-84)/86);
      const local=light([1+5*haze,8+17*haze,6+13*haze],.7+.3*step(1,13,g),
        reflection*(9+20*haze)+bulb*39+optical*72+4*shine);
      paint=coat(paint,local,step(-.25,.25,g));
    }
    paint=light(paint,1-.52*bell((g+14)/.75)-.8*bell((g+1.2)/1.38));
  }
  // Retaining bezel, dark elastomer bed and inner machined ring.
  if (r<163) {
    const lathe=sin(r*5.2)*5 + 15*sin(angle*5+.2)+7*cos(angle*13+.2);
    const rim=light(silver,.99,lathe+grain()*4);
    paint=coat(paint,rim,step(158,151,r));
    const graphite=light([30,37,35],.44+metal/226,shine*22);
    paint=coat(paint,graphite,step(142,140,r));
    const brass=light([1.08,1.01,.56],metal,lathe+glint*46);
    paint=coat(paint,coat(rim,brass,step(71,69,r)),step(74,71,r)*step(63,66,r));
    paint=light(paint,1-.66*bell((r-152)/1)-.78*bell((r-139)/1.15)-.43*bell((r-70)/.78));
    if (cap[k]>0) paint=light([3,8,6],1,9*bell(cap[k]/2.9));
  }
  if (cut<1.8) paint=coat(paint,[5,12,10],step(1.8,0,cut));
  if (slot[k]<1.8) paint=coat(paint,[5,14,11],step(1.8,-.4,slot[k]));
  return light(paint,exposure(k,caseZ[k]),grain()*1.8);
}

function keyFinish(k,x,y) {
  const {metal,shine,sun,glint,silk,band}=optics(k,keyZ);
  const r=radius[k], d=cap[k];
  let tone;
  if (r<66) {
    const a=(x-cx)/61,b=(y-cy)/61;
    const t=r/61;
    const back=bell((b-.37)/.72)*bell(a/.84);
    const pool=bell((t-.87)/.08)*step(.12,.91,b);
    const window=step(.04,-.04,b+.37+a*.18+.55*a*a);
    const soft=bell((b+.56)/.26)*bell((a+.29)/.66);
    const kick=bell((b+.67+.64*(a+.25)**2)/.05)*bell((a+.37)/.34);
    const clear=step(0,.08,1-t);
    tone=light([4+17*back+82*pool,54+75*back+105*pool,38+58*back+100*pool],.46+.54*clear,
      (window*(17+92*soft)+kick*55)*clear+shine*48+glint*85);
  } else {
    const small=r>140;
    const ramp=small ? [46,54,51] : [33,44,42];
    const anodized=light(ramp,.28+.75*metal/150, shine*63+glint*18+grain()*4);
    tone=coat(anodized,[173,186,181],.3*bell((d-2)/1.1));
    tone=light(tone,.92+.08*step(7,24,d),8*silk+7*sun+5*band);
  }
  return light(tone,exposure(k,keyZ[k])*(.69+.31*step(0,3,d)),grain()*1.6);
}

function pixel(p,i,j,c,alpha=1) {
  const n=4*(j*p.width+i);
  p.data[n]=byte(c[0]);p.data[n+1]=byte(c[1]);p.data[n+2]=byte(c[2]);p.data[n+3]=byte(255*alpha);
}
const fixed=new PNG({width,height});
const moving=new PNG({width:384*scale,height:336*scale});
// Local rectangles in the atlas match the real hit areas in orbit.css.
function atlas(x,y) {
  const a=x-cx,b=y-cy;
  if (hypot(a,b)<70) return [a+72,b+264];
  if (x<539 && y<86) return [x-521+340,y-58+219];
  if (x<320) return [x-220+229,y-349+219];
  if (abs(a)<abs(b)) return [a+96,b<0?b+144:b+48];
  return [a<0?a+336:a+240,b+96];
}
for (let j=0;j<height;j++) {
  for(let i=0;i<width;i++) {
    const k=j*width+i,x=(i+.5)/scale,y=(j+.5)/scale;
    const edge=outline[k], ledge=outline[k-11*scale*width]??-100;
    if(ledge>-.25 && edge<.25) {
      const shade=21+23*bell((ledge-3.9)/1.9)+15*bell((ledge-8)/1.2)+grain()*4;
      pixel(fixed,i,j,[shade,shade*1.04,shade*1.02],sat(.5+ledge*scale));
    }
    if(edge<-.25) continue;
    const rgb=finish(k,x,y);
    const coverage=sat(.5+edge*scale);
    if (coverage<1 && ledge>0) pixel(fixed,i,j,coat([21,27,25],rgb,coverage));
    else pixel(fixed,i,j,rgb,coverage);
    if (compact || cap[k]<-.25) continue;
    const [xx,yy]=atlas(x,y);
    pixel(moving,Math.floor(xx*scale),Math.floor(yy*scale),keyFinish(k,x,y),sat(.5+scale*cap[k]));
  }
}
// Resolve four samples per output pixel in premultiplied alpha so that
// the fine machining and transparent edges survive the 2x export.
function save(file, image) {
  const png=new PNG({width:image.width/2,height:image.height/2});
  const stride=image.width*4, src=image.data;
  for(let j=0;j<png.height;j++) {
    for(let i=0;i<png.width;i++) {
      const k=2*j*stride+i*8;
      let a=0, red=0, green=0, blue=0;
      for(const n of [k,k+4,k+stride,k+stride+4]) {
        const weight=src[n+3];
        a+=weight;
        red+=src[n]*weight; green+=src[n+1]*weight; blue+=src[n+2]*weight;
      }
      if (a) pixel(png,i,j,[red/a,green/a,blue/a],a/1020);
    }
  }
  writeFileSync(new URL(file,import.meta.url),PNG.sync.write(png));
}
save(short ? './orbit-short.png' : compact ? './orbit-compact.png' : './orbit-case.png',fixed);
if (!compact) save('./orbit-keys.png',moving);
