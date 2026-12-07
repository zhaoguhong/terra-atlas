import type { Appearance, Camera, LayerState, MapDisplay, SavedView, ThematicState, View, ReadingProgress } from '../types'
import {parseReadingProgress,readingId} from './reading.ts'
import {resolveTopicReference,migrateReadingProgress} from './topic-redirects.ts'
import {legacyTopic,singleOverlay,topicOverlays,validTopicReference} from './theme-state.ts'
export const defaultLayers: LayerState = { terrain: true, mountains: true, rivers: true, lakes: true, climate: false, borders: true, population: false, religion: false, language: false, provinces: false, grid: false, cities:false, basins:false, plates:false, highspeedRail:false, conventionalRail:false, expressways:false }
export const defaultThematic: ThematicState = { religion: 'largest', language: 'all', opacity: 0.72, climateMode:'groups', languageMode:'overview', languageId:'all' }
export const defaultDisplay: MapDisplay = { basemap: 'natural', terrain3d: false }
export const initialCamera: Camera = {center: [104, 35], zoom: typeof window !== 'undefined' && window.matchMedia('(max-width: 759px), (max-width: 1000px) and (max-height: 540px)').matches ? 2 : 3.3}
export interface ObservationBook { id:string; name:string; views:string[] }
export interface Collection { id: string; name: string; places: string[] }
export interface Preferences { books:ObservationBook[]; appearance: Appearance; favorites: string[]; placeNames: Record<string,string>; savedViews: SavedView[]; layers: LayerState; camera: Camera; view: View; opacity: number; thematic: ThematicState; display: MapDisplay; notes: Record<string,string>; collections: Collection[]; topicId:string|null; savedTopics:string[]; readingProgress:Record<string,ReadingProgress> }
const defaults: Preferences = { books:[], appearance: 'system', favorites: [], placeNames: {}, savedViews: [], layers: defaultLayers, camera: initialCamera, view: 'china', opacity: 0.48, thematic: defaultThematic, display: defaultDisplay, notes: {}, collections: [],topicId:null,savedTopics:[],readingProgress:{} }
export function addSavedView(views:SavedView[],books:ObservationBook[],view:SavedView){
  if(views.length<40)return [view,...views]
  const inBooks=new Set(books.flatMap(book=>book.views))
  const replaceable=[...views].reverse().find(item=>!item.observation?.trim()&&!inBooks.has(item.id))
  return replaceable?[view,...views.filter(item=>item.id!==replaceable.id)]:views
}
export function validCamera(c: unknown): c is Camera {
  const v = c as Camera | undefined
  return !!v && Array.isArray(v.center) && v.center.length === 2 && v.center.every(Number.isFinite) && Math.abs(v.center[0]) <= 180 && Math.abs(v.center[1]) <= 85 && Number.isFinite(v.zoom) && v.zoom >= -1.2 && v.zoom <= 11.5 && (v.pitch === undefined || (Number.isFinite(v.pitch) && v.pitch >= 0 && v.pitch <= 60)) && (v.bearing === undefined || Number.isFinite(v.bearing))
}
export function validDisplay(value: unknown): MapDisplay {
  const v=value as Partial<MapDisplay>|undefined
  return {basemap:v?.basemap==='detail'?'detail':'natural',terrain3d:v?.terrain3d===true}
}
export function validLayers(value: unknown): LayerState {
  const v=value as Partial<LayerState>|undefined
  const layers=Object.fromEntries(Object.entries(defaultLayers).map(([k,fallback])=>[k,typeof v?.[k as keyof LayerState]==='boolean'?v[k as keyof LayerState]:fallback])) as unknown as LayerState
  return singleOverlay(layers,topicOverlays.find(key=>layers[key])||null)
}
export function validThematic(value:unknown):ThematicState {
  const v=value as Partial<ThematicState>|undefined
  return {religion:typeof v?.religion==='string'?v.religion:'largest',language:typeof v?.language==='string'?v.language:'all',opacity:typeof v?.opacity==='number'&&v.opacity>=.15&&v.opacity<=.9?v.opacity:.72,climateMode:v?.climateMode==='types'?'types':'groups',languageMode:v?.languageMode==='points'?'points':v?.languageMode==='families'?'families':v?.languageMode==='areas'?'areas':'overview',languageId:typeof v?.languageId==='string'?v.languageId:'all'}
}
export function parsePreferences(value: unknown): Preferences {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('记录格式不正确')
  const p=value as Partial<Preferences>
  const display=validDisplay(p.display)
  const layers=validLayers(p.layers)
  const strings=(v:unknown)=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string').slice(0,1000):[]
  const notes=Object.fromEntries(Object.entries(p.notes||{}).filter(([k,v])=>k.length<200&&typeof v==='string').map(([k,v])=>[k,String(v).slice(0,4000)]))
  const progress=parseReadingProgress(p.readingProgress)
  const bookmarks=strings(p.savedTopics).filter(readingId).map(id=>{
    const destination=resolveTopicReference(id).topicId
    return destination===id?destination:resolveTopicReference(id,progress[id]?.sectionId).topicId
  })
  return {
    books:Array.isArray(p.books)?p.books.filter(b=>b&&typeof b.id==='string'&&typeof b.name==='string').slice(0,40).map(b=>({id:b.id,name:b.name.slice(0,80),views:[...new Set(strings(b.views))].slice(0,40)})):[],
    savedTopics:[...new Set(bookmarks)],readingProgress:migrateReadingProgress(progress),
    appearance:p.appearance==='light'||p.appearance==='dark'?p.appearance:'system',
    favorites:strings(p.favorites),
    placeNames:Object.fromEntries(Object.entries(p.placeNames||{}).filter(([id,name])=>id.length<200&&typeof name==='string').slice(0,1000).map(([id,name])=>[id,name.slice(0,120)])),
    savedViews:Array.isArray(p.savedViews)?p.savedViews.filter(v=>v&&typeof v.id==='string'&&typeof v.name==='string'&&validCamera(v.camera)).slice(0,40).map(v=>{const savedDisplay=validDisplay(v.display),savedLayers=validLayers(v.layers);return {...v,observation:typeof v.observation==='string'?v.observation.slice(0,1000):undefined,place:typeof v.place==='string'?v.place:undefined,featureId:typeof v.featureId==='string'?v.featureId:undefined,subtype:typeof v.subtype==='string'?v.subtype.slice(0,200):undefined,placeCoordinates:Array.isArray(v.placeCoordinates)&&v.placeCoordinates.length===2&&v.placeCoordinates.every(Number.isFinite)&&Math.abs(v.placeCoordinates[0])<=180&&Math.abs(v.placeCoordinates[1])<=90?v.placeCoordinates:undefined,display:savedDisplay,thematic:validThematic(v.thematic),camera:{...v.camera,pitch:savedDisplay.terrain3d?v.camera.pitch??0:0},layers:savedLayers,topicId:validTopicReference(v.topicId,savedLayers),view:v.view==='world'?'world':'china'}}):[],
    layers,topicId:validTopicReference(p.topicId,layers)??(p.topicId===null?null:legacyTopic(layers)),camera:validCamera(p.camera)?{...p.camera,pitch:display.terrain3d?p.camera.pitch??0:0}:initialCamera,view:p.view==='world'?'world':'china',display,
    opacity:typeof p.opacity==='number'&&p.opacity>=0.15&&p.opacity<=0.85?p.opacity:0.48,
    thematic:validThematic(p.thematic),
    notes,collections:Array.isArray(p.collections)?p.collections.filter(c=>c&&typeof c.id==='string'&&typeof c.name==='string').slice(0,40).map(c=>({...c,name:c.name.slice(0,80),places:strings(c.places)})):[],
  }
}

export const preferencesKey = 'terra-atlas-v1'
const pendingPrefix = 'terra-atlas-pending-v1/'
const sharedFields = ['favorites','savedTopics','savedViews','books','collections','placeNames','notes','readingProgress'] as const
type SharedField = typeof sharedFields[number]
export type SavedField = Exclude<SharedField,'readingProgress'>
type Update<K extends SavedField> = Preferences[K]|((current:Preferences[K])=>Preferences[K])
type ItemChange = {field:SharedField; id:string; value:unknown; index?:number}
type Changes = {items:ItemChange[]; settings:Partial<Omit<Preferences,SharedField>>}
type Batch = {order:number; changes:Changes}
const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b)
const emptyChanges=():Changes=>({items:[],settings:{}})
const hasChanges=(changes:Changes)=>changes.items.length>0||Object.keys(changes.settings).length>0

function combineChanges(before:Changes,after:Changes):Changes {
  if(!hasChanges(before))return after
  if(!hasChanges(after))return before
  // Keep only the final intent per item during a long quota-limited session.
  const byId=new Map<string,ItemChange>()
  for(const change of [...before.items,...after.items]){
    const key=change.field+'/'+change.id,old=byId.get(key)
    if(change.field==='readingProgress'&&old&&(old.value as ReadingProgress).updatedAt>(change.value as ReadingProgress).updatedAt)continue
    byId.delete(key)
    byId.set(key,change)
  }
  return {items:[...byId.values()],settings:{...before.settings,...after.settings}}
}

function itemId(value:string|{id:string}){return typeof value==='string'?value:value.id}

function diffField(field:SharedField,before:Preferences,after:Preferences,changes:Changes){
  const entries=(data:Preferences[SharedField]):Map<string,unknown>=>Array.isArray(data)
    ? new Map(data.map(value=>[itemId(value),value])) : new Map(Object.entries(data))
  const old=entries(before[field]),next=entries(after[field])
  let index=0
  for(const [id,value] of next){
    if(!same(old.get(id),value))changes.items.push({field,id,value,...(Array.isArray(after[field])?{index}:{})})
    index++
  }
  // A tab only reports the reading positions it knows. A missing chapter record
  // in that tab is never a request to delete a newer record from another tab.
  if(field!=='readingProgress')for(const id of old.keys())if(!next.has(id))changes.items.push({field,id,value:null})
}

function applyChanges(before:Preferences,changes:Changes):Preferences {
  const next={...before,...changes.settings}
  for(const field of sharedFields){
    const updates=changes.items.filter(item=>item.field===field)
    if(!updates.length)continue
    const current=before[field]
    if(Array.isArray(current)){
      const ordered:(string|{id:string})[]=[...current]
      for(const entry of updates){
        const index=ordered.findIndex(item=>itemId(item)===entry.id)
        if(entry.value===null){
          if(index>=0)ordered.splice(index,1)
        }else{
          const value=entry.value as string|{id:string}
          if(index>=0)ordered[index]=value
          else ordered.splice(entry.index??ordered.length,0,value)
        }
      }
      Object.assign(next,{[field]:ordered})
    }else{
      const result=new Map<string,unknown>(Object.entries(current))
      for(const {id,value} of updates){
        if(value===null)result.delete(id)
        else if(field!=='readingProgress'||((result.get(id) as ReadingProgress|undefined)?.updatedAt??-1)<=(value as ReadingProgress).updatedAt)result.set(id,value)
      }
      Object.assign(next,{[field]:Object.fromEntries(result)})
    }
  }
  return next
}

function readPending(){
  const batches:{key:string;batch:Batch}[]=[]
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i)
    if(!key?.startsWith(pendingPrefix))continue
    try{
      const batch=JSON.parse(localStorage.getItem(key)!) as Batch|null
      if(batch&&Number.isFinite(batch.order)&&Array.isArray(batch.changes?.items)&&batch.changes.settings)batches.push({key,batch})
    }catch{/* Ignore a malformed record without invalidating the rest of the store. */}
  }
  return batches.sort((a,b)=>a.batch.order-b.batch.order||a.key.localeCompare(b.key))
}

function readStore(){
  const pending=readPending()
  const raw=localStorage.getItem(preferencesKey)
  let current:Preferences
  try{current=parsePreferences(JSON.parse(raw||'{}'))}catch{current={...defaults}}
  for(const {batch} of pending)current=applyChanges(current,batch.changes)
  return {current:pending.length?parsePreferences(current):current,pending,raw}
}

export function loadPreferences():Preferences {
  try{return readStore().current}catch{return {...defaults}}
}

function compact(){
  // Only the lock holder replaces the compatible snapshot. Entries appended
  // during this section have distinct keys and stay queued for the next writer.
  const {current,pending,raw}=readStore()
  // A first visit can migrate a legacy snapshot without producing a user action.
  const serialized=JSON.stringify(current)
  if(serialized!==raw)localStorage.setItem(preferencesKey,serialized)
  for(const {key} of pending)localStorage.removeItem(key)
}

let lockDatabase:Promise<IDBDatabase>|undefined
function indexedLock(action:()=>void):Promise<void>{
  // IndexedDB queues readwrite transactions on one store even on ordinary HTTP.
  if(!lockDatabase)lockDatabase=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('terra-atlas-write-lock',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('writers')
    request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();lockDatabase=undefined};resolve(db)}
    request.onerror=()=>{lockDatabase=undefined;reject(request.error)}
  })
  return lockDatabase.then(db=>new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction('writers','readwrite')
    transaction.objectStore('writers').get('snapshot').onsuccess=()=>{try{action()}catch{transaction.abort()}}
    transaction.oncomplete=()=>resolve()
    transaction.onabort=()=>reject(transaction.error)
  }))
}

function withWriteLock(action:()=>void):Promise<void>|void {
  // Some restricted contexts expose only synchronous Web Storage.
  const fallback=()=>typeof indexedDB==='undefined'?action():indexedLock(action).catch(action)
  if(globalThis.navigator?.locks)return navigator.locks.request(preferencesKey,action).catch(fallback)
  return fallback()
}

export function mergeReadingProgress(current:Preferences['readingProgress'],incoming:Preferences['readingProgress']){
  const progress={...current}
  for(const [id,value] of Object.entries(incoming))if(!progress[id]||value.updatedAt>progress[id].updatedAt)progress[id]=value
  return progress
}

function mergeImport(current:Preferences,incoming:Preferences):Preferences {
  const combine=<T extends {id:string}>(a:T[],b:T[])=>[...a,...b.filter(item=>!a.some(existing=>existing.id===item.id))].slice(0,40)
  const incomingViews=new Map(incoming.savedViews.map(view=>[view.id,view]))
  const savedViews=combine(current.savedViews,incoming.savedViews).map(view=>{
    const observation=incomingViews.get(view.id)?.observation
    return view.observation||!observation?view:{...view,observation}
  })
  const incomingBooks=new Map(incoming.books.map(book=>[book.id,book]))
  const availableViews=new Set(savedViews.map(view=>view.id))
  const books=combine(current.books,incoming.books).map(book=>{
    const imported=incomingBooks.get(book.id)
    if(!imported)return book
    const views=[...new Set([...book.views,...imported.views])].filter(id=>availableViews.has(id))
    return {...book,views}
  })
  return {...current,favorites:[...new Set([...current.favorites,...incoming.favorites])],
    savedTopics:[...new Set([...current.savedTopics,...incoming.savedTopics])],readingProgress:mergeReadingProgress(current.readingProgress,incoming.readingProgress),
    placeNames:{...current.placeNames,...incoming.placeNames},notes:{...current.notes,...incoming.notes},
    books,savedViews,collections:combine(current.collections,incoming.collections)}
}

export function createPreferenceWriter(initial:Preferences){
  let previous=initial,shared=initial,lastStored=initial,first=true,scheduled=false,retrySnapshot=false
  let unsaved:Changes=emptyChanges()
  const subscribers=new Set<()=>void>()
  function publish(next:Preferences){
    if(sharedFields.some(key=>!same(shared[key],next[key]))){
      shared=next
      for(const notify of subscribers)notify()
    }
  }
  function scheduleCompact(){
    if(scheduled)return
    scheduled=true
    try{
      const job=withWriteLock(()=>{scheduled=false;try{compact();retrySnapshot=false}catch{retrySnapshot=true}})
      job?.catch(()=>{scheduled=false;retrySnapshot=true}) // Durable pending entries are replayed on the next visit.
    }catch{scheduled=false;retrySnapshot=true}
  }
  function current(){
    try{lastStored=readStore().current}catch{/* A disabled store may still have in-memory edits. */}
    return applyChanges(lastStored,unsaved)
  }
  function refresh(event:StorageEvent){
    if(event.storageArea!==localStorage||(event.key&&event.key!==preferencesKey&&!event.key.startsWith(pendingPrefix)))return
    publish(current())
    if(event.key?.startsWith(pendingPrefix)&&event.newValue)scheduleCompact()
  }
  function write(changes:Changes){
    unsaved=combineChanges(unsaved,changes)
    try{
      const state=readStore()
      if(hasChanges(unsaved)){
        const order=Math.max(Date.now(),(state.pending.at(-1)?.batch.order??0)+1)
        const id=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('')
        localStorage.setItem(pendingPrefix+id,JSON.stringify({order,changes:unsaved}))
        const next=applyChanges(state.current,unsaved)
        lastStored=parsePreferences(next)
        unsaved=emptyChanges()
        publish(lastStored)
      }
      scheduleCompact()
      return true
    }catch{publish(current());return false}
  }
  return {
    snapshot:()=>shared,
    subscribe(notify:()=>void){
      if(!subscribers.size)window.addEventListener('storage',refresh)
      subscribers.add(notify)
      return ()=>{subscribers.delete(notify);if(!subscribers.size)window.removeEventListener('storage',refresh)}
    },
    update<K extends SavedField>(field:K,action:Update<K>):boolean{
      const latest=current(),value=typeof action==='function'?action(latest[field]):action
      const changes=emptyChanges()
      diffField(field,latest,{...latest,[field]:value},changes)
      return write(changes)
    },
    importRecords(incoming:Preferences):boolean{
      const latest=current(),next=mergeImport(latest,incoming),changes=emptyChanges()
      for(const field of sharedFields)diffField(field,latest,next,changes)
      return write(changes)
    },
    current,
    save(next:Preferences):boolean{
      const changes=emptyChanges()
      diffField('readingProgress',previous,next,changes)
      for(const key of Object.keys(next) as (keyof Preferences)[]){
        if(!sharedFields.includes(key as SharedField)&&!same(previous[key],next[key]))Object.assign(changes.settings,{[key]:next[key]})
      }
      previous=next
      if(!first&&!retrySnapshot&&!hasChanges(changes)&&!hasChanges(unsaved))return true
      first=false
      return write(changes)
    },
  }
}
