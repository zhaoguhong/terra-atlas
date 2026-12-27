import {useLabState} from '../../lib/lab-state'
import water from '../../../data/reading/explore/beijing-water.json'
import titles from '../../../data/reading/explore/activities.json'
import './CityWater.css'

const {annual,reservoirs,sources}=water
const years=annual.map(row=>row.year)
const names={miyun:'密云水库',guanting:'官厅水库'}
const views={supply:'按水源',uses:'按用途',river:'追踪再生水'}
const labels={
  supply:['地表水','地下水','再生水','南水北调水'],
  uses:['农业','工业','生活','人工生态环境补水'],
  river:['再生水总量','其中补给河湖'],
}
type View=keyof typeof views
type Place=keyof typeof names
type Selection={year:number;other:number;view:View;percent:boolean}
type Storage={year:number;place:Place}
type Annual=(typeof annual)[number]

const units='亿立方米'
const fixed=(value:number)=>(value/100).toFixed(2)
const pct=(value:number,total:number)=>(value*100/total).toFixed(1)+'%'
const width=(n:number,limit:number)=>({width:n*100/limit+'%'})
const series=(a:Annual,view:View)=>view==='river'?[a.supply[2],a.river]:a[view]
const denominator=(a:Annual,view:View)=>view==='river'?a.supply[2]:a.total
function validYear(y:number){return years.includes(y)}
function validSelection(s:Selection){
  return !!s&&validYear(s.year)&&validYear(s.other)&&s.year!==s.other&&
    (s.view==='supply'||s.view==='uses'||s.view==='river')&&typeof s.percent==='boolean'
}
function validStorage(s:Storage){return !!s&&validYear(s.year)&&(s.place==='miyun'||s.place==='guanting')}

function Notes({allocation=false}:{allocation?:boolean}){
  return <details className="cw-method">
    <summary>统计口径与原表</summary>
    {allocation?<><p>各年的水源和用途取自当年《北京市水资源公报》第 12 页。按当年配置总量计算比例。再生水的去向另见第 13 页，占比以再生水总量为分母。比例四舍五入，分项相加可能不等于 100%。</p>
      <p>年鉴表 1 注 8 说明了两份资料的统计口径差异。例如 2023 年的配置总量，公报为 40.69 亿立方米，年鉴为 40.70 亿立方米。这里五年都取公报值。</p></>:
      <p>两库的来水和蓄水均取自《2025 年北京市水务统计年鉴》表 1。可利用来水量包括调水，不能全部算成流域内降雨带来的径流。蓄水量是年末的存量，与水库能装多少水的库容有别。</p>}
    {sources.slice(allocation?0:-1).map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}
  </details>
}

// Two views of the annual total, with a separate denominator for reuse.
// The source and use totals cannot identify individual transfers between them.
function WaterAccount(){
  const [choice,set]=useLabState<Selection>('city-water',{year:2025,other:2021,view:'supply',percent:false},validSelection)
  const {year,other,view,percent}=choice
  const pair=[annual[years.indexOf(year)],annual[years.indexOf(other)]]
  const rows=pair.map(a=>series(a,view))
  const totals=pair.map(a=>denominator(a,view))
  const label=labels[view]
  const display=(value:number,index:number)=>percent?pct(value,totals[index]):fixed(value)
  const change=(which:'year'|'other',value:number)=>{
    const opposite=which==='year'?'other':'year'
    set({...choice,[which]:value,[opposite]:value===choice[opposite]?choice[which]:choice[opposite]})
  }
  const top=rows[0].indexOf(Math.max(...rows[0]))
  const changes=rows[0].map((v,i)=>v-rows[1][i])
  const largest=changes.map(Math.abs).indexOf(Math.max(...changes.map(Math.abs)))
  return <section className="reading-experiment cw-lab" aria-label="北京用水对照">
    <h3>{titles['city-water']}</h3>
    <p>同一座城市，换个年份，哪种水源增减得最多？再看看再生水里有多少补给了河湖。</p>
    <div className="cw-tabs" role="group" aria-label="比较内容">
      {(Object.keys(views) as View[]).map(v=><button key={v} type="button" aria-pressed={view===v} onClick={()=>set({...choice,view:v})}>{views[v]}</button>)}
    </div>
    <div className="cw-legend">
      {pair.map((a,i)=><label className={i?'cw-secondary':''} key={i}>
        <span>{i?'对照年份':'查看年份'}</span>
        <select aria-label={i?'对照年份':'查看年份'} value={a.year} onChange={e=>change(i?'other':'year',Number(e.target.value))}>
          {years.map(y=><option key={y} value={y}>{y} 年</option>)}
        </select>
        <strong>{fixed(totals[i])} <small>{units}</small></strong>
      </label>)}
    </div>
    <div className="cw-unit">
      <span>{view==='river'?'再生水去向':'全市配置量'} · {percent?'占比':units}</span>
      <button type="button" aria-pressed={percent} onClick={()=>set({...choice,percent:!percent})}>按占比比较</button>
    </div>
    <div className="cw-bars" aria-label="两年同尺度对比" role="list">
      {label.map((name,i)=><div role="listitem" key={name}>
        <b>{name}</b>
        {rows.map((row,j)=><div className={j?'cw-secondary':''} key={j}>
          <span className="sr-only">{pair[j].year} 年</span>
          <span className="cw-line" aria-hidden="true"><i style={width(row[i],percent?totals[j]:2000)}/></span>
          <span>{display(row[i],j)}<span className="sr-only">{!percent&&units}</span></span>
        </div>)}
      </div>)}
    </div>
    <div className="cw-result" role="status">
      {view==='river'?<>{year} 年，补给河湖的水占再生水总量的 <strong>{pct(pair[0].river,totals[0])}</strong>，{other} 年占 {pct(pair[1].river,totals[1])}。</>:
        <>{year} 年，{view==='uses'?'用水最多的是':'占比最高的水源是'}{label[top]}，占 <strong>{pct(rows[0][top],totals[0])}</strong>。{other} 年这一项占 {pct(rows[1][top],totals[1])}。按水量算，{label[largest]}变动最大，{year} 年比 {other} 年{difference(changes[largest])}。</>}
    </div>
    <p>{view==='river'?'河湖补水是再生水的一种用途，不能将它和再生水总量相加。':view==='uses'?'公报的用水量包括输水损失。生活用水还包括服务业等用水。':'公报把南水北调水单列。全市水源的占比不能用来推算某一户的自来水来源。'}</p>
    {view!=='river'&&rows.map((row,j)=>{
      const gap=totals[j]-row.reduce((n,v)=>n+v,0)
      return gap!==0&&<div className="cw-footnote" key={j}>{pair[j].year} 年各项相加比公报总量{gap>0?'少':'多'} {fixed(Math.abs(gap))} {units}，保留原表取整差额。</div>
    })}
    <Notes allocation/>
  </section>
}

function difference(amount:number){
  return amount===0?'没有变化':(amount>0?'多了 ':'少了 ')+fixed(Math.abs(amount))+' '+units
}

function Reservoir(){
  const [{place,year},select]=useLabState<Storage>('reservoirs',{place:'miyun',year:2025},validStorage)
  const {inflow,stock}=reservoirs[place]
  const index=years.indexOf(year)
  return <section className="reading-experiment cw-lab" aria-label="水库来水和蓄水对比">
    <h3>{titles.reservoirs}</h3>
    <p>选一座水库，点选年份。看一整年里来了多少水，再看年底留在库里的水比上年多了还是少了。</p>
    <div className="cw-tabs" role="group" aria-label="选择水库">
      {(Object.keys(names) as Place[]).map(p=><button type="button" key={p} aria-pressed={place===p} onClick={()=>select({place:p,year})}>{names[p]}</button>)}
    </div>
    <div className="cw-series" aria-hidden="true"><span>全年可利用来水量</span><span className="cw-secondary">年末蓄水量</span><small>单位 · {units}</small></div>
    <div className="cw-years" role="group" aria-label={names[place]+'历年水量'}>
      {years.map((y,i)=><button key={y} type="button" aria-pressed={y===year}
        aria-label={y+' 年，全年可利用来水量 '+fixed(inflow[i])+' 亿立方米，年末蓄水量 '+fixed(stock[i])+' 亿立方米'}
        onClick={()=>select({place,year:y})}>
        <b>{y}</b>
        {[inflow,stock].map((amounts,j)=><span key={j} className={j?'cw-secondary':''}>
          <span className="cw-line"><i style={width(amounts[i],3500)}/></span>{fixed(amounts[i])}
        </span>)}
      </button>)}
    </div>
    <div className="cw-result" role="status">
      {index>0?<>{year} 年，{names[place]}的可利用来水量比上年<strong>{difference(inflow[index]-inflow[index-1])}</strong>。年末蓄水量比上年末<strong>{difference(stock[index]-stock[index-1])}</strong>。</>:
        <>2021 年，{names[place]}全年可利用来水量为 {fixed(inflow[0])} {units}，年底库里存着 {fixed(stock[0])} {units}。这五年记录从这里开始，选下一年就能比较两次年末的存量。</>}
    </div>
    <Notes/>
  </section>
}

export default function CityWater({kind}:{kind:'city-water'|'reservoirs'}){
  return kind==='city-water'?<WaterAccount/>:<Reservoir/>
}
