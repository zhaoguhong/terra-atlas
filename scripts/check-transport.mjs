import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {PMTiles,FileSource} from 'pmtiles'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'

const directory='public/data/transport/'
const manifest=JSON.parse(readFileSync(directory+'sources.json','utf8'))
assert.deepEqual(manifest,JSON.parse(readFileSync('data/research/transport-sources.json','utf8')))
assert.equal(JSON.parse(readFileSync('public/data/content-sources.json')).transportSourceManifest,'/data/transport/sources.json')
assert.equal(manifest.license,'ODbL 1.0')
for(const record of Object.values(manifest.inputs)){
  assert.match(record.geometrySha256,/^[a-f\d]{64}$/)
  const bytes=readFileSync('public'+record.manifest)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),record.manifestSha256,record.manifest)
  const source=JSON.parse(bytes)
  assert.equal(source.snapshot||source.snapshotDate,record.snapshot)
  if(source.output)assert.equal(source.output.sha256,record.geometrySha256)
  for(const input of source.inputs){
    assert.match(input.md5,/^[a-f\d]{32}$/)
    assert.match(input.url,/^https:\/\/download\.geofabrik\.de\//)
  }
  assert(/openstreetmap/i.test(JSON.stringify(source)))
  assert(/odbl|open database license/i.test(JSON.stringify(source)))
}
for(const [name,expected] of Object.entries(manifest.outputs)){
  const bytes=readFileSync(directory+name)
  assert.equal(bytes.length,expected.bytes,name)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected.sha256,name)
}
const routes=JSON.parse(gunzipSync(readFileSync(directory+'routes.json.gz')))
const byId=new Map(routes.map(route=>[route.id,route]))
assert.equal(byId.size,routes.length,'searchable route identities must be unique')
for(const route of routes){
  const [w,s,e,n]=route.bounds
  assert.ok(route.id.startsWith('transport-')&&route.name&&route.kind in manifest.routeCounts,route.id)
  assert.ok(w<=route.center[0]&&route.center[0]<=e&&s<=route.center[1]&&route.center[1]<=n,route.id)
  if(route.sourceUrl)assert.match(route.sourceUrl,/^https?:\/\//)
}
for(const [kind,count] of Object.entries(manifest.routeCounts))assert.equal(routes.filter(route=>route.kind===kind).length,count)
const archive=new PMTiles(new FileSource(new File([readFileSync(directory+'network.pmtiles')],'network.pmtiles')))
const header=await archive.getHeader()
assert.equal(header.minZoom,0)
assert.equal(header.maxZoom,8)
async function tileAt([lng,lat],z){
  const size=2**z
  const x=Math.floor((lng+180)/360*size),y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*size)
  const response=await archive.getZxy(z,x,y)
  assert.ok(response,'missing transport tile '+[z,x,y])
  const layer=new VectorTile(new PbfReader(new Uint8Array(response.data))).layers.routes
  return Array.from({length:layer.length},(_,i)=>layer.feature(i))
}
const overview=await tileAt([110,34],3)
const kinds=new Set(overview.filter(f=>f.properties.major).map(f=>f.properties.kind))
assert.deepEqual([...kinds].sort(),['expressway','highspeed','rail'])
for(const route of [
  routes.find(r=>r.kind==='expressway'&&r.ref==='G30'),
  routes.find(r=>r.kind==='highspeed'&&[r.name,...r.aliases||[]].includes('京沪高铁')),
  routes.find(r=>r.kind==='rail'&&[r.name,...r.aliases||[]].includes('兰新铁路')),
  routes.find(r=>r.kind==='highspeed'&&r.name==='台湾高铁'),
  routes.find(r=>r.kind==='expressway'&&r.ref==='G0711'),
]){
  assert.ok(route,'required route missing')
  const local=await tileAt(route.center,header.maxZoom)
  assert.ok(local.some(f=>f.properties.id===route.id&&f.type===2&&f.loadGeometry().length>0),route.name+' is missing from the local vector tile')
  for(const feature of local)assert.ok(byId.has(feature.properties.id),String(feature.properties.id))
}
console.log('Verified transport provenance, route bounds, archive hashes and real national/local vector tiles.',manifest.routeCounts)
