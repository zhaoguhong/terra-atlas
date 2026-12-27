import {useMemo,useRef,useState} from 'react'
import {ArrowLeftRight,X} from 'lucide-react'
import {knowledge,categoryInfo} from '../lib/catalog'
import {withPlaceFacts} from '../lib/place-facts'
import {climateReference,distanceKm,climateForCard,climateReferenceNote,monthlyUnavailable,numberText,useLocalJson} from '../lib/learning'
import type {ClimatePlace,ClimateSeries,Knowledge} from '../types'
import ClimateChart from './ClimateChart'
import CountryContext from './CountryContext'
import bindings from '../data/feature-bindings.json'

export default function ComparePanel({ids,additionalPlaces,showingMap,month,setMonth,onResume,onChange,onClose,onLocate,onFindClimate}:{month:number;setMonth:(month:number)=>void;onFindClimate:(id:string)=>void;showingMap:boolean;onResume:()=>void;ids:string[];additionalPlaces:Knowledge[];onChange:(ids:string[])=>void;onClose:()=>void;onLocate:(card:Knowledge)=>void}){
  const monthly=useLocalJson<ClimateSeries>('data/learning-climate.json')
  const [queries,setQueries]=useState(['',''])
  const chooser=useRef<HTMLDetailsElement>(null)
  const lastPlace=useRef<HTMLButtonElement|null>(null)
  const resumeButton=useRef<HTMLButtonElement|null>(null)
  const options=useMemo(()=>[...new Map([...(monthly.data?.places||[]).map(climateReference),...knowledge,...additionalPlaces].map(card=>[card.id,card])).values()],[monthly.data,additionalPlaces])
  const [a,b]=ids.map(id=>{
    const card=options.find(k=>k.id===id)
    return card&&withPlaceFacts(card)
  })
  const [ma,mb]=[a,b].map(k=>k?climateForCard(monthly.data,k):null)
  const notes=[a&&ma&&climateReferenceNote(a,ma),b&&mb&&climateReferenceNote(b,mb)]
  const missing=[a,b].map(card=>card&&monthlyUnavailable(monthly.data,card)?'所在格网资料不全':'暂无附近月表')
  const temperatures=[...(ma?.temperature||[]),...(mb?.temperature||[])],rain=[...(ma?.precipitation||[]),...(mb?.precipitation||[])]
  const scale={lo:Math.floor((Math.min(...temperatures,0)-3)/10)*10,hi:Math.ceil((Math.max(...temperatures,10)+3)/10)*10,maxP:Math.max(100,Math.ceil(Math.max(...rain,0)/100)*100)}
  function choosePair(next:string[]){
    onChange(next)
    if(next[0]&&next[1]){
      if(chooser.current)chooser.current.open=false
      requestAnimationFrame(()=>chooser.current?.querySelector('summary')?.focus({preventScroll:true}))
    }
  }
  function annual(place:ClimatePlace){return {temperature:place.temperature.reduce((s,v)=>s+v,0)/12,rain:place.precipitation.reduce((s,v)=>s+v,0),range:Math.max(...place.temperature)-Math.min(...place.temperature)}}
  return <>{showingMap&&<button ref={resumeButton} className="compare-map-return panel" onClick={()=>{onResume();requestAnimationFrame(()=>lastPlace.current?.focus({preventScroll:true}))}}><ArrowLeftRight size={16}/>返回两地对比</button>}
  <aside className="compare-panel panel" hidden={showingMap} aria-label="两地对比">
    <div className="knowledge-top"><span><ArrowLeftRight size={14}/>两地对比</span><button className="icon-button" aria-label="关闭对比" onClick={onClose}><X size={18}/></button></div>
    <div className="compare-scroll">
      {(!a||!b)&&<p className="data-caption">选择两个地方，对照位置、专属解释和可用月气候。地图可以在两处之间自由切换。</p>}
      {!ids.some(Boolean)&&<div className="compare-examples" role="group" aria-label="对比示例">
        <button disabled={!monthly.data} onClick={()=>choosePair(['climate-place-chengdu','climate-place-lhasa'])}><strong>成都与拉萨</strong><small>年均温和年降水</small></button>
        <button disabled={!monthly.data} onClick={()=>choosePair(['climate-place-beijing','climate-place-sydney'])}><strong>北京与悉尼</strong><small>南北半球的季节</small></button>
        <button onClick={()=>choosePair(['yangtze','yellow-river'])}><strong>长江与黄河</strong><small>干流长度和入海海域</small></button>
      </div>}
      {!ids.every(Boolean)&&<button className="text-button" onClick={()=>onFindClimate(ma?.id??'climate-place-beijing')}>按条件找地方</button>}
      <details ref={chooser} className="compare-chooser" open={!a||!b}><summary>{a&&b?`更换对比地点 · ${a.name} / ${b.name}`:'选择对比地点'}</summary><div className="compare-picker">{[0,1].map(index=><label key={index} className="compare-select">{index?'地点 B':'地点 A'}<input type="search" aria-label={`筛选对比地点 ${index?'B':'A'}`} placeholder="输入名称缩小范围" value={queries[index]} onChange={event=>setQueries(current=>current.map((value,i)=>i===index?event.target.value:value))}/><select aria-label={`对比地点 ${index?'B':'A'}`} value={ids[index]||''} onChange={e=>{const next=[...ids];next[index]=e.target.value;choosePair(next)}}><option value="">选择一个地方</option>{options.filter(k=>k.category!=='climate'&&(k.id===ids[index]||!queries[index].trim()||[k.name,k.englishName,...k.aliases].join(' ').toLocaleLowerCase().includes(queries[index].trim().toLocaleLowerCase()))).sort((left,right)=>Number(right.category===([b,a][index]?.category))-Number(left.category===([b,a][index]?.category))).map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select></label>)}</div></details>
      {(!a||!b)&&<p className="compare-empty" role="status">{a||b?'再选一个地点；同类地点排在前面，方便比较。':'先选两个想了解的地方，可按中文或英文名称筛选。'}</p>}
      {a&&b&&<section className="compare-overview" aria-label="两地差异摘要"><h3>先看关键差异</h3><table><thead><tr><th scope="col">观察项</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th></tr></thead><tbody>
        <tr><th scope="row">定位点坐标</th>{[a,b].map((card,index)=><td key={index}>{Math.abs(card.coordinates[1]).toFixed(1)}°{card.coordinates[1]<0?'S':'N'}，{Math.abs(card.coordinates[0]).toFixed(1)}°{card.coordinates[0]<0?'W':'E'}</td>)}</tr>
        {a.facts.filter(fact=>b.facts.some(other=>other.label===fact.label&&other.value!==fact.value)).slice(0,4).map(fact=><tr key={fact.label}><th scope="row">{fact.label}</th><td>{fact.value}</td><td>{b.facts.find(other=>other.label===fact.label)!.value}</td></tr>)}
        <tr><th scope="row">月表参考点</th>{[ma,mb].map((place,index)=><td key={index}>{place?.name||(monthly.data?missing[index]:monthly.error?'月表读取失败':'正在读取月表')}{notes[index]&&<p className="data-caption">{notes[index]}</p>}</td>)}</tr>
        {(ma||mb)&&<tr><th scope="row">年均温</th>{[ma,mb].map((place,index)=><td key={index}>{place?annual(place).temperature.toFixed(1)+' °C':'—'}</td>)}</tr>}
        {(ma||mb)&&<tr><th scope="row">年降水</th>{[ma,mb].map((place,index)=><td key={index}>{place?numberText(annual(place).rain)+' mm':'—'}</td>)}</tr>}
      </tbody></table><p className="data-caption">气温和降水采用 1991–2020 年的格网平均值。没有专属月表时，取 150 千米内最近的城市或科考站作参考。已核实所在格网资料不全的地点保留空缺。单个格网的平均值不代表整个国家、山脉或流域。横线表示缺少月表。</p></section>}
      {ma&&mb&&<section className="compare-month">
        <label>逐月对照 <strong>{month} 月</strong>
          <input type="range" min="1" max="12" value={month} aria-label="对照月份" aria-valuetext={month+'月'} onChange={event=>setMonth(Number(event.target.value))}/>
        </label>
        <div className="month-readings">{[ma,mb].map((place,i)=><div key={i}><b>{place.name}</b><span>均温 {place.temperature[month-1].toFixed(1)} °C</span><span>降水 {place.precipitation[month-1].toFixed(1)} mm</span></div>)}</div>
        <div className="compare-columns month-charts">{[ma,mb].map((place,i)=><ClimateChart key={i} place={place} scale={scale} month={month} compact/>)}</div>
      </section>}
      <div className="compare-columns">{[a,b].map((card,index)=><section key={index}>
        {card&&<><button className="compare-place" onClick={event=>{lastPlace.current=event.currentTarget;onLocate(card);requestAnimationFrame(()=>resumeButton.current?.focus({preventScroll:true}))}}><span style={{color:categoryInfo[card.category].color}}>{categoryInfo[card.category].name}</span><strong>{card.name}</strong><small>{card.coordinates[1].toFixed(1)}°纬度 · 在地图上看</small></button><p>{card.summary}</p>
        {[ma,mb][index]?<>{(!a||!b)&&notes[index]&&<p className="data-caption">{notes[index]}</p>}{(!ma||!mb)&&<ClimateChart place={[ma,mb][index]!} scale={scale} compact/>}</>:monthly.data&&<p className="data-caption">{monthlyUnavailable(monthly.data,card)?'所在格网资料不全，保留当地气候图的空缺。':'定位点 150 千米内暂无月气候参考点。'}可以继续比较位置与已有资料。</p>}
        <details className="compare-details"><summary>位置、基本资料与地区解释</summary><dl className="facts">{card.facts.slice(0,4).map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl><p>{card.formation}</p>
        {(card.id.startsWith('country-')||(bindings as Record<string,string[]>)[card.id]?.some(id=>id.startsWith('country-')))&&<CountryContext countryId={card.id.startsWith('country-')?card.id:(bindings as Record<string,string[]>)[card.id].find(id=>id.startsWith('country-'))!}/>}</details></>}
      </section>)}</div>
      {a&&b&&<div className="comparison-insight"><strong>一起观察</strong><p>{a.name}和{b.name}各取表中一个定位点，两点间的大圆距离约为 {numberText(distanceKm(a.coordinates,b.coordinates),' km')}，定位点纬度相差 {Math.abs(a.coordinates[1]-b.coordinates[1]).toFixed(1)}°。结合海陆位置和地形，思考差异来自哪些因素。</p>{ma&&mb&&<p>参考网格年均温约 {annual(ma).temperature.toFixed(1)} / {annual(mb).temperature.toFixed(1)} °C；年降水约 {numberText(annual(ma).rain)} / {numberText(annual(mb).rain)} mm。数值为1991–2020月均资料汇总，比较本身不能证明某个因素的因果作用。</p>}</div>}
      {monthly.error&&<p className="resource-error">{monthly.error}<button onClick={monthly.retry}>重试月表</button></p>}
    </div>
  </aside></>
}
