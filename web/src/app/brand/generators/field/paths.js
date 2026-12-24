import { arc, circle, curve, draft, line, pen, pin, stations } from './drafting.js'

// Separate stations for the two sides of a loop or two independent traces.
const split = (a,b,left,right) => (end,i) => end ? b.at(right[i]) : a.at(left[i])
const field = { follow:1 }
const layered = { layered:true }
const orbit=arc(274,94,-21,0,360)
const outer=circle(243,-102,29)
const inner=circle(192,151,276)
const bow=curve([-291,65],[-103,-121],[89,-80],[291,30])
const upper=circle(128,180,540,0,-160)
const lower=circle(128,0,360,0,160)
const crossing=arc(275,86,34,120,355)
const transit=arc(276,97,-20,-112,58)
const sweep=curve([-277,63],[-230,-142],[-48,-227],[103,-149],[262,75],[191,201])
const meridian=arc(116,263,18,-54,251)
const canopy=circle(241,172,368)
const chord=line([-267,127],[267,-127])
const moon=circle(213,-25,205)
const rise=curve([-282,156],[10,156],[-10,-156],[282,-156])
const lid=curve([-255,0],[-135,-151],[135,-151],[255,0])
const base=curve([-255,0],[-135,151],[135,151],[255,0])

// A family of longer, flowing paths. All multi-segment curves meet on a
// common tangent, even on the tight return of the loop and the hairpin.
const wave=curve([-282,-16],[-175,-118],[-101,-140],[9,-75],[163,59],[282,39])
const under=curve([-282,-16],[-175,-62],[-101,-63],[9,-15],[163,72],[282,39])
const far=arc(252,147,-33,0,360)
const near=arc(215,96,-33,58,278,3,0)
const loop=curve([-267,126],[-33,126],[159,-7],[98,-134],[-159,-143],[-127,-24],[124,156],[278,64])
const drop=curve([0,275],[-4,145],[-174,41],[-174,-87],[-99,-258],[0,-258],[174,-215],[174,-87],[4,145],[0,275])
const bend=curve([-72,-293],[171,-251],[194,-100],[0,0],[-171,251],[72,293])
const eclipse=circle(183,0,360,-45,0)
// Intersections are shared exactly, so the rear disk disappears at the rim.
const cut=Math.acos((135**2+129**2-183**2)/(2*135*129))*180/Math.PI
const back=circle(129,180+cut,540-cut,90,0)
const lobe=sign=>curve([0,0],[92*sign,-77],[137*sign,-105],[183*sign,-105],
  [266*sign,-58],[266*sign,0],[229*sign,105],[183*sign,105],[92*sign,77],[0,0])
const eight=lobe(1), eightLeft=lobe(-1)
const catenary=curve([-262,-152],[-120,242],[120,242],[262,-152])
const eclipseLine=circle(201,187,353,0,63)
const horizon=curve([-284,76],[-135,34],[126,34],[284,76])
const equator=arc(223,223,0,0,360)
const longitude=arc(96,223,0,-90,90)
const polar=arc(49,223,0,90,270)
const flyby=curve([-262,181],[-40,107],[236,-27],[236,-145],[165,-223],[124,-165],[105,22],[152,169])

// A spiral laid out by radius and angle. Cubic segments use the analytic
// tangent in both directions. Symbol locations use those same angles.
function spiral() {
  const start=-1.24, span=3.28*Math.PI, segments=32, step=span/segments
  function at(t,offset=0) {
    const a=start+span*t,r=24+226*t,c=Math.cos(a),s=Math.sin(a)
    return [r*c+offset*(226/span*c-r*s),r*s+offset*(226/span*s+r*c)]
  }
  const segment=(i,offset=0)=>at(i/segments,offset).map(v=>+v.toFixed(3)).join(' ')
  let d='M'+segment(0)
  for(let i=0;i<segments;i++)d+='C'+segment(i,step/3)+' '+segment(i+1,-step/3)+' '+segment(i+1)
  return {d,at}
}
const coil=spiral()

export const paths = [
  draft('B1','Inclined orbit',[
    pen(orbit),pen(arc(286,106,-21,211,282),'dots',.8),pin(orbit.at(.5)),pin(orbit.at(0),true),
  ],stations(orbit,[.5,.355,.625,.69],[0,.855,.125,.19]),field),

  draft('B2','Open arcs',[
    pen(outer),pen(inner,'hair'),pen(circle(192,291,357),'dots',.7),
    pin(outer.at(0)),pin(inner.at(1),true),
  ],split(inner,outer,[0,.27,.54,.76],[1,.81,.6,.36]),{follow:.5,layered:true}),

  draft('B3','Low bow',[
    pen(bow),pin(bow.at(0)),pin(bow.at(1),true),
  ],stations(bow)),

  draft('B4','Twin circles',[
    pen(upper),pen(lower,'dots',.93),pin(upper.at(.7)),pin(lower.at(.7)),
  ],split(upper,lower,[0,.12,.9,.35],[0,.12,.9,.35]),layered),

  draft('B5','Transit',[
    pen(crossing),pen(transit,'main',.86),pin(crossing.at(0)),pin(transit.at(1)),
  ],split(crossing,transit,[.105,1,.255,.4],[.766,0,.578,.289]),{...field,...layered}),

  draft('B6','Sweep',[
    pen(sweep),pin(sweep.at(0)),pin(sweep.at(1)),
  ],stations(sweep)),

  draft('B7','Meridian',[
    pen(meridian),pin(meridian.at(0),true),pin(meridian.at(1)),
  ],stations(meridian,[1,.89,.75,.65],[0,.1,.24,.35]),field),

  draft('B8','Canopy',[
    pen(canopy),pin(canopy.at(0)),pin(canopy.at(1)),
    pen(circle(252,230,296),'dots',.72),
  ],stations(canopy),{avoid:['C14']}),

  draft('B9','Chord',[
    pen(chord),pin(chord.at(0)),pin(chord.at(1),true),
    pen(curve(chord.at(.12),[-31,-60],[43,-101],chord.at(.88)),'hair',.86),
  ],stations(chord),{avoid:['C7']}),

  draft('B10','Crescent',[
    pen(moon),pen(circle(236,60,169),'dots',.8),pin(moon.at(0)),pin(moon.at(1),true),
  ],stations(moon,[1,.83,.67,.9],[0,.17,.33,.1]),{avoid:['C17']}),

  draft('B11','Ascent',[
    pen(rise),pin(rise.at(0)),pin(rise.at(1)),
  ],stations(rise)),

  draft('B12','Lens',[
    pen(lid),pen(base,'hair',.86),
  ],split(lid,base,[0,.18,.29,.44],[1,.82,.71,.56]),layered),

  draft('B13','Tidal bands',[
    pen(wave),pen(under,'hair',.81),pin(wave.at(0)),pin(wave.at(1)),
  ],split(wave,under,[0,.17,.26,.4],[1,.82,.68,.58]),layered),

  draft('B14','Precession',[
    pen(far),pen(near,'hair',.74),pin(near.at(0)),pin(far.at(.64)),
  ],split(far,near,[.52,.66,.79,.86],[0,.21,.38,.63]),{...field,...layered}),

  draft('B15','Overpass',[
    pen(loop),pin(loop.at(0),true),pin(loop.at(1)),
  ],stations(loop,[0,.12,.22,.31],[1,.88,.74,.59]),field),

  draft('B16','Drop',[
    pen(drop),pin(drop.at(0)),pin(drop.at(.5),true),
  ],stations(drop,[.1,.21,.28,.43],[.9,.79,.66,.59]),field),

  draft('B17','River',[
    pen(bend),pin(bend.at(0)),pin(bend.at(1),true),
  ],stations(bend,[.92,.82,.74,.65],[.08,.18,.26,.35]),{...field,avoid:['C5']}),

  draft('B18','Eclipse',[
    pen(eclipse),pen(back,'main',.81),pin(back.at(0)),pin(back.at(1)),
  ],split(eclipse,back,[.5,.31,.62,.76],[.5,.21,.79,.38]),layered),

  draft('B19','Infinity',[
    pen(eight),pen(eightLeft),
  ],split(eightLeft,eight,[.5,.22,.78,.33],[.5,.78,.22,.33]),layered),

  draft('B20','Suspension',[
    pen(catenary),pin(catenary.at(0),true),pin(catenary.at(1),true),
    pen(curve([-125,115],[-48,173],[48,173],[125,115]),'dots',.75),
  ],stations(catenary),{avoid:['C17']}),

  draft('B21','Spiral',[
    pen(coil),pin(coil.at(0)),pin(coil.at(1),true),
  ],stations(coil,[1,.45,.36,.88],[.79,.06,.72,.55]),{...field,...layered}),

  draft('B22','Dawn',[
    pen(eclipseLine),pen(horizon,'hair'),pin(eclipseLine.at(.5)),pin(horizon.at(0)),pin(horizon.at(1)),
  ],split(eclipseLine,horizon,[0,.13,.28,.48],[1,.87,.73,.63]),{...layered,avoid:['C12']}),

  draft('B23','Longitude',[
    pen(equator),pen(longitude,'hair',.86),pen(polar,'dots',.7),
    pin(longitude.at(0)),pin(longitude.at(1)),
  ],split(equator,longitude,[.5,.32,.68,.58],[.34,.59,.75,.17]),layered),

  draft('B24','Flyby',[
    pen(flyby),pin(flyby.at(0)),pin(flyby.at(1),true),
  ],stations(flyby,[0,.11,.2,.29],[1,.8,.69,.56]),field),
]

