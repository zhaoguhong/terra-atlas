import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))
const sha = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex')
const recipePath = 'data/reading/province-relief-build.json'
const captionsPath = 'data/reading/province-relief-captions.json'
const recipe = read(recipePath)
export const provinceMapInputs = [recipePath, captionsPath, 'scripts/province-reading-maps.mjs', ...Object.keys(recipe.inputs)]
const terrainUrl = 'https://registry.opendata.aws/terrain-tiles/'
const neUrl = 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/'
const coverUrl = 'https://esa-worldcover.org/en/data-access'

export function provinceReadingMaps() {
  for (const [path, hash] of Object.entries(recipe.inputs)) {
    assert.equal(sha(path), hash, 'Rebuild the province relief maps after editing '+path)
  }
  const captions = read(captionsPath)
  const bindings = read('src/data/feature-bindings.json')
  const boundsPath = 'public/data/learning-provinces.geojson'
  const names = new Map(read(boundsPath).features.map(f => [f.properties.id, f.properties.name]))
  return Object.entries(recipe.figures).map(([place, figure]) => {
    const path = 'media/reading/relief-'+place+'.svg'
    assert.equal(sha('public/'+path), figure.sha256, 'Regenerate '+path)
    const id = bindings[place][0]
    const title = names.get(id)+'地形图'
    const coastal = figure.coasts.length > 0
    const inputs = [{path: boundsPath, sha256: recipe.inputs[boundsPath], featureIds: [id]}]
    for (const [kind, featureIds] of Object.entries(figure.water)) {
      if (!featureIds.length) continue
      const path = 'public/data/'+kind+'.geojson'
      inputs.push({path, sha256: recipe.inputs[path], featureIds})
    }
    inputs.push({path: recipePath, sha256: sha(recipePath)})
    const processing = '按完整省区概化陆地取景，Web Mercator 投影。Terrarium 高程按米解码，采用统一分层设色并叠加坡面阴影。各图独立取景，比例尺取中部纬度。'
      + (coastal ? ' 水面取自 ESA WorldCover 2021 v200 第80类，地形与岸线资料的观测时期不同。' : ' 河湖直接裁切本站 Natural Earth 水系，外围陆地淡化。')
    return {
      id: 'relief-'+place, kind: 'map', path, title, caption: captions[place], alt: title+'。'+captions[place],
      width: 840, height: 564, placeIds: [place], featureIds: inputs.flatMap(input=>input.featureIds||[]),
      author: '山河图制图 · Mapzen / Tilezen，USGS（SRTM、GMTED2010），NOAA（ETOPO1），Natural Earth'+(coastal?'，© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)':''),
      license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      sourceUrl: terrainUrl, sourceUrls: [terrainUrl, 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', neUrl,
        ...Object.entries(figure.water).filter(([,ids])=>ids.length).map(([kind])=>'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_'+(kind==='rivers'?'rivers_lake_centerlines':'lakes')+'.geojson'),
        ...(coastal?[coverUrl]:[])],
      inputs, inputVersions: [
        {id:'mapzen-terrarium',version:'2026-11-30 tile snapshot (SHA-256)',license:'USGS / NOAA public domain, Mapzen attribution'},
        {id:'natural-earth',version:'ca96624a56bd078437bca8184e78163e5039ad19',license:'Public domain'},
        ...(coastal?[{id:'esa-worldcover',version:'2021 v200',license:'CC BY 4.0'}]:[])
      ], processing
    }
  })
}
