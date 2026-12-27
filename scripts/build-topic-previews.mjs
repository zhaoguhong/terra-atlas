// Encode directory thumbnails and narrow-screen landscape illustrations.
// Full-size figures, labelled maps and satellite observations keep the originals.
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import topics from '../src/data/topics.json' with {type:'json'}
import media from '../src/data/reading-media.json' with {type:'json'}

const selection={
  'china-regions':'terraces-photo','china-provinces':'relief-sichuan','world-terrain':'tibet-lakes',
  'china-rivers':'yangtze-sediment','world-rivers':'mamore-1985','map-population':'nile-lights',
  'drylands':'tarim-august','china-city-environment':'city-water-landscape-illustration',
  'transport-trade':'port-photo','earth-map-reading':'guilin-photo','world-polar-comparison':'larsen-shelf',
  'weather-systems':'isabel-eye','china-near-seas':'coast-photo','earth-hazards':'diagram-loess',
  'landform-processes':'danxia-photo',
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const output='public/media/previews'
await mkdir(output,{recursive:true})
const result={}
const landscapes={}
const browser=await chromium.launch()
try{
  const page=await browser.newPage()
  async function resize(item,original,width,quality){
    const type=item.path.endsWith('svg')?'svg+xml':item.path.endsWith('jpg')?'jpeg':'webp'
    const data=await page.evaluate(async ({src,width,quality})=>{
      const img=new Image()
      img.src=src
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=Math.min(width,img.naturalWidth)
      canvas.height=Math.round(img.naturalHeight*canvas.width/img.naturalWidth)
      const context=canvas.getContext('2d')
      context.imageSmoothingQuality='high'
      context.drawImage(img,0,0,canvas.width,canvas.height)
      return canvas.toDataURL('image/webp',quality).split(',')[1]
    },{src:'data:image/'+type+';base64,'+original.toString('base64'),width,quality})
    return Buffer.from(data,'base64')
  }
  for(const topic of topics){
    const cover=selection[topic.id]||topic.reading.coverId
    const item=media.find(m=>m.id===cover)
    const original=await readFile('public/'+item.path)
    // These two maps contain the topic's own title and small geographic labels.
    if(['world-continents','world-oceans'].includes(topic.id)){
      result[topic.id]={cover,original:hash(original),native:true}
      continue
    }
    const encoded=await resize(item,original,560,.76)
    await writeFile(output+'/'+cover+'.webp',encoded)
    result[topic.id]={cover,original:hash(original),sha256:hash(encoded)}
  }
  for(const item of media.filter(m=>m.kind==='illustration'&&!m.id.startsWith('china-')&&m.width>=1536)){
    const original=await readFile('public/'+item.path)
    // The same landscape may occur in a catalogue and several articles.
    // Reuse one file (and one HTTP cache entry) across all of them.
    const width=560
    const path='media/previews/'+item.id+'.webp'
    const existing=Object.values(result).find(m=>m.cover===item.id&&!m.native)
    const encoded=existing?await readFile('public/'+path):await resize(item,original,width,.76)
    if(!existing)await writeFile('public/'+path,encoded)
    landscapes[item.id]={path,width,original:hash(original),sha256:hash(encoded)}
  }
} finally {await browser.close()}
await writeFile('data/reading/explore/previews.json',JSON.stringify(result,null,2)+'\n')
await writeFile('data/reading/explore/inline-previews.json',JSON.stringify(landscapes,null,2)+'\n')
console.log('Directory covers:',Object.keys(result).length)
console.log('Inline illustrations:',Object.keys(landscapes).length)
