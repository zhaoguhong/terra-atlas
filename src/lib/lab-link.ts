/** Only mounted controls inside one experiment participate in a shared link.
 * Search text, bookmarks, notes and other session data are never enumerated. */
export type LabScope = {
  kind:string
  shared:Record<string,unknown>
  values:Map<string,unknown>
}
const mounted=new Map<string,LabScope>()
const simple=/^[a-z][a-z0-9-]{0,55}$/
const field=/^[a-zA-Z][a-zA-Z0-9-]{0,55}$/
const safeKey=(key:string)=>field.test(key)&&key!=='constructor'&&key!=='prototype'

function small(value:unknown,depth=0):boolean {
  if(value===null||typeof value==='boolean')return true
  if(typeof value==='number')return Number.isFinite(value)
  if(typeof value==='string')return /^[\w\-.:\u3400-\u9fff]{0,96}$/.test(value)
  if(typeof value!=='object'||depth>2)return false
  if(Array.isArray(value))return value.length<=32&&value.every(v=>small(v,depth+1))
  const entries=Object.entries(value)
  return entries.length<=16&&entries.every(([key,v])=>safeKey(key)&&small(v,depth+1))
}

// The link format is versioned. Shape and range validation still belongs to
// each lab, just like a value restored from an older version of the page.
export function decodeLab(value:string|null){
  if(!value||value.length>780)return
  try{
    const tuple=JSON.parse(value)
    if(!Array.isArray(tuple)||tuple.length!==3)return
    const [version,kind,settings]=tuple
    if(version!==1||typeof kind!=='string'||!simple.test(kind)||
      !settings||typeof settings!=='object'||Array.isArray(settings)||!small(settings))return
    return {kind,settings:settings as Record<string,unknown>}
  }catch{/* A chapter remains usable with malformed or obsolete parameters. */}
}

export function labScope(kind:string,sectionId?:string):LabScope{
  const params=typeof location!=='undefined'&&sectionId&&location.hash==='#'+sectionId?new URLSearchParams(location.search):null
  const preset=params?.get('activity')==='1'?decodeLab(params.get('lab')):undefined
  return {kind,shared:preset?.kind===kind?preset.settings:{},values:new Map()}
}

export function registerLab(section:string,scope:LabScope){
  mounted.set(section,scope)
  return ()=>{if(mounted.get(section)===scope)mounted.delete(section)}
}

export function labSettings(section:string){
  const scope=mounted.get(section)
  if(!scope?.values.size)return
  const raw=JSON.stringify([1,scope.kind,Object.fromEntries(scope.values)])
  if(decodeLab(raw))return raw
}

export function setLabQuery(params:URLSearchParams,section:string){
  params.set('activity','1')
  const settings=labSettings(section)
  if(settings)params.set('lab',settings)
  else params.delete('lab')
}
