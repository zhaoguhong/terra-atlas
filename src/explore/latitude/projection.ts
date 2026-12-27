import {readLocalJson} from '../../lib/local-json'
import type {Grid} from '../../lib/learning'
import {climateGroups} from '../../lib/climate-groups'
import legend from '../../../public/data/climate-legend.json'

const pi = Math.PI, rad = pi / 180
export const wrap = (lon: number) => ((lon + 180) % 360 + 360) % 360 - 180
export function midpoint(a: number,b: number) {
  return wrap(a + wrap(b - a) / 2)
}

// Orthographic projection. The latitude stays fixed during a horizontal drag.
// Use the same orientation for the texture, pins and latitude circles.
export function project(lon: number, lat: number) {
  const north = Math.sin(lat*rad), equator = Math.cos(lat*rad)
  return (x: number, y: number) => {
    const dx = (x-lon)*rad, dy = y*rad, v = Math.cos(dy), h = Math.sin(dy)
    const z = v*Math.cos(dx)
    return {
      x: 50 + 50*v*Math.sin(dx),
      y: 50 - 50*(equator*h - north*z),
      front: north*h + equator*z >= -1e-8,
    }
  }
}

type Texture = {pixels: Uint32Array; width: number; height: number}
const sea = '#15556b'
const loadImage = (path: string) => new Promise<HTMLImageElement>((resolve,reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = () => reject(new Error('地形底图暂时无法读取。'))
  image.src = import.meta.env.BASE_URL + path
})

async function terrainTexture(): Promise<Texture> {
  // Sample one pre-rendered global grid. It includes both poles, which are
  // beyond the extent of the main map's Web Mercator tiles.
  const earth=await loadImage('explore-data/terrain/globe.webp')
  const width=earth.naturalWidth, height=earth.naturalHeight
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)throw new Error('暂时无法绘制地形。')
  ctx.drawImage(earth,0,0)
  const {data}=ctx.getImageData(0,0,width,height)
  canvas.width=canvas.height=0
  return {pixels:new Uint32Array(data.buffer),width,height}
}

async function climateTexture(): Promise<Texture> {
  const grid = await readLocalJson<Grid>('data/climate-grid.json')
  const colors = new Map(legend.map(type => [type.value, climateGroups.find(group => group.id === type.family)?.color || sea]))
  colors.set(0,sea)
  const palette = new Map<number,number>()
  for (const [index,color] of colors) {
    const rgb = parseInt(color.slice(1),16)
    const rgba = new Uint8Array([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255])
    palette.set(index,new Uint32Array(rgba.buffer)[0])
  }
  const pixels = Uint32Array.from(grid.data, value => palette.get(value) ?? palette.get(0)!)
  return {pixels,width:grid.width,height:grid.height}
}

const textures = new Map<boolean,Promise<Texture>>()
export function texture(climate: boolean) {
  if (!textures.has(climate)) {
    const request = climate ? climateTexture() : terrainTexture()
    textures.set(climate,request.catch(error => {
      textures.delete(climate)
      throw error
    }))
  }
  return textures.get(climate)!
}

// Inverse-map each pixel once for a given inclination and canvas size. Turning
// the globe then only changes the source column, without per-frame trig or
// allocation. Avoid requiring WebGL or another large map-engine download.
export function createFrame(size: number, lat: number, surface: Texture) {
  const {width,height,pixels} = surface
  const image = new ImageData(size,size)
  const colors = new Uint32Array(image.data.buffer)
  const north = Math.sin(lat*rad), equator = Math.cos(lat*rad)
  const columns = new Uint16Array(size*size), rows = new Int32Array(size*size)
  const ends = new Uint16Array(size)
  for (let j=0;j<size;j++) {
    const y = 1-(j+.5)*2/size
    const start = Math.max(0,Math.round((1-Math.sqrt(1-y*y))*size/2))
    ends[j] = start
    for (let i=start;i<size-start;i++) {
      const n = j*size+i
      const x = (i+.5)*2/size-1
      const z = Math.sqrt(Math.max(0,1-x*x-y*y))
      const sinLat = Math.max(-1,Math.min(1,equator*y+north*z))
      const fraction = Math.acos(sinLat)/pi
      rows[n] = Math.min(height-1,Math.floor(height*fraction))*width
      columns[n] = Math.floor(width*(.5 + Math.atan2(x,equator*z-north*y)/(2*pi))) % width
    }
  }
  return (ctx: CanvasRenderingContext2D, lon: number) => {
    const shift = (width + Math.round(lon/360*width)) % width
    for (let j=0;j<size;j++) {
      const end = (j+1)*size - ends[j]
      for (let n=j*size+ends[j];n<end;n++) {
        const col = columns[n]+shift
        colors[n] = pixels[rows[n]+(col < width ? col : col-width)]
      }
    }
    ctx.putImageData(image,0,0)
  }
}
