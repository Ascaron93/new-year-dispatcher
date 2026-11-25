import { readFileSync, writeFileSync } from 'node:fs'

const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/generate-map.mjs ne_110m_admin_0_countries.geojson')
const {features} = JSON.parse(readFileSync(input,'utf8'))
const ids = {'North America':'na','South America':'sa',Europe:'eu',Africa:'af',Asia:'as',Oceania:'oc'}
const byRegion = {na:[],sa:[],eu:[],af:[],as:[],oc:[]}
const border = 60

function clipAtUrals(ring,side) {
  const result = []
  const inside = ([lon])=>side==='eu' ? lon>=0&&lon<=border : lon<0||lon>=border
  for (let i=1;i<ring.length;i++) {
    const a=ring[i-1], b=ring[i]
    if (inside(a)!==inside(b)) {
      const lat=a[1]+(b[1]-a[1])*(border-a[0])/(b[0]-a[0])
      result.push([border,lat])
    }
    if (inside(b)) result.push(b)
  }
  if (result.length) result.push(result[0])
  return result
}

function writePolygon(polygon,group) {
  const outline = polygon[0]
  if (!outline || outline.length<4) return
  const area = Math.abs(outline.reduce((sum,[x,y],i,ring) => {
    const [x2,y2] = ring[(i+1)%ring.length]
    return sum+x*y2-y*x2
  },0))
  if (area < .55) return
  byRegion[group].push(polygon.filter(ring=>ring.length>=4).map(ring => ring.map(([lon,lat],i) => {
    const x = 12 + (lon + 180) * 2.52
    const y = 24 + (85 - lat) * 2.49
    return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
  }).join('')+'Z').join(''))
}
for (const {properties,geometry} of features) {
  const group = ids[properties.CONTINENT]
  if (!group) continue
  const polygons = geometry.type==='Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const polygon of polygons) {
    if (properties.ADM0_A3 === 'RUS') {
      for (const side of ['eu','as']) writePolygon(polygon.map(ring=>clipAtUrals(ring,side)),side)
    } else writePolygon(polygon,group)
  }
}
writeFileSync(new URL('../src/components/continents.json',import.meta.url),JSON.stringify(byRegion)+'\n')
