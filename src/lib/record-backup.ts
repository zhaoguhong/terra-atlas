import {parsePreferences,recordLimit,validCamera,type Preferences} from './storage.ts'
import {parseSavedRoute} from './route-data.ts'
import {parseReadingProgress,readingId} from './reading.ts'

const fieldNames=['favorites','savedTopics','savedViews','savedRoutes','books','collections','notes','placeNames','readingProgress'] as const

function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}
function identifier(value:unknown):value is string{
  return typeof value==='string'&&value.length>0&&value.length<200&&!Object.hasOwn(Object.prototype,value)
}
function identifiers(values:unknown,limit:number){
  return Array.isArray(values)&&values.length<=limit&&values.every(identifier)
}
function validEntries(items:unknown,field:'savedViews'|'savedRoutes'|'books'|'collections'){
  if(!Array.isArray(items)||items.length>recordLimit)return false
  const ids=new Set<string>()
  return items.every(item=>{
    if(!record(item)||!identifier(item.id)||ids.has(item.id)||typeof item.name!=='string')return false
    ids.add(item.id)
    if(field==='savedRoutes')return !!parseSavedRoute(item)
    if(field==='savedViews')return validCamera(item.camera)&&(item.observation===undefined||
      typeof item.observation==='string'&&item.observation.length<=1000)
    if(item.name.length>80)return false
    return field==='books'?identifiers(item.views,recordLimit):identifiers(item.places,1000)
  })
}

// Be stricter at the file boundary than when migrating an existing browser snapshot.
// Unversioned and v1 backups predate the reading and observation book fields.
export function parseRecordBackup(text:string):Preferences{
  let file:unknown
  try{file=JSON.parse(text)}catch{throw new Error('无法读取这份 JSON 文件，请检查备份是否完整。')}
  if(!record(file)||file.format!=='terra-atlas-records'||!record(file.preferences)){
    throw new Error('请使用山河图导出的记录文件。')
  }
  if(file.version!==undefined&&file.version!==1&&file.version!==2&&file.version!==3)throw new Error('暂不支持此备份版本，原记录未改动。')
  const data=file.preferences
  const fields=fieldNames.filter(key=>Object.hasOwn(data,key))
  const valid=fields.length>0&&fields.every(key=>{
    const value=data[key]
    switch(key){
      case 'favorites':return identifiers(value,1000)
      case 'savedTopics':return identifiers(value,1000)&&Array.isArray(value)&&value.every(readingId)
      case 'savedViews':case 'savedRoutes':case 'books':case 'collections':return validEntries(value,key)
      case 'readingProgress':return record(value)&&Object.keys(parseReadingProgress(value)).length===Object.keys(value).length
      case 'notes':case 'placeNames':return record(value)&&(key!=='placeNames'||Object.keys(value).length<=1000)&&Object.entries(value).every(([id,text])=>
        identifier(id)&&typeof text==='string'&&text.length<=(key==='notes'?4000:120))
    }
  })
  if(!valid||file.version===3&&!Object.hasOwn(data,'savedRoutes'))throw new Error('备份内容不完整或超出记录上限，未导入任何记录。')
  return parsePreferences(data)
}

export function countNoteConflicts(current:Preferences,incoming:Preferences){
  const notes=Object.entries(incoming.notes).filter(([id,note])=>current.notes[id]&&current.notes[id]!==note)
  const annotations=incoming.savedViews.filter(view=>{
    const saved=current.savedViews.find(item=>item.id===view.id)?.observation
    return saved&&view.observation&&saved!==view.observation
  })
  return notes.length+annotations.length
}
