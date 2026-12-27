import packed from './riverClimateData.json' with {type:'json'}

export type RiverMap = (typeof packed.maps)[number]
export const maps: RiverMap[] = packed.maps
export const thresholds = [0, 10, 50, 100, 200, 300]
export const palette = ['#f6d490', '#e2e3a5', '#99d8b7', '#51bfb8', '#2383ae', '#2c4783']
export const directions = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}
export type Direction = keyof typeof directions
export type Cells = (number[] | null)[]

// Data run from west to east, then north to south. A dot followed by a
// length skips the unsampled cells. Rain values are exact multiples of 1/16 mm.
export function decode(map:RiverMap):Cells {
  const {alphabet} = packed
  const base = alphabet.length, more = base * base - 1
  let offset = 0, cell = 0
  const pair = ()=>alphabet.indexOf(map.data[offset++])*base + alphabet.indexOf(map.data[offset++])
  const output:Cells = Array(map.cols * map.rows).fill(null)
  while(offset < map.data.length){
    if(map.data[offset] === '.'){
      offset++
      cell += pair()
      continue
    }
    output[cell++] = Array.from({length:12},()=>{
      let total = 0, part
      do {
        part = pair()
        total += part
      } while(part === more)
      return total / 16
    })
  }
  if(cell !== output.length || cell !== map.cols * map.rows)throw new Error('河流降水数据长度不符')
  return output
}

export function cellCenter(map:RiverMap, index:number) {
  return {
    lon:map.west + (index%map.cols + .5)/2,
    lat:map.north - (Math.floor(index/map.cols) + .5)/2,
  }
}

export function cellAt(map:RiverMap, x:number, y:number){
  if(x<0 || x>=1 || y<0 || y>=1)return -1
  return Math.floor(y * map.rows) * map.cols + Math.floor(x * map.cols)
}

export function neighbor(map:RiverMap, index:number, key:Direction){
  const [dx,dy] = directions[key]
  const col = index%map.cols + dx, row = Math.floor(index/map.cols) + dy
  if(col<0 || col>=map.cols || row<0 || row>=map.rows)return -1
  return row * map.cols + col
}

// A clipped region may include isolated cells. A keyboard user can reach all
// of them in row order even where the four arrow keys reach a dividing ridge.
export function scan(cells:Cells, start:number, step:1|-1){
  let i = start
  for(let j=0;j<cells.length;j++){
    i = (i + step + cells.length) % cells.length
    if(cells[i])return i
  }
  return -1
}

// One SVG path per legend swatch. Merge adjacent cells of the same class.
export function bands(map:RiverMap, cells:Cells, month:number){
  const levels = cells.map(values=>{
    if(!values)return -1
    let level = 0
    while(level+1 < thresholds.length && values[month] >= thresholds[level+1])level++
    return level
  })
  const paths = thresholds.map(()=>'')
  for(let i=0;i<levels.length;){
    const level = levels[i], x = i%map.cols, y = Math.floor(i/map.cols)
    let width = 1
    while(x + width < map.cols && levels[i+width]===level)width++
    if(level>=0)paths[level] += 'M'+x+' '+y+'h'+width+'v1h-'+width+'Z'
    i+=width
  }
  return paths
}

export function summarize(months:number[]){
  const total = months.reduce((sum,n)=>sum+n,0)
  const wet = Math.max(...months)
  return {total, wet, peaks:months.flatMap((n,index)=>n===wet?[index+1]:[])}
}
