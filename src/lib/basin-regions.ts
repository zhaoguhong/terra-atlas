import type {FeatureCollection,Geometry} from 'geojson'
import type {GeoProperties} from '../types'
import type {Bounds} from './geo'

type Collection = FeatureCollection<Geometry, GeoProperties>
interface BasinRow {properties:GeoProperties; geometryType:string; region:string; boxes:Bounds[]}
interface BasinIndex {regions: Record<string,string>; features:BasinRow[]}

// MapLibre bounds may refer to any wrapped copy or cover more than one world.
export function intersectsBasinBox([w,s,e,n]:Bounds, [west,south,east,north]:Bounds) {
  if (n < south || s > north) return false
  const right=e<w?e+360*Math.ceil((w-e)/360):e
  return Math.ceil((w-east)/360) <= Math.floor((right-west)/360)
}

export function createBasinRegions(read: (path:string)=>Promise<unknown>, regional:boolean) {
  let index:BasinIndex|undefined, indexRequest:Promise<BasinIndex>|undefined
  const order=new Map<string,number>()
  let catalog:GeoProperties[]=[]
  const regions = new Map<string,Collection>(), pending = new Map<string,Promise<void>>()
  let merged:Collection = {type:'FeatureCollection',features:[]}, dirty=false
  function readRegion(key:string, path:string) {
    if (regions.has(key)) return Promise.resolve()
    let request = pending.get(key)
    if (!request) {
      request = read(path).then(value=>{
        const data = value as Collection
        if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Invalid BasinATLAS region')
        regions.set(key,data); dirty=true
      }).finally(()=>pending.delete(key))
      pending.set(key,request)
    }
    return request
  }
  function getIndex() {
    indexRequest ??= read('basins/index.json.gz').then(value=>{
      const data=value as BasinIndex
      if (!data.regions || !Array.isArray(data.features)) throw new Error('Invalid BasinATLAS index')
      catalog=data.features.map((row,i)=>{
        order.set(row.properties.id,i)
        return {...row.properties,geoSource:'basins',geometryType:row.geometryType}
      })
      index=data
      return data
    }).catch(error=>{indexRequest=undefined; throw error})
    return indexRequest
  }
  function keys(data:BasinIndex, bounds:Bounds|null, ids:readonly string[]) {
    return [...new Set(data.features.filter(row=>ids.includes(row.properties.id) || (bounds && row.boxes.some(box=>intersectsBasinBox(bounds,box)))).map(row=>row.region))]
  }
  return {
    scope(bounds:Bounds) { return index ? keys(index,bounds,[]).join(',') : regional ? 'index' : 'all' },
    covered(bounds:Bounds) { return regional ? !!index && keys(index,bounds,[]).every(key=>regions.has(key)) : regions.has('all') },
    catalog() { return catalog },
    async load(bounds:Bounds|null, ids:readonly string[]) {
      if (!regional) return readRegion('all','auxiliary-basins.geojson.gz')
      const data = await getIndex()
      const results=await Promise.allSettled(keys(data,bounds,ids).map(key=>readRegion(key,'basins/'+data.regions[key])))
      const failure=results.find(result=>result.status==='rejected')
      if(failure)throw failure.reason
    },
    collection() {
      if (dirty) {
        const features=[...regions.values()].flatMap(data=>data.features)
        if(index)features.sort((a,b)=>order.get(a.properties.id)! - order.get(b.properties.id)!)
        merged = {type:'FeatureCollection',features}
        dirty=false
      }
      return merged
    },
  }
}
