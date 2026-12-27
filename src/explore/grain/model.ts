import type {FeatureCollection, MultiPolygon, Polygon, Position} from 'geojson'
import figures from '../../../data/reading/explore/grain-stats.json' with {type:'json'}

export const metrics = [
  {id:'output',name:'总产量',index:1,stops:[500,1500,3000,5000]},
  {id:'area',name:'播种面积',index:0,stops:[1000,3000,6000,9000]},
  {id:'yield',name:'单产',index:2,stops:[4000,5000,6000,7000]},
] as const
export type Metric = typeof metrics[number]
export const colors = ['#f8e7bc','#e8c474','#a2b473','#469080','#105e59']
export const units = figures.units
export type Region = {id:string;name:string;values:number[]}
export type Year = {year:number;national:Record<string,number[]>;regions:Record<string,Region>}
export const years:Year[] = figures.records
export const lastYear = years[years.length-1]
export type Provinces = FeatureCollection<Polygon|MultiPolygon,{id:string;center:Position;name:string}>

export function choose(params: URLSearchParams){
  const record=years.find(r=>String(r.year)===params.get('year'))||lastYear
  const metric=metrics.find(item=>item.id===params.get('metric'))||metrics[0]
  const entries=Object.values(record.regions)
  const find=(id:string|null)=>entries.find(r=>r.id===id)
  const a=find(params.get('a'))||find('heilongjiang')!
  const requested=find(params.get('b'))
  const b=requested&&requested!==a?requested:find(a.id==='xinjiang'?'heilongjiang':'xinjiang')!
  const pick=params.get('pick')==='a'?'a':'b'
  const same=params.get('same')==='1'
  const season=params.get('crop')==='season'
  return {record,metric,a,b,pick,same,season,entries} as const
}

export function pickRegion(a: Region,b: Region,pick:'a'|'b',id:string){
  const flip=pick==='a'?'b':'a'
  // Clicking the other selection exchanges the two pins without losing a place.
  if((pick==='a'?b:a).id===id) return {a:b.id,b:a.id,pick:flip}
  return {a:pick==='a'?id:a.id,b:pick==='b'?id:b.id,pick:flip}
}

export function shade(value:number,metric:Metric){
  return colors[metric.stops.filter(stop=>value>=stop).length]
}

export function harvest(record:Year,season:boolean) {
  const total=(name:string)=>record.national[name][1]
  const other=total('谷物')-total('稻谷')-total('小麦')-total('玉米')
  return (season?['夏粮','早稻','秋粮']:['稻谷','小麦','玉米','其他谷物','豆类','薯类']).map(name=>{
    const value=name==='其他谷物'?Number(other.toFixed(1)):total(name)
    return {name,value,share:value/total('全年粮食')}
  })
}

export function fieldSize(region: Region,other: Region,same:boolean){
  const [area,amount,rate]=region.values
  return {
    width:same?1:area/Math.max(area,other.values[0]),
    height:rate/Math.max(rate,other.values[2]),
    // At 100 hectares, kg/ha × 100 ha ÷ 1000 kg/t yields tonnes.
    amount:same?rate/10:amount,
  }
}

// Spherical Albers equal-area, central meridian 105° E, standard parallels
// 25° N and 47° N. Both the directory preview and the map use these paths.
const rad=Math.PI/180
const n=(Math.sin(25*rad)+Math.sin(47*rad))/2
const c=Math.cos(25*rad)**2+2*n*Math.sin(25*rad)
export function project([longitude,latitude]:Position){
  const theta=n*(longitude-105)*rad
  const rho=Math.sqrt(c-2*n*Math.sin(latitude*rad))/n
  return [rho*Math.sin(theta),rho*Math.cos(theta)]
}
export const width=800,height=650
export function drawProvinces(data:Provinces){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  const shapes=data.features.map(({geometry,properties})=>{
    const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
    const rings=polygons.flatMap(p=>p.map(r=>r.map(pt=>{
      const [x,y]=project(pt)
      left=Math.min(left,x);top=Math.min(top,y)
      right=Math.max(right,x);bottom=Math.max(bottom,y)
      return [x,y]
    })))
    return {...properties,rings}
  })
  const scale=Math.min((width-38)/(right-left),(height-38)/(bottom-top))
  const x0=(width-(left+right)*scale)/2,y0=(height-(top+bottom)*scale)/2
  const screen=([x,y]:number[])=>[x0+x*scale,y0+y*scale]
  return shapes.map(({rings,center,id,name})=>{
    const d=rings.map(ring=>'M'+ring.map(point=>screen(point).map(v=>v.toFixed(2)).join(',')).join('L')+'Z').join('')
    const [x,y]=screen(project(center))
    return {id,name,d,x,y}
  })
}
