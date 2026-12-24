// The print and its response map. All drawing is synchronous and static.
// Build these buffers once per layout/palette. Never read pixels from the final
// print, or the grain and linework will change the signal they sample.
function makeField(W,H) {
  const nx=W/2, ny=H/2
  const sat=x=>Math.max(0,Math.min(1,x))
  const mix=(a,b,t)=>a+(b-a)*t
  function smooth(a,b,x) { const t=sat((x-a)/(b-a)); return t*t*(3-2*t) }
  function hue(h,s,l) {
    const a=s*Math.min(l,1-l)
    function channel(n) {
      const k=(n+h/30+24)%12
      return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))))
    }
    return [channel(0),channel(8),channel(4)]
  }
  const tint=(a,b,t)=>a.map((v,i)=>Math.round(mix(v,b[i],t)))
  const css=c=>'rgb('+c.join(',')+')'
  // Random hues, controlled value and chroma. A seed specifies a print exactly.
  function palette(seed,brand=false) {
    if(brand) {
      // Trilorah deep green #07271C and yellow #E4D87A with a cool teal wash.
      return {brand:true,paper:[242,237,229],ink:[7,39,28],body:[13,103,95],edge:[104,189,179],
        peak:[228,216,122],haze:[241,227,144],white:[255,251,234],black:[7,39,28]}
    }
    const ws=[255,255,255],bs=[0,0,0]
    const h=(seed*137.507764)%360
    const delta=24*Math.sin(seed*.218)
    const a=(h+99+delta+360)%360
    const accent=(seed%5===0?a:10+26*Math.cos(seed*1.03)+delta*.38)
    const paper=tint([238,231,224],ws,.09)
    const ink=tint(hue(h+delta,.59,.081),bs,.22)
    const body=hue(h,.64,.30)
    const edge=hue(h+delta,.45,.60)
    const peak=hue(accent,.98,.68)
    const haze=hue(accent+delta*.55,.96,.81)
    const white=tint([255,248,235],ws,.35)
    const black=tint([26,23,25],bs,.30)
    return {paper,ink,body,edge,peak,haze,white,black}
  }
  // Precompute the quadratic form of every rotated elliptical stamp.
  function compile(dabs,patches=false) {
    const ellipses=dabs.map(([x,y,sx,sy,angle,gain])=>{
      const r=angle*Math.PI/180, c=Math.cos(r),s=Math.sin(r)
      const u=.5/(sx*sx),v=.5/(sy*sy)
      return [x,y,c*c*u+s*s*v,2*c*s*(u-v),s*s*u+c*c*v,gain]
    })
    return (x,y)=>{
      let sum=0
      for(let i=0;i<ellipses.length;i++){
        const e=ellipses[i],dx=x-e[0],dy=y-e[1]
        const d=dx*dx*e[2]+dx*dy*e[3]+dy*dy*e[4]
        if(d<10) { const value=e[5]*Math.exp(-d); sum=patches?Math.max(value,sum):sum+value }
      }
      return sum
    }
  }
  function random(seed) {
    let s=seed|0
    return () => {s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}
  }
  // Smooth, low-frequency value noise provides a faintly irregular boundary.
  function noise(size,seed) {
    const rng=random(seed),width=Math.ceil(W/size)+2
    const n=Float32Array.from({length:width*(Math.ceil(H/size)+2)},()=>rng()*2-1)
    return (x,y)=>{
      const a=x/size,b=y/size,i=Math.floor(a),j=Math.floor(b),o=j*width+i
      const tx=smooth(0,1,a-i),ty=smooth(0,1,b-j)
      return mix(mix(n[o],n[o+1],tx),mix(n[o+width],n[o+width+1],tx),ty)
    }
  }
  function sample(arr,x,y) {
    const u=Math.max(0,Math.min(nx-1.001,x*.5-.5)),v=Math.max(0,Math.min(ny-1.001,y*.5-.5))
    const i=u|0,j=v|0,o=j*nx+i
    return mix(mix(arr[o],arr[o+1],u-i),mix(arr[o+nx],arr[o+nx+1],u-i),v-j)
  }
  // Integrate the two inks on the same grid used for masks and halftones.
  // Factor the Gaussian into two 1D weights. Scaling by travel distance keeps
  // the pigment load constant as the speed along the Bezier changes.
  function brushField(brush,count) {
    const dark=new Float32Array(nx*ny),warm=new Float32Array(nx*ny)
    const weights=new Float32Array(nx)
    brush(count,(cx,cy,width,ds,ink,accent)=>{
      const norm=ds/(Math.sqrt(2*Math.PI)*width),factor=-.5/(width*width)
      const r=4.5*width
      const x0=Math.max(0,Math.floor((cx-r)/2)),x1=Math.min(nx,Math.ceil((cx+r)/2))
      const y0=Math.max(0,Math.floor((cy-r)/2)),y1=Math.min(ny,Math.ceil((cy+r)/2))
      for(let x=x0;x<x1;x++)weights[x]=norm*Math.exp(factor*(2*x+1-cx)**2)
      for(let y=y0;y<y1;y++){
        const v=Math.exp(factor*(2*y+1-cy)**2)
        for(let x=x0;x<x1;x++){
          const k=y*nx+x,load=v*weights[x]
          dark[k]+=ink*load
          warm[k]+=accent*load
        }
      }
    })
    return (x,y)=>[sample(dark,x,y),sample(warm,x,y)]
  }
  function map(layout,count,p) {
    const stroke=layout.brush ? brushField(layout.brush,count) : layout.fn
    const warp=layout.warp ?? 1
    const groups=(layout.groups||[]).slice(0,count)
    const paint=compile(groups.flatMap(g=>g.ink)), warm=compile(groups.flatMap(g=>g.accent))
    const mass=compile(groups[0]?.ink||[]), region=compile(layout.windows,true)
    const broad=noise(78,195712),medium=noise(37,1171221),fine=noise(14,83182)
    const rgb=new Uint8ClampedArray(nx*ny*3), D=new Float32Array(nx*ny)
    const Y=new Float32Array(nx*ny),patch=new Float32Array(nx*ny)
    let mx=0,my=0,total=0
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
      const x=i*2+1,y=j*2+1,k=j*nx+i
      const a=broad(x,y),b=medium(x,y),c=fine(x,y)
      const u=x+warp*(a*6+b*1.45+c*.63),v=y+warp*(-b*3.8+a*4.1+c*.6)
      const [d,w]=stroke?stroke(u,v,count):[paint(u,v),warm(u,v)]
      const m=stroke?d+.35*w:mass(u,v)
      const body=smooth(.28,1.03,d),deep=smooth(.76,1.95,d)
      const laid=1-Math.exp(-1.74*Math.pow(d,1.2))
      // The muted brand yellow needs more coverage to stay clear over green.
      const light=p.brand ? (1-Math.exp(-2.6*Math.pow(w,1.19)))/(1+.24*d+.56*d*d)
        : (1-Math.exp(-1.8*Math.pow(w,1.25)))/(1+.69*d)
      const hot=smooth(.12,1.35,w)
      D[k]=1-Math.exp(-1.32*(d+.78*w))
      patch[k]=sat(region(x,y)*.97)
      const weight=m*m/(1+w)
      total+=weight;mx+=x*weight;my+=y*weight
      for(let t=0;t<3;t++) {
        let cold=mix(mix(p.edge[t],p.body[t],body),p.ink[t],deep)
        let value=mix(p.paper[t],cold,laid)
        value=mix(value,mix(p.haze[t],p.peak[t],hot),light)
        rgb[3*k+t]=value
      }
      // Perceived brightness of the clean colour, before fine texture or light.
      Y[k]=(.2126*rgb[3*k]+.7152*rgb[3*k+1]+.0722*rgb[3*k+2])/255
    }
    return {D,Y,patch,rgb,centre:[mx/total,my/total],palette:p,
      at:(x,y)=>({density:sample(D,x,y),luma:sample(Y,x,y),window:sample(patch,x,y)})}
  }
  // Luminance masks are complements. An individual hairline can be ink on
  // the paper and light on the pigment without cutting the vector into pieces.
  function masks(data,makeCanvas) {
    const c=makeCanvas(nx,ny),ctx=c.getContext('2d'),pixels=ctx.createImageData(nx,ny)
    const image=pixels.data
    return [false,true].map(negative=>{
      for(let k=0;k<nx*ny;k++){
        const darkInk=smooth(.38,.695,data.Y[k])
        const value=Math.round(255*(negative?1-darkInk:darkInk))
        image[k*4]=image[k*4+1]=image[k*4+2]=value
        image[k*4+3]=255
      }
      ctx.putImageData(pixels,0,0)
      return c.toDataURL('image/png')
    })
  }
  // The texture is a separate final pass on the colour plate. A fixed grain
  // seed means changing the palette never shuffles the paper pattern.
  function pigment(data,texture,scale,makeCanvas) {
    const small=makeCanvas(nx,ny),sc=small.getContext('2d')
    const base=sc.createImageData(nx,ny)
    for(let k=0;k<nx*ny;k++){
      base.data[k*4]=data.rgb[k*3];base.data[k*4+1]=data.rgb[k*3+1]
      base.data[k*4+2]=data.rgb[k*3+2];base.data[k*4+3]=255
    }
    sc.putImageData(base,0,0)
    const w=W*scale,h=H*scale,canvas=makeCanvas(w,h),ctx=canvas.getContext('2d')
    ctx.drawImage(small,0,0,w,h)
    if(texture!=='clean'){
      const img=ctx.getImageData(0,0,w,h),pixels=img.data
      const rng=random(1218734),grain=noise(2.25,38152),fleck=noise(6.1,78391),cloud=noise(46,59013)
      const rough=texture==='grain'?1.15:.66
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const o=4*(j*w+i),x=i/scale,y=j/scale
        const d=data.D[(y*.5|0)*nx+(x*.5|0)]
        const paper=grain(x,y)*3.3+fleck(x,y)*2.2+cloud(x,y)*1.45
        const film=(rng()+rng()+rng()-1.5)*(10.3+d*23.4)*Math.sqrt(scale)
        const value=(paper+film)*rough
        pixels[o]+=value;pixels[o+1]+=value;pixels[o+2]+=value
      }
      ctx.putImageData(img,0,0)
    }
    return canvas.toDataURL('image/png')
  }
  // Regular grid, variable radius. Windows reserve quiet areas inside the
  // gradient. The signal stays continuous, even when the mark shape changes.
  function screen(data,kind,pitch=6.6) {
    if(kind==='none') return ''
    const bins=new Map(),diamond=kind==='diamonds',offset=kind==='staggered'
    const px=v=>+v.toFixed(2)
    for(let row=0;row*pitch<H;row++){
      const y=row*pitch+pitch/2,shift=offset&&row%2?pitch/2:0
      for(let col=0;col*pitch<W;col++){
        const x=col*pitch+pitch/2+shift
        const {density:d,luma:l,window:m}=data.at(x,y)
        if(d<.018||m<.09)continue
        const band=smooth(.025,.59,d)*(1-.88*smooth(.59,.956,d))
        const signal=band*smooth(.18,1,m)
        if(signal<.023)continue
        const size=Math.pow(signal,.61)
        const r=px(pitch*(.042+.302*size)*(diamond?1.23:1))
        // Quantisation only batches the SVG paths by opacity for smaller files.
        const contrast=(.45+.55*smooth(.04,.27,Math.abs(l-.53)))*(.62+.38*(1-smooth(.35,.65,l)))
        const opacity=Math.round((.09+.63*size)*contrast*24)/24
        const key=px(opacity)
        let path=diamond?`M${px(x)} ${px(y-r)}l${r} ${r} -${r} ${r} -${r} -${r}Z`
          :`M${px(x-r)} ${px(y)}a${r} ${r} 0 1 0 ${px(2*r)} 0a${r} ${r} 0 1 0 -${px(2*r)} 0Z`
        bins.set(key,(bins.get(key)||'')+path)
      }
    }
    return '<g fill="currentColor" stroke="none">'+Array.from(bins,([a,d])=>`<path opacity="${a}" d="${d}"/>`).join('')+'</g>'
  }
  return {W,H,palette,map,masks,pigment,screen,css,tint}
}

export const Field = makeField(720,900)
export const LandscapeField = makeField(900,720)
