/** Regenerate the three Fuji grids from the bundled, hash-locked DEM. */
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'

const url=p=>new URL('../'+p,import.meta.url)
const hash=data=>createHash('sha256').update(data).digest('hex')
const manifest='public/elevation/source.json'
const meta='data/reading/explore/contours.json'
const output='src/components/reading-labs/ContoursData.json'
const info=JSON.parse(readFileSync(url(meta),'utf8'))
function locked(path){
  const data=readFileSync(url(path))
  assert.equal(hash(data),info.inputs[path],path+' input changed')
  return data
}
const {regions}=JSON.parse(locked(manifest))
const {grid,tiles,tileSize}=regions.find(r=>r.id==='fuji')
const packed=locked('public/elevation/'+grid.path)
const bytes=gunzipSync(packed)
assert.equal(hash(packed),grid.sha256)
assert.equal(hash(bytes),grid.decodedSha256)
assert.equal(grid.encoding,'int16-little-endian-gzip')
assert.equal(bytes.byteLength,grid.width*grid.height*2)

const used=new Set()
function sample(x,y){
  assert(x>=0&&x<grid.width&&y>=0&&y<grid.height)
  used.add('fuji/'+grid.zoom+'/'+(grid.tileX+Math.floor(x/tileSize))+'/'+(grid.tileY+Math.floor(y/tileSize))+'.png')
  return bytes.readInt16LE((y*grid.width+x)*2)
}
function windowOf(x0,y0,cols,rows,stride,interval,vertical=false){
  // Keep original pixel centres. The row starts are absolute heights,
  // followed by lossless first differences in metres.
  const deltas=Array.from({length:rows},(_,r)=>{
    let previous=0
    return Array.from({length:cols},(_,c)=>{
      const value=sample(x0+stride*c,y0+stride*r)
      const delta=value-previous
      previous=value
      return delta
    })
  })
  return {x0:grid.tileX*tileSize+x0,y0:grid.tileY*tileSize+y0,stride,interval,vertical,deltas}
}
const data={world:tileSize*2**grid.zoom,grids:[
  windowOf(473,622,97,65,2,200),
  windowOf(545,670,49,33,1,100),
  windowOf(525,676,37,25,1,100,true),
]}
for(const path of used){
  const tile=tiles.find(t=>t.path===path)
  assert.equal(hash(readFileSync(url('public/elevation/'+path))),tile.sha256,path)
  assert.equal(tile.sourceImages,'srtm/N35E138.tif, gmted/30N120E_20101117_gmted_mea075.tif')
}
assert.equal(sample(489,686)-sample(473,686),154)
assert.equal(sample(553,686)-sample(537,686),573)
assert.deepEqual([563,569,574].map(x=>sample(x,686)),[3704,3531,3716])
assert.deepEqual([684,688,692].map(y=>sample(543,y)),[2909,2801,2903])
const json=JSON.stringify(data)+'\n'
if(process.argv.includes('--check')){
  assert.equal(readFileSync(url(output),'utf8'),json)
  assert.equal(info.outputs[output],hash(json))
}else{
  writeFileSync(url(output),json)
  info.outputs={[output]:hash(json)}
  writeFileSync(url(meta),JSON.stringify(info,null,2)+'\n')
}
console.log('Fuji contours',used.size,'verified tiles,',json.length,'bytes, SHA-256',hash(json))
