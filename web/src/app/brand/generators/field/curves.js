// Paint round, overlapping washes along a continuous cubic path. Measuring
// brush width perpendicular to travel keeps the turns as soft as the stems.
// Each row after the starting point is one cubic segment (two handles, end).
const bell = x => Math.exp(-.5*x*x)
const ease = t => {
  t = Math.max(0, Math.min(1, t))
  return t*t*(3-2*t)
}

function curve(points, paint) {
  function create(dx=0, dy=0, spread=1, width=1, bend=0) {
    return {
      brush(passes, stamp) {
        const point = (p,t) => {
          const a=1-t, b=a*a*a, c=3*a*a*t, d=3*a*t*t, e=t*t*t
          const x=p[0]*b+p[2]*c+p[4]*d+p[6]*e
          const y=p[1]*b+p[3]*c+p[5]*d+p[7]*e
          return [360+(x-360)*spread+dx+bend*Math.sin(y/116), y+dy]
        }
        for(let i=0;i<points.length-1;i++){
          const p=[...points[i].slice(-2),...points[i+1]]
          let [x0,y0]=point(p,0)
          for(let j=1;j<=96;j++){
            const [x,y]=point(p,j/96)
            const ds=Math.hypot(x-x0,y-y0)
            const cx=(x+x0)/2, cy=(y+y0)/2
            const wash=(offset,sigma,ink,warm) => stamp(cx+offset,cy,sigma*width,ds,ink,warm)
            paint(cy-dy,passes,wash)
            x0=x; y0=y
          }
        }
      },
      warp:.12,
    }
  }
  return {
    ...create(),
    vary:random=>create(10*random(),10*random(),1+.073*random(),1+.065*random(),8*random()),
  }
}

// Shift has two broad opposing bends. At each turn the incoming and outgoing
// handles share a vertical tangent. The pigments cross on the long diagonal.
const shift = curve([
  [314,4],
  [284,150,491,172,491,311],
  [491,450,224,450,224,589],
  [224,728,470,719,451,888],
], (y,passes,wash) => {
  const fade=ease((y+15)/234)*ease((892-y)/192)
  const ink=fade*(1.38*bell((y-290)/123)+.78*bell((y-753)/74))
  const yellow=fade*2.12*bell((y-554)/115)
  const w=45+12*bell((y-140)/104)+8*bell((y-585)/93)
  wash(0,w,ink,yellow)
  if(passes===3) wash(-18,w*.56,.35*ink,.29*yellow)
})

const fold = curve([
  [292,-265],
  [310,-94,220,24,220,165],
  [220,349,488,345,488,505],
  [488,665,239,649,239,832],
], (y,passes,wash) => {
  const fade=ease((834-y)/175)
  const ink=fade*1.55*bell((y-529)/126)
  const yellow=fade*(1.87*bell((y-161)/202)+.85*bell((y-746)/81))
  wash(-22,58+37*ease((450-y)/265),ink*.72,yellow)
  wash(12,43,ink*.43,0)
  if(passes===3) wash(20,32,ink*.55,.1*yellow)
})

const smoke = curve([
  [381,-195],
  [348,-64,412,37,412,125],
  [412,231,269,234,269,332],
  [269,430,412,439,412,543],
  [412,635,310,647,310,737],
  [310,810,368,841,367,923],
], (y,passes,wash) => {
  const fade=ease((915-y)/206)
  const width=21+50*ease((831-y)/924)
  const ink=fade*(.67+1.00*ease((797-y)/771))
  const yellow=fade*(.3+.61*bell((y-460)/213))
  wash(0,width,ink,yellow*.08)
  wash(107,83,0,yellow)
  if(passes===3) wash(-12,width*.55,.34*ink,0)
})

export const Curves = {shift,fold,smoke}
