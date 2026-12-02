import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir, writeFile} from 'node:fs/promises'
import {gzipSync, gunzipSync} from 'node:zlib'

// Partition whole published features by HydroATLAS region. Bounding boxes only
// choose downloads. Neither the geometry nor its properties are clipped or simplified.
export async function packBasinRegions(root, raw) {
  const {features} = JSON.parse(raw)
  const regions = new Map(), index = {regions: {}, features: []}
  const ids = new Set()
  for (const feature of features) {
    const {properties, geometry} = feature
    const region = properties.hybasId[0]
    assert.match(region, /^[1-9]$/)
    assert.equal(properties.id, 'basin-hybas-' + properties.hybasId)
    assert.ok(!ids.has(properties.id))
    ids.add(properties.id)
    assert.ok(['MultiPolygon','Polygon'].includes(geometry.type))
    // Separate polygon boxes avoid pulling an entire region for an ocean gap
    // between its island components. The first ring encloses every hole.
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    const bands = new Map()
    for (const [ring] of polygons) {
      let west=180, south=90, east=-180, north=-90
      for (const [lng, lat] of ring) {
        west=Math.min(west,lng); east=Math.max(east,lng)
        south=Math.min(south,lat); north=Math.max(north,lat)
      }
      // Coalesce island boxes into coarse lookup cells. Outward rounding can
      // overfetch a neighbouring region but cannot hide a real source polygon.
      const cell = Math.floor((west+east)/90) + '_' + Math.floor((south+north)/60)
      const box = bands.get(cell) || [180,90,-180,-90]
      box[0]=Math.min(box[0],Math.floor(west*10)/10)
      box[1]=Math.min(box[1],Math.floor(south*10)/10)
      box[2]=Math.max(box[2],Math.ceil(east*10)/10)
      box[3]=Math.max(box[3],Math.ceil(north*10)/10)
      bands.set(cell,box)
    }
    const boxes=[...bands.values()]
    index.features.push({properties, geometryType: geometry.type, region, boxes})
    if (!regions.has(region)) regions.set(region, [])
    regions.get(region).push(feature)
  }
  const directory = root + '/data/basins'
  await mkdir(directory, {recursive:true})
  let totalBytes = 0
  for (const [region, group] of regions) {
    const packed = gzipSync(JSON.stringify({type:'FeatureCollection', features:group}), {level:9})
    assert.deepEqual(JSON.parse(gunzipSync(packed)).features, group)
    const digest = createHash('sha256').update(packed).digest('hex').slice(0,16)
    const filename = region + '-' + digest + '.geojson.gz'
    index.regions[region] = filename
    await writeFile(directory + '/' + filename, packed)
    totalBytes += packed.length
  }
  const manifest = gzipSync(JSON.stringify(index), {level:9})
  await writeFile(directory + '/index.json.gz', manifest)
  console.log('Lossless BasinATLAS regions: ' + regions.size + ', ' + ids.size + ' features, ' + (totalBytes + manifest.length) + ' bytes including index')
}
