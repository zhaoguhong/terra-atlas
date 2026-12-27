import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {ArrowRight,PencilLine,Trash2,Upload} from 'lucide-react'
import {createPreferenceWriter,loadPreferences,recordLimit,type PreferenceWriter} from '../lib/storage'
import type {RouteData,SavedRoute} from '../lib/route-data'
import {routeDistance} from '../lib/measure'
import {coordinateLabel,formatRouteKm} from '../lib/route-profile'
import {parseRouteGeoJson} from '../lib/route-export'
import './RouteLibrary.css'

type Props={
  open:boolean
  records?:PreferenceWriter
  current?:RouteData
  savedId?:string
  defaultName:string
  onSave:(id:string)=>void
  onOpen:(route:RouteData|SavedRoute)=>void
}
type Decision={kind:'rename'|'replace'|'delete';route:SavedRoute}
const changedMessage='这条路线已在其他页面更改或删除，请核对列表后再试。'
const sameRoute=(a:RouteData,b:RouteData)=>JSON.stringify(a.points)===JSON.stringify(b.points)&&JSON.stringify(a.km)===JSON.stringify(b.km)
const unchanged=(items:SavedRoute[],before:SavedRoute)=>items.some(route=>
  route.id===before.id&&route.name===before.name&&sameRoute(route,before))
const distance=({points}:RouteData)=>formatRouteKm(routeDistance(points.map(p=>p.coordinate)))+' 公里'
const pins=({km}:RouteData)=>km.length?km.map((value,i)=>(i?'乙 ':'甲 ')+formatRouteKm(value)+' 公里').join(' · '):'未固定选点'

export default function RouteLibrary({open,records,current,savedId,defaultName,onSave,onOpen}:Props){
  // The standalone planner loads the collection only on first use. Keep
  // in-memory edits when storage is unavailable and the dialog is reopened.
  const [writer]=useState(()=>records??createPreferenceWriter(loadPreferences()))
  const {savedRoutes}=useSyncExternalStore(writer.subscribe,writer.snapshot,writer.snapshot)
  const input=useRef<HTMLInputElement>(null)
  const routeName=useRef<HTMLInputElement>(null)
  const [message,setMessage]=useState('')
  const [temporary,setTemporary]=useState(false)
  const [decision,setDecision]=useState<Decision>()
  const replacement=decision?.kind==='replace'?decision.route:undefined
  const [loading,setLoading]=useState(false)
  const [saving,setSaving]=useState(false)
  useEffect(()=>{
    if(open){
      setMessage('')
      setDecision(undefined)
      input.current?.closest('dialog')?.scrollTo(0,0)
    }
  },[open])
  useEffect(()=>{
    if(!saving&&decision&&!unchanged(savedRoutes,decision.route)){
      setDecision(undefined)
      setMessage(changedMessage)
    }
  },[decision,savedRoutes,saving])

  // A confirmation applies to the exact snapshot the reader saw. Also
  // check inside update, before a delayed storage event reaches this tab.
  async function commit(before:SavedRoute|undefined,after:SavedRoute|undefined,success:string){
    const element=input.current
    setSaving(true)
    setMessage('正在保存…')
    try{
      const ok=await writer.updateRoutes(items=>{
        if(before&&!unchanged(items,before))throw new Error(changedMessage)
        if(!after)return items.filter(item=>item.id!==before!.id)
        if(after.name!==before?.name&&items.some(item=>item.name===after.name))throw new Error('已有同名路线，请换个名字。')
        if(before)return items.map(item=>item.id===before.id?after:item)
        return [after,...items]
      })
      setTemporary(!ok)
      if(element!==input.current||!element?.closest('dialog')?.open)return
      setDecision(undefined)
      setMessage(ok?success:'')
      if(after&&(!before||decision?.kind==='replace'))onSave(after.id)
      if(before&&after&&before.id===savedId&&routeName.current?.value.trim()===before.name){
        routeName.current.value=after.name
      }
    }catch(error){
      if(element===input.current)setMessage(error instanceof Error?error.message:'未能保存路线。')
    }finally{setSaving(false)}
  }
  function save(name:string){
    if(!current||!name)return
    const matches=savedRoutes.filter(route=>route.name===name)
    if(matches.length){
      const existing=matches.length===1?matches[0]:matches.find(route=>route.id===savedId)
      if(!existing){setMessage('有多条同名路线，请先重命名或换个名字保存。');return}
      if(sameRoute(existing,current)){setMessage('已有同名路线，地点和剖面选点都相同。');return}
      setDecision({kind:'replace',route:existing})
      setMessage('已有同名路线。确认更新会替换原来的地点和剖面选点，换个名字保存可保留两条。')
      return
    }
    const id='route-'+crypto.getRandomValues(new Uint32Array(4)).join('-')
    commit(undefined,{id,name,...current},'已保存「'+name+'」')
  }
  async function readFile(file:File){
    const element=input.current
    if(file.size>1024*1024){setMessage('文件超过 1 MiB，当前路线未改动。');return}
    setLoading(true)
    try{
      const route=parseRouteGeoJson(await file.text())
      if(element!==input.current||!element?.closest('dialog')?.open)return
      if(route)onOpen(route)
      else setMessage('未找到完整的编号路线点，请使用山河图导出的 GeoJSON。当前路线未改动。')
    }catch{setMessage('文件读取失败，当前路线未改动。')}
    finally{setLoading(false)}
  }
  if(!open)return null
  return <fieldset disabled={saving||loading} aria-busy={saving||loading}>
    {current?<form onSubmit={event=>{
      event.preventDefault()
      save(routeName.current!.value.trim())
    }}>
      <label htmlFor="planner-save-name">保存当前路线{current.km.length>0?'和剖面选点':''}</label>
      <div>
        <input ref={routeName} id="planner-save-name" aria-label="路线名称" name="name" required pattern=".*\S.*" maxLength={80}
          defaultValue={savedRoutes.find(route=>route.id===savedId)?.name??defaultName} placeholder="给路线起个名字" autoComplete="off"
          onInput={()=>{setDecision(undefined);setMessage('')}}/>
        <button type="submit">保存路线</button>
      </div>
    </form>:<p>选好起点和终点后，可以在这里保存路线。</p>}
    <p>路线保存在当前浏览器，可在「收藏」里导出备份。打开路线时会重新读取高程。</p>
    {temporary&&<p role="alert">浏览器未能写入记录，修改仅在本页有效。离开前可导出 GeoJSON 留存路线。</p>}
    {savedRoutes.length>recordLimit&&<p role="alert">不同页面的路线合计超过 {recordLimit} 条。请先打开需要保留的路线并导出 GeoJSON，再删除多余的记录。</p>}
    <div role="status">{message}</div>
    {replacement&&current&&<section className="route-library-update">
      <b>更新「{replacement.name}」</b>
      {[replacement,current].map((item,i)=><details key={i}>
        <summary>
          <b>{i?'现在':'原来'}</b>　{distance(item)} · {item.points.length} 个地点
          <span>{item.points.map(p=>p.name).join(' → ')}</span>
          <span>{pins(item)}</span>
        </summary>
        <ol>{item.points.map(({name,coordinate},n)=><li key={n}>{name} · {coordinateLabel(coordinate)}</li>)}</ol>
      </details>)}
      <div className="route-library-confirm">
        <button onClick={()=>{setDecision(undefined);setMessage('');routeName.current?.select()}}>取消</button>
        <button onClick={()=>commit(replacement,{...replacement,...current},'已更新「'+replacement.name+'」')}>确认更新</button>
      </div>
    </section>}
    <div className="route-library-list">
      {savedRoutes.length>0&&<h3>已保存 · {savedRoutes.length} / {recordLimit}</h3>}
      {savedRoutes.map(route=><div key={route.id}>
        {decision?.route.id===route.id&&decision.kind==='rename'?<form className="route-library-rename" onSubmit={event=>{
          event.preventDefault()
          const name=String(new FormData(event.currentTarget).get('rename')).trim()
          if(name)commit(decision.route,{...decision.route,name},'已重命名为「'+name+'」')
        }}>
          <label htmlFor="planner-rename">重命名「{route.name}」</label>
          <div>
            <input id="planner-rename" aria-label="新路线名称" autoFocus name="rename" required pattern=".*\S.*" maxLength={80} defaultValue={route.name} autoComplete="off"/>
            <button type="button" onClick={()=>{setDecision(undefined);setMessage('')}}>取消</button>
            <button type="submit">确认改名</button>
          </div>
        </form>:decision?.route.id===route.id&&decision.kind==='delete'?<div className="route-library-confirm">
          <span>删除「{route.name}」？</span>
          <button onClick={()=>setDecision(undefined)}>取消</button>
          <button onClick={()=>commit(decision.route,undefined,'已删除「'+route.name+'」')}>确认删除</button>
        </div>:<>
          <button aria-label={'打开路线 '+route.name} onClick={()=>onOpen(route)}>
            <span><b>{route.name}</b>
              <small>{route.points[0].name} → {route.points.at(-1)!.name}</small>
              <small className="route-library-facts">
                <span>{distance(route)}</span><span>{route.points.length} 个地点</span>
                {route.km.length>0&&<span>{route.km.length} 个选点</span>}
              </small>
            </span>
            <ArrowRight size={16}/>
          </button>
          <button aria-label={'重命名路线 '+route.name} title="重命名路线" onClick={()=>{setDecision({kind:'rename',route});setMessage('')}}><PencilLine size={16}/></button>
          <button aria-label={'删除路线 '+route.name} title="删除路线" onClick={()=>{setDecision({kind:'delete',route});setMessage('')}}><Trash2 size={16}/></button>
        </>}
      </div>)}
    </div>
    <footer>
      <button className="planner-add" onClick={()=>input.current?.click()}><Upload size={15}/>导入 GeoJSON</button>
      <input ref={input} type="file" aria-label="导入路线文件" accept=".geojson,.json,application/geo+json,application/json" hidden onChange={event=>{
        const file=event.currentTarget.files?.[0]
        event.currentTarget.value=''
        if(file)void readFile(file)
      }}/>
      <p>读取山河图导出的编号地点，按顺序沿球面重新连线。导入后可撤销。</p>
    </footer>
  </fieldset>
}
