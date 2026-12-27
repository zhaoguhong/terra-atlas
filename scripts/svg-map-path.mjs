// These maps project to tenths or hundredths of a pixel. Compute differences
// in those units: a relative command must reach the original decimal point.
// SVG renderers can also accumulate offsets in single precision. Only use
// an offset if rounding its sum to float32 lands on the absolute coordinate,
// with room for rounding while parsing the offset. Use absolute coordinates
// near the origin, where even tiny parse differences become significant.
function offset(a,b){
  if(a===b)return 0
  const from=Math.round(a*100),to=Math.round(b*100)
  if(from/100!==a||to/100!==b||Math.min(Math.abs(a),Math.abs(b))<16)return null
  const delta=(to-from)/100
  const sum=Math.fround(a)+delta,margin=(1+Math.abs(delta))*2**-22
  return Math.fround(sum-margin)===Math.fround(b)&&Math.fround(sum+margin)===Math.fround(b)?delta:null
}

export function mapPath(points,project,{closed=true,stroke=true}={}){
  if(!points.length)return ''
  let path='',previous='',last=''
  function write(command,...values){
    // Repeating a relative command only requires another set of arguments.
    if(command!==previous||command===command.toUpperCase()){
      path+=command
      previous=command
      last=''
    }
    for(const value of values){
      const n=String(value).replace(/^(-?)0\./,'$1.')
      // A minus sign or a second decimal point starts a new SVG number.
      if(last&&!n.startsWith('-')&&!(n.startsWith('.')&&last.includes('.')))path+=' '
      path+=n
      last=n
    }
  }
  const [startX,startY]=project(points[0])
  let x=startX,y=startY
  write('M',x,y)
  for(let i=1;i<points.length;i++){
    const [nextX,nextY]=project(points[i])
    // Z closes an unoutlined fill. Retain coincident vertices and explicit
    // returns on outlined rings: stroke joins can depend on both.
    if(closed&&!stroke&&i===points.length-1&&nextX===startX&&nextY===startY)break
    const dx=offset(x,nextX),dy=offset(y,nextY)
    if(x===nextX)write(dy===null?'V':'v',dy??nextY)
    else if(y===nextY)write(dx===null?'H':'h',dx??nextX)
    else if(dx!==null&&dy!==null)write('l',dx,dy)
    else write('L',nextX,nextY)
    x=nextX
    y=nextY
  }
  return path+(closed?'Z':'')
}
