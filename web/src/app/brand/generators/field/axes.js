import { arc, circle, draft, line, pen, pin, stations, ticks } from './drafting.js'

const rule=(a,b,style='main',alpha=1)=>pen(line(a,b),style,alpha)
const graduations=(a,b,n,len,step=4)=>ticks(line(a,b),n,len,step,true)
const both=(a,b)=>(end,i)=>(end?b:a).at([1,.83,.65,.42][i])
const straight=(a,b)=>stations(line(a,b))
const quiet={quiet:true}

const quarter=circle(221,180,270)
const incline=line([-255,147],[255,-147])
const equator=arc(251,64,0,0,360)
const sector=circle(226,-63,-6)
const bearing=line([0,0],sector.at(.72))
const angle=circle(210,180,360)
const pendulum=circle(249,48,132,0,-147)
const weight=line([0,-147],pendulum.at(.76))
const crossing=line([-224,-166],[224,166])
const cutaway=circle(135,0,360)

// Open up the gaps at thumbnail size, keeping the centre of each drawing fixed.
function offsetRuler(dx) {
  return [
    rule([-dx,-245],[-dx,85]),rule([dx,-85],[dx,245]),rule([-dx,0],[dx,0],'hair'),
    ticks(line([-dx,-183],[-dx,-15]),12,13,3),ticks(line([dx,183],[dx,15]),12,13,3),
    pin([-dx,-245],true),pin([dx,245],true),
  ]
}
function waterline(step) {
  const y=16.5-1.5*step
  return [
    rule([-289,y],[289,y]),rule([-255,y+step],[255,y+step],'hair',.78),
    rule([-208,y+2*step],[208,y+2*step],'fine',.67),rule([-148,y+3*step],[148,y+3*step],'dots',.77),
    pin([-289,y]),pin([289,y]),
  ]
}

// A quiet instrument can accompany any path. Scales, brackets and multiple
// rings get paired with simpler paths when shuffling a complete print.
export const axes = [
  draft('C1','Spine',[
    rule([0,-276],[0,-9]),rule([0,9],[0,214]),rule([0,221],[0,276],'dots'),
    pin([0,-276]),pin([0,0],true),pin([0,276]),
  ],straight([0,-276],[0,276]),quiet),

  draft('C2','Survey',[
    rule([-281,0],[281,0]),rule([0,-242],[0,242],'hair'),
    graduations([-200,0],[-40,0],8,12),graduations([40,0],[200,0],8,12),
    pin([-281,0]),pin([281,0]),pin([0,-242]),pin([0,242]),
  ],straight([-281,0],[281,0])),

  draft('C3','Soundings',[
    rule([-290,0],[290,0]),pin([-290,0]),pin([290,0]),
    graduations([-96,0],[96,0],12,15,3),
  ],straight([-290,0],[290,0]),quiet),

  draft('C4','Quadrant',[
    rule([-249,0],[0,0]),rule([0,0],[0,-249]),pen(quarter,'hair'),
    ticks(quarter,24,13),rule([0,0],quarter.at(.5),'dots',.7),pin([0,0]),
  ],stations(quarter)),

  draft('C5','Offset ruler',offsetRuler(20),
    both(line([-20,85],[-20,-245]),line([20,-85],[20,245])),{miniature:offsetRuler(46)}),

  draft('C6','Dot axis',[
    rule([-259,0],[-25,0],'dots'),rule([25,0],[259,0],'dots'),
    rule([0,-230],[0,-22],'dots'),rule([0,22],[0,230],'dots'),
    pin([-259,0]),pin([259,0]),pin([0,-230]),pin([0,230]),
  ],straight([-259,0],[259,0]),quiet),

  draft('C7','Traverse',[
    pen(incline),ticks(incline,32,14,4,true),pin(incline.at(0)),pin(incline.at(1)),
  ],stations(incline),quiet),

  draft('C8','Equator',[
    pen(equator,'hair'),rule([-271,0],[271,0],'dots',.84),
    rule([0,-175],[0,175]),pin([0,-175]),pin([0,175]),
  ],stations(equator,[.5,.39,.62,.73],[0,.89,.12,.23])),

  draft('C9','Polar dial',[
    pen(cutaway,'hair'),pen(circle(158,-65,75),'dots'),pen(circle(158,115,230),'dots'),
    rule([0,-226],[0,226]),rule([-179,0],[-112,0]),rule([112,0],[179,0]),
    pin([0,-226]),pin([0,226]),pin([0,0],true),
  ],straight([0,-226],[0,226])),

  draft('C10','Calipers',[
    rule([-243,0],[243,0]),rule([-225,-74],[-225,74]),rule([225,-74],[225,74]),
    rule([-207,-25],[-207,25],'hair'),rule([207,-25],[207,25],'hair'),
    graduations([-60,0],[60,0],8,12),pin([-225,0]),pin([225,0]),
  ],straight([-225,0],[225,0]),quiet),

  draft('C11','Bearing',[
    rule([-198,0],[277,0]),pen(bearing),pen(sector,'hair'),ticks(sector,20,13,4),
    pin([0,0],true),pin(bearing.at(1)),pin([-198,0]),
  ],both(line([0,0],[-198,0]),bearing)),

  draft('C12','Waterline',waterline(11),straight([-289,0],[289,0]),
    {...quiet,miniature:waterline(57)}),

  draft('C13','Brackets',[
    rule([-215,-114],[-215,114]),rule([-215,-114],[-144,-114]),rule([-215,114],[-144,114]),
    rule([215,-114],[215,114]),rule([215,-114],[144,-114]),rule([215,114],[144,114]),
    rule([-215,0],[215,0],'dots',.77),rule([0,-16],[0,16]),
  ],straight([-215,0],[215,0])),

  draft('C14','Protractor',[
    rule([-258,0],[258,0]),pen(angle,'hair'),ticks(angle,36,16,3),
    rule([0,-210],[0,-155]),rule([0,-13],[0,13]),pin([-258,0]),pin([258,0]),
  ],stations(angle)),

  draft('C15','Plumb',[
    rule([-199,-100],[199,-100]),rule([0,-100],[0,240]),
    rule([0,-100],[0,-207],'dots'),pin([0,-100]),pin([0,240],true),
    graduations([-72,-100],[72,-100],12,11,3),
  ],straight([0,-100],[0,240]),quiet),

  draft('C16','Triangulation',[
    pen(crossing),rule([-167,123.76],[167,-123.76],'dots'),
    pin(crossing.at(0)),pin(crossing.at(1)),pin([0,0],true),
    ticks(line([-112,-83],[112,83]),12,13,3,true),
  ],stations(crossing)),

  draft('C17','Pendulum',[
    pen(pendulum),pen(weight),rule([0,-147],[0,130],'dots',.87),
    ticks(pendulum,24,12,4),pin([0,-147]),pin(weight.at(1),true),
  ],stations(pendulum)),

  draft('C18','Baseline',[
    rule([-277,0],[-36,0]),rule([36,0],[277,0]),rule([-32,0],[32,0],'dots'),
    rule([-143,-58],[-143,58],'hair'),rule([143,-58],[143,58],'hair'),
    pin([-277,0],true),pin([277,0],true),
  ],straight([-277,0],[277,0]),quiet),
]

