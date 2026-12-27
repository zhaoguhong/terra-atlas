// Offline ingestion only. Keep the full composition, downsample large frames
// for the site, and leave small JPEGs byte-for-byte identical to their sources.
import {chromium} from 'playwright'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import photos from '../data/reading/field-studies/photographs.json' with {type:'json'}

const check=process.argv.includes('--check')
const browser=await chromium.launch()
try{
  const page=await browser.newPage()
  for(const {id,path,width,height,originalUrl,originalSha256} of photos){
    const extension=new URL(originalUrl).pathname.split('.').pop()
    const bytes=await readFile(`data/raw/field-maps/${id}.${extension}`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),originalSha256,id+' original changed')
    const keep=path.endsWith('.jpg')
    const result=await page.evaluate(async({input,width,height,keep})=>{
      const img=new Image()
      img.src=input
      await img.decode()
      if(keep){
        if(width!==img.naturalWidth||height!==img.naturalHeight)throw Error('Unexpected dimensions')
        return null
      }
      const aspect=img.naturalWidth/img.naturalHeight
      if(width>img.naturalWidth||Math.abs(width>height?width/aspect-height:height*aspect-width)>.5)throw Error('Unexpected aspect ratio')
      const canvas=document.createElement('canvas')
      canvas.width=width
      canvas.height=height
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,0,width,height)
      return canvas.toDataURL('image/webp',.81).split(',')[1]
    },{input:'data:image/'+(extension==='jpg'?'jpeg':extension)+';base64,'+bytes.toString('base64'),width,height,keep})
    const out=keep?bytes:Buffer.from(result,'base64')
    if(check)assert(out.equals(await readFile('public/'+path)),id+' needs re-encoding')
    else await writeFile('public/'+path,out)
    console.log(id,width,height,out.length)
  }
}finally{
  await browser.close()
}
