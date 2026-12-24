// Compose the wide print from the *same* varied drawing, before sampling
// pigment. Each frame moves the pigment and its halftone windows together.
// A frame maps a portrait landmark to its landscape counterpart.
function frame(x0,y0,x1,y1,turn=0,sx=1,sy=sx) {
  const angle=turn*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle)
  function point(x,y) {
    const u=(x-x0)*sx,v=(y-y0)*sy
    return [x1+c*u-s*v,y1+s*u+c*v]
  }
  function dab([x,y,w,h,a,k]) {
    return [...point(x,y),w*sx,h*sy,a+turn,k]
  }
  // Procedural fields are evaluated at the inverse coordinate. Their
  // texture, masks and SVG dots are then generated on the new pixel grid.
  function sample(fn) {
    return (x,y,n) => {
      const u=x-x1,v=y-y1
      return fn(x0+(c*u+s*v)/sx,y0+(c*v-s*u)/sy,n)
    }
  }
  return {point,dab,sample}
}

// Index each window by the formation it follows. Keep small satellites
// distinct from the main wash, even when the third pass is switched off.
const formations = {
  drift: {
    axis:[498,393],
    frames:[
      frame(389,539,539,391,10,1.08),
      frame(357,177,238,168,-15,1.13),
      frame(145,685,170,498,-8,1.07),
    ],
    windows:[0,0,0,2,1,0],
  },
  tide: {
    axis:[450,507],
    frames:[
      frame(360,656,450,507,0,1.25,1),
      frame(365,230,339,181,-8),
      frame(547,325,660,251,9),
    ],
    windows:[0,0,0,1,1,2],
  },
  poles: {
    axis:[456,360],
    frames:[
      frame(326,627,638,386,-76),
      frame(357,247,255,317,-76),
      frame(555,351,404,153,-65),
    ],
    windows:[1,1,0,0,2],
  },
  plume: {
    axis:[513,305],
    frames:[
      frame(360,450,466,340,23,.93),
      frame(360,450,466,340,23,.93),
      frame(564,152,781,161,15),
    ],
    windows:[0,0,1,2,0],
  },
}

// Keep the leading edge of Flow on the left, keep Radiance off-centre
// and give Cycle a little extra paper above and below its circular centre.
const fields = {
  flow:     {axis:[450,360], frame:frame(0,449,0,352,0,1.245,.89)},
  radiance: {axis:[520,354], frame:frame(433,444,540,350,0,1.1,1)},
  spiral:   {axis:[446,363], frame:frame(371,447,444,358,-16,.97)},
}

// Shift travels from the dark bend into yellow. Balance and Echo enter
// from the left bleed. Move the brush centres, preserving round brushes
// and the smooth handles on both sides of each turn.
const ribbons = {
  shift: {axis:[442,361], frame:frame(360,450,449,360,-94), width:1.06},
  fold:  {axis:[456,348], frame:frame(360,450,466,353,-84), width:1.03},
  smoke: {axis:[456,364], frame:frame(360,450,444,380,-98), width:1.08},
}

export function landscape(key,source) {
  const spec=formations[key] ?? fields[key] ?? ribbons[key]
  const [axisX,axisY]=spec.axis
  const layout={...source,axisX,axisY}
  if(source.groups) {
    layout.groups=source.groups.map(({ink,accent},i)=>{
      const {dab}=spec.frames[i]
      return {ink:ink.map(dab),accent:accent.map(dab)}
    })
    layout.windows=source.windows.map((w,i)=>spec.frames[spec.windows[i]].dab(w))
  } else {
    layout.windows=source.windows.map(spec.frame.dab)
    if(source.brush) {
      layout.brush=(passes,stamp)=>source.brush(passes,(x,y,width,ds,ink,warm)=>{
        const [u,v]=spec.frame.point(x,y)
        stamp(u,v,width*spec.width,ds,ink,warm)
      })
    } else {
      layout.fn=spec.frame.sample(source.fn)
    }
  }
  return layout
}
