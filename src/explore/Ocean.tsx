import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,ChevronLeft,ChevronRight,MapPin,Pause,Play,RefreshCw,Repeat2} from 'lucide-react'
import data from '../../data/reading/explore/ocean.json'
import sources from '../../data/reading/explore/ocean-sources.json'
import type {StoryProps} from './types'
import {watchPlayback} from './playback'
import {along,defaults,display,latLabel,latitude,longitude,lonLabel,missing,months,pairs,preset,profile,view,type Cells,type Pair,type Target} from './ocean/model'
import {useGrids} from './ocean/field'
import OceanMap from './ocean/Map'
import Plot from './ocean/Plot'
import './ocean/style.css'

const base=import.meta.env.BASE_URL
function readout(a:number|undefined,b:number|undefined){
  if(a===undefined||b===undefined)return '等待读数'
  return a===b?'两处读数相同':(a>b?'A 比 B 暖 ':'B 比 A 暖 ')+display(Math.abs(a-b))+'℃'
}
function mapLink(cell:number){
  const loc=new URLSearchParams({view:'world',lng:String(longitude(cell)),lat:String(latitude(cell)),z:'4.5'})
  return base+'#'+loc
}
export default function Ocean({params,update}:StoryProps){
  const requested=view(params)
  const {month}=requested
  const year=requested.custom&&params.get('year')==='1'
  const {field,fields,mask,retry}=useGrids(month,year&&!requested.cells.every(profile)?requested.cells:undefined)
  const {cells,pair,pacific,invalid,custom,lock}=view(params,mask)
  const [target,aim]=useState<Target>(0)
  const [message,say]=useState('')
  const [playing,play]=useState(false)
  const stage=useRef<HTMLDivElement>(null)
  const entry=data.pairs[pair]
  const waiting=custom&&!mask
  const loaded=months.filter(m=>!!fields[m]).length
  const failed=months.some(m=>fields[m]===null)
  const series=cells.map(cell=>profile(cell)??(loaded===12?months.map(m=>fields[m]![cell]):[]))
  const full=series.every(s=>s.length===12)
  const values=cells.map((c,i)=>series[i][month-1]??field?.[c])
  const same=latitude(cells[0])===latitude(cells[1])
  const names=cells.map((c,i)=>c===preset(pair)[i]?entry.names[i]:'自选海面')
  function change(patch:Parameters<StoryProps['update']>[0]){
    play(false)
    say('')
    update(patch)
  }
  function choose(pair:Pair,m=defaults[pair]){
    aim(0)
    change({pair,month:m,a:null,b:null,center:null,lock:null,year:null})
  }
  function pick(cell:number,byKeyboard=false,fix=lock){
    play(false)
    if(!field)return
    const other=1-target
    const next:Cells=[...cells]
    next[target]=cell
    if(fix)next[other]=along(next[other],cell)
    if(field[cell]===missing){say('这一格没有海温读数，请在有颜色的海面上选点。');return}
    if(field[next[other]]===missing){say('另一个点在这条纬线上没有读数，请换一处或取消同纬度。');return}
    if(next[0]===next[1]){say('两点落在同一格，请换一个位置。');return}
    const original=preset(pair)
    const reset=next[0]===original[0]&&next[1]===original[1]
    if(!byKeyboard)aim(target?0:1)
    change({a:reset?null:next[0],b:reset?null:next[1],lock:fix?1:null,year:!reset&&year?1:null})
  }
  function toggleLock(){
    if(!lock&&!same)pick(along(cells[target],cells[1-target]),true,true)
    else change({lock:lock?null:1})
  }
  const select=(month:number)=>change({month})
  useEffect(()=>{
    const stop=()=>{play(false);say('');aim(0)}
    window.addEventListener('hashchange',stop)
    return ()=>window.removeEventListener('hashchange',stop)
  },[])
  useEffect(()=>playing?watchPlayback(stage.current,()=>play(false)):undefined,[playing])
  useEffect(()=>{
    if(!playing)return
    if(field===null){play(false);return}
    if(!field)return
    const timer=window.setTimeout(()=>{
      if(!document.hidden)update({month:month%12+1})
    },1500)
    return ()=>window.clearTimeout(timer)
  },[playing,field,month,update])

  return <div className="oc">
    <nav className="oc-regions" aria-label="海域对照">
      {pairs.map(p=><button key={p} aria-pressed={pair===p&&!custom} onClick={()=>choose(p)}>{data.pairs[p].label}</button>)}
    </nav>
    <div className="oc-main">
      <section className="oc-atlas" aria-label="全球逐月海温" ref={stage}>
        <div className="oc-months">
          <button aria-label={playing?'暂停逐月播放':'逐月播放'} disabled={field===null} onClick={()=>{say('');play(v=>!v)}}>
            {playing?<Pause size={18}/>:<Play size={18}/>}
          </button>
          <button aria-label="上一个月" onClick={()=>select((month+10)%12+1)}><ChevronLeft size={18}/></button>
          <b>{month} 月</b>
          <input aria-label="月份" type="range" min="1" max="12" value={month} aria-valuetext={month+' 月'} onChange={e=>select(+e.target.value)}/>
          <button aria-label="下一个月" onClick={()=>select(month%12+1)}><ChevronRight size={18}/></button>
          <button className="oc-center" aria-label={'改为'+(pacific?'大西洋':'太平洋')+'居中'} onClick={()=>change({center:pacific?'atlantic':'pacific'})}>
            <Repeat2 size={18}/><span>改为{pacific?'大西洋':'太平洋'}居中</span>
          </button>
        </div>
        <OceanMap month={month} field={field} cells={cells} pacific={pacific} retry={retry} target={target} pick={pick} lock={lock}/>
        <div className="oc-tools">
          <label><input type="checkbox" checked={lock} onChange={toggleLock} disabled={!field}/>同纬度选点</label>
          <span>点海面移动 <b>{target?'B':'A'}</b> 点</span>
          {(custom||lock||invalid)&&<button onClick={()=>choose(pair,month)}>还原两点</button>}
        </div>
        <p className="oc-message" role="status">{message||(invalid?'链接里的点位无效，已显示'+entry.label+'的示例。':'')}</p>
        <div className="oc-cells" role="group" aria-label="选择要移动的点" aria-live={playing?'off':'polite'}>
          {cells.map((cell,i)=><button className={'oc-point-'+i} key={i} aria-pressed={target===i}
            aria-label={'移动 '+(i?'B':'A')+' 点，'+names[i]+' '+latLabel(cell)+' '+lonLabel(cell)+' '+(values[i]==null?'':display(values[i])+'℃')}
            onClick={()=>{aim(i as Target);play(false);say('')}}>
            <span><i>{i?'B':'A'}</i>{names[i]}</span>
            <strong>{values[i]==null?'…':display(values[i])+'℃'}</strong>
            <small>{latLabel(cell)} <wbr/>{lonLabel(cell)}</small>
          </button>)}
        </div>
        <div className="oc-foot">
          <span>1991—2020 年月平均 · NOAA OISST</span>
          {!waiting&&cells.map((cell,i)=>Math.abs(latitude(cell))<=85&&<a key={i} href={mapLink(cell)}>
            <MapPin size={14}/>地图看 {i?'B':'A'} 点
          </a>)}
        </div>
      </section>
      <section className="oc-chart" aria-label="两点全年比较">
        <div className="oc-result" aria-live={playing?'off':'polite'} aria-atomic="true">
          <span>{month} 月 · {same?latLabel(cells[0]):'两个纬度'}</span>
          <h2>{readout(values[0],values[1])}</h2>
        </div>
        <div className="oc-chart-head"><strong>逐月海温 <small>℃</small></strong>
          <span className="oc-point-0"><i/>A</span><span className="oc-point-1"><i/>B</span>
        </div>
        {full?<Plot series={series} month={month} select={select}/>:<div className="oc-request">
          {year&&failed?<><p role="status">部分月份没有载入，已保留 {loaded} 个月的读数。</p><button onClick={retry}><RefreshCw size={16}/>重试缺少的月份</button></>:
            year?<p role="status">正在载入全年海温… {loaded} / 12</p>:<>
              <p>选好两点后，看看哪几个月的温差最大。</p>
              <button disabled={!field} onClick={()=>change({year:1})}>查看全年曲线</button>
              <small>还需下载约 {((12-loaded)*.125).toFixed(1)} MB，可重复选点比较。</small>
            </>}
          {year&&<button onClick={()=>change({year:null})}>取消加载全年</button>}
        </div>}
        {custom?<p>两点可以在不同纬度。勾选“同纬度选点”，要移动的点会先移到另一点所在的纬线上。</p>:
          <p>点曲线或月份比较两地。{entry.compare[0]} 月到 {entry.compare[1]} 月，哪一处的变化更大？</p>}
      </section>
    </div>
    <section className="oc-text">
      <div>
        <span>{entry.label} · {entry.names.join('与')}</span>
        <h2>{entry.title}</h2>
        <div className="oc-compare">{entry.compare.map(m=>{
          const [a,b]=preset(pair).map(c=>profile(c)![m-1])
          return <button key={m} aria-pressed={!custom&&month===m} onClick={()=>choose(pair,m)}>
            {custom?'看示例 · ':''}{m} 月　{display(a)}℃ / {display(b)}℃
          </button>
        })}</div>
        <p>{entry.text}</p><p>{entry.follow}</p>
        <a href={base+'topics/'+entry.href}>{entry.reading} <ArrowUpRight size={16}/></a>
      </div>
      <aside>
        <h3>这些读数代表什么？</h3>
        <p>{data.storyGuide}</p>
        <p>海面温度综合了卫星、浮标和船舶等资料。每格经纬度各占 0.25°，位置标在格子中心。先把海温取到 0.1℃，再计算两点的差值。</p>
        <p>盐分使海水能在 0℃ 以下保持液态。冰区边缘有些温度来自海冰密集度估算，不能靠颜色判断海冰边界。灰色格子没有读数。</p>
        <p id="oc-keys">用键盘选点时，先选择 A 或 B，再把焦点移到地图。方向键每次移动 0.25°，按住 Shift 移动 5°。锁定纬度时，上下键同时移动两点。</p>
        <details><summary>数据、方法与参考资料</summary>
          <ul>{[...sources.sources,...data.sources].map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a></li>)}</ul>
          {sources.sources.map(s=>s.attribution&&<small key={s.url}>{s.attribution}</small>)}
        </details>
      </aside>
    </section>
  </div>
}
