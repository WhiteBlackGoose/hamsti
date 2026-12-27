// Regenerate with node deploy/make-map.js. Natural Earth data is public domain.
// https://www.naturalearthdata.com/about/terms-of-use/
import {writeFileSync} from 'node:fs'

const url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson'
const response=await fetch(url)
if(!response.ok)throw Error('Map download failed: '+response.status)
const {features}=await response.json()
const round=n=>Math.round(n*100)/100
// Plate carrée, in degrees. Keep the source's country label anchors and priority.
const countries=features.map(({geometry:{type,coordinates},properties:p})=>{
  const rings=type==='Polygon'?coordinates:coordinates.flat()
  const path=rings.map(ring=>'M'+ring.map(([x,y])=>round(x)+','+round(-y)).join(' ')+'Z').join('')
  return {name:p.NAME,rank:p.LABELRANK,x:round(p.LABEL_X),y:round(-p.LABEL_Y),path}
}).sort((a,b)=>a.rank-b.rank)
writeFileSync(new URL('../admin/world.json',import.meta.url), '[\n'+countries.map(c=>JSON.stringify(c)).join(',\n')+'\n]\n')
