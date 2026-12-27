import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cellAt,decode,defaults,display,height,latitude,longitude,missing,months,move,pairs,position,preset,profile,validCount,verifyGrid,view,width} from '../src/explore/ocean/model.ts'
import meta from '../data/reading/explore/ocean-sources.json' with {type:'json'}
import content from '../data/reading/explore/ocean.json' with {type:'json'}
import stops from '../data/reading/explore/destinations.json' with {type:'json'}

const unpack=m=>Uint8Array.from(gunzipSync(readFileSync('src/explore/ocean/grids/sst-'+String(m).padStart(2,'0')+'.bin.gz'))).buffer
const january=decode(unpack(1),1)

test('OISST: every monthly grid preserves the same mask and all reference values',async()=>{
  assert.equal(meta.yearsPerCell,30)
  assert.equal(meta.step,.25)
  assert.equal(meta.validCells,validCount)
  assert.deepEqual([meta.width,meta.height],[width,height])
  assert.deepEqual(Object.keys(content.pairs),pairs)
  assert.deepEqual(stops.ocean.map(item=>item.hash),pairs.map(p=>'pair='+p+'&month='+defaults[p]))
  for(const m of months){
    const raw=unpack(m)
    await verifyGrid(raw,meta.decodedSha256[m-1])
    const field=decode(raw,m)
    assert.equal(field.length,width*height)
    let valid=0
    for(let i=0;i<field.length;i++){
      if((january[i]===missing)!==(field[i]===missing))assert.fail('mask mismatch at '+i)
      if(field[i]!==missing)valid++
    }
    assert.equal(valid,691150)
    for(const pair of pairs){
      const [a,b]=preset(pair)
      assert.equal(latitude(a),latitude(b))
      for(const cell of [a,b]){
        assert.equal(field[cell],profile(cell)[m-1])
        assert.notEqual(field[cell],missing)
      }
    }
  }
  const [a,b]=preset('atlantic')
  assert.deepEqual([a,b].map(c=>[longitude(c),latitude(c)]),[[-50.125,47.875],[-10.125,47.875]])
  assert.deepEqual([a,b].map(c=>[january[c],profile(c)[6]]),[[5,92],[121,168]])
  const [west,east]=preset('pacific')
  assert.deepEqual([3,9].map(m=>display(profile(west)[m-1]-profile(east)[m-1])),['2.5','7.9'])
  assert.deepEqual(preset('yellow').map(c=>profile(c)[6]),[235,235])
})

test('OISST: rotate the central meridian without changing the grid cell or the latitude',()=>{
  for(const central of [false,true]){
    for(let i=0;i<width*height;i+=19)assert.equal(cellAt(...position(i,central),central),i)
    assert.equal(cellAt(0,0,central),central?720:0)
    assert.equal(cellAt(1,1,central),width*height-1-(central?720:0))
  }
  assert.equal(move(0,-1,-1),1439)
  assert.equal(move(1439,1,1),1440)
  assert.equal(move(width*height-1,1,1),width*(height-1))
  const [a,b]=preset('yellow')
  assert.equal(view(new URLSearchParams('pair=yellow&month=8&a='+a+'&b='+b+'&lock=1'),january).lock,true)
  for(const search of ['a=-1&b=1','a=100&b=100','a=invalid','a='+a+'&b='+width*height,'a='+a+'&b=1036799']){
    const result=view(new URLSearchParams('pair=yellow&month=14&'+search),january)
    assert.equal(result.invalid,true)
    assert.equal(result.month,defaults.yellow)
    assert.deepEqual(result.cells,[a,b])
  }
  assert.equal(view(new URLSearchParams('pair=constructor&month=9x')).pair,'pacific')
})

test('OISST: reject truncated, corrupt, mismatched or trailing data instead of plotting it',async()=>{
  const raw=unpack(2)
  assert.throws(()=>decode(raw,1))
  assert.throws(()=>decode(raw.slice(0,10),2))
  assert.throws(()=>decode(raw.slice(0,-2),2))
  const longer=new Uint8Array(raw.byteLength+1)
  longer.set(new Uint8Array(raw))
  assert.throws(()=>decode(longer.buffer,2))
  new Uint8Array(raw)[16]=127
  await assert.rejects(verifyGrid(raw,meta.decodedSha256[1]))
  new Int8Array(raw)[16]=-127
  assert.throws(()=>decode(raw,2))
})
