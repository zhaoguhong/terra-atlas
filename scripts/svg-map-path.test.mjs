import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {mapPath} from './svg-map-path.mjs'

// Decode the actual generated command stream, including adjacent signed
// fractions and repeated arguments. Check exact decimal geometry and the
// coordinates reached by a single-precision renderer independently.
function verify(path,points,{closed=true,stroke=true}={}){
  const tokens=path.match(/[MLlHhVvZ]|-?(?:\d+(?:\.\d+)?|\.\d+)/g)
  assert.equal(tokens.join(''),path.replaceAll(' ',''))
  assert.equal(tokens[0],'M')
  if(closed)assert.equal(tokens.pop(),'Z')
  let command,index=0
  const fixed=[0,0],single=[0,0]
  for(let i=0;i<tokens.length;){
    if(/^[MLlHhVv]$/.test(tokens[i]))command=tokens[i++]
    const relative=command===command.toLowerCase()
    const axes=/[Hh]/.test(command)?[0]:/[Vv]/.test(command)?[1]:[0,1]
    for(const axis of axes){
      const n=Number(tokens[i++])
      fixed[axis]=(relative?fixed[axis]:0)+Math.round(n*100)
      single[axis]=Math.fround((relative?single[axis]:0)+Math.fround(n))
    }
    for(const axis of [0,1]){
      assert.equal(fixed[axis]/100,points[index][axis])
      assert.equal(single[axis],Math.fround(points[index][axis]))
    }
    index++
  }
  if(closed&&!stroke){
    assert.deepEqual(points[index],points[0])
    index++ // Z is the return to the first point of this fill.
  }
  assert.equal(index,points.length)
}

test('map paths preserve the projected coastlines in both world map layouts',()=>{
  const land=JSON.parse(readFileSync(new URL('../public/data/land.geojson',import.meta.url),'utf8'))
  const scale=1120/360
  const maps=[
    {stroke:true,xy:([x,y])=>[Math.round((40+(x+180)*scale)*10)/10,Math.round((115+(90-y)*scale)*10)/10]},
    {stroke:false,xy:([x,y])=>[+(30+(x+180)*940/360).toFixed(2),+(105+(85-y)*2.6).toFixed(2)]},
  ]
  for(const {stroke,xy} of maps){
    let compact=0,original=0
    for(const {geometry} of land.features){
      const rings=geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.flat()
      for(const ring of rings){
        const points=ring.map(xy)
        const d=mapPath(ring,xy,{stroke})
        verify(d,points,{stroke})
        compact+=d.length
        original+=1+points.reduce((n,[x,y])=>n+('L'+x+','+y).length,0)
      }
    }
    assert(compact<original)
  }
})

test('open waterways retain their endpoints, repeated coordinates and short segments',()=>{
  const river=[[30.5,58.2],[30.5,58.2],[30.5,58.15],[31,58.15],[33.97,58.06],[6.25,2.01]]
  verify(mapPath(river,p=>p,{closed:false}),river,{closed:false})
  assert.equal(mapPath([],p=>p),'')
})
