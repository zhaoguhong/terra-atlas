import {readdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {packBasinRegions} from './basin-chunks.mjs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import packedDatasets from '../src/data/packed-datasets.json' with {type:'json'}
const root=process.argv[2]||'dist'
const rows=[]
for(const file of await readdir(root+'/data')){
  const basins=file==='auxiliary-basins.geojson.gz'
  const stored=file.endsWith('.geojson.gz')
  if(!stored&&!file.endsWith('.geojson')&&!packedDatasets.includes(file))continue
  assert(!['auxiliary-basins.geojson','language-areas.geojson','learning-languages.geojson'].includes(file),
    'Rebuild '+file+' and remove the obsolete uncompressed copy')
  const path=root+'/data/'+file,source=await readFile(path)
  const raw=stored?gunzipSync(source):source,packed=stored?source:gzipSync(raw,{level:9})
  if(basins){
    await packBasinRegions(root,raw)
  }else if(!stored){
    assert.deepEqual(gunzipSync(packed),raw)
    await writeFile(path+'.gz',packed);await unlink(path)
  }
  rows.push({path:'data/'+file+(stored?'':'.gz'),encoding:'gzip',bytes:packed.length,decodedBytes:raw.length,sha256:createHash('sha256').update(packed).digest('hex'),decodedSha256:createHash('sha256').update(raw).digest('hex')})
}
await writeFile(root+'/data/packed-geography.json',JSON.stringify({note:'无损 gzip；解压后与源码资料及来源清单的 SHA-256 一致。',files:rows}))
console.log(`Lossless geography: ${rows.reduce((s,r)=>s+r.decodedBytes,0)} → ${rows.reduce((s,r)=>s+r.bytes,0)} bytes`)
