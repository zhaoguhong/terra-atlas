import type {KeyboardEvent} from 'react'
import {display,level,months,peak,places,scales,type Choose,type Mode,type Sample} from './model'

const cities=places.map(city=>({city,target:city,warm:peak(city.temp),wet:peak(city.rain)}))

export function Legend({mode}:{mode:Mode}){
  const {title,unit,cuts,paint}=scales[mode]
  return <div className="cs-legend">
    <span>{title} · {unit}</span>
    <div className="cs-ramp" aria-hidden="true">
      {paint.map((color,i)=><i key={color} style={{background:color}}>
        {i>0&&<b>{cuts[i-1]}</b>}
      </i>)}
    </div>
  </div>
}

export function Calendar({choose,sample,mode,month}:{choose:Choose;sample?:Sample;mode:Mode;month:number}){
  const custom=sample&&!cities.some(row=>row.city.index===sample.index)
  const rows=sample&&custom?[...cities,{city:{...sample,name:'自选点'},target:sample.index,
    warm:peak(sample.temp),wet:peak(sample.rain)}]:cities
  const active=rows.findIndex(row=>row.city.index===sample?.index)
  function keyMove(event:KeyboardEvent<HTMLButtonElement>,y:number,m:number){
    const delta=({ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0],
      Home:[0,1-m],End:[0,12-m]} as Record<string,number[]>)[event.key]
    if(!delta||event.metaKey||event.altKey||event.ctrlKey)return
    event.preventDefault()
    const r=y+delta[0],next=m+delta[1]
    if(!rows[r]||next<1||next>12)return
    event.currentTarget.closest('table')?.tBodies[0].rows[r].cells[next].querySelector('button')?.focus()
    choose(rows[r].target,next)
  }
  return <table className="cs-calendar" aria-label={'从北到南，十地逐月'+scales[mode].title+'，可用方向键移动'}>
    <thead><tr>
      <th scope="col">月份</th>
      {months.map(m=><th key={m} scope="col" aria-current={m===month}>{m}</th>)}
    </tr></thead>
    <tbody>{rows.map(({city,target,warm,wet},r)=><tr key={city.index} className={active===r?'cs-focus':''}>
      <th scope="row">{city.name}</th>
      {months.map(m=>{
        const n=city[mode][m-1],l=level(mode,n),hot=warm.includes(m),rainy=wet.includes(m)
        const name=city.name+' '+m+' 月，均温 '+display(city.temp[m-1])+'℃，降水量 '+display(city.rain[m-1])+' 毫米'+
          (hot?'，最暖月':'')+(rainy?'，降水最多':'')
        return <td key={m} className={m===month?'cs-current':''}><button tabIndex={Math.max(active,0)===r&&m===month?0:-1}
          aria-pressed={active===r&&m===month} aria-label={name} title={name}
          style={{backgroundColor:scales[mode].paint[l],color:(mode==='temp'?l<3||l>6:l>=5)?'#fff':'#102021'}}
          onKeyDown={e=>keyMove(e,r,m)} onClick={()=>choose(target,m)}>
          {hot&&<i className="cs-hot"/>}{rainy&&<i className="cs-wet"/>}
        </button></td>
      })}
    </tr>)}</tbody>
  </table>
}

export function Peaks({sample,month,go}:{sample:Sample;month:number;go:(m:number,mode:Mode)=>void}){
  const temp=peak(sample.temp),rain=peak(sample.rain)
  const same=temp.some(m=>rain.includes(m))
  const distance=Math.min(...temp.flatMap(a=>rain.map(b=>Math.abs(a-b))).map(n=>Math.min(n,12-n)))
  return <div className="cs-peaks">
    {([['temp','最暖月',temp],['rain','降水最多',rain]] as const).map(([mode,title,list])=>{
      const next=list[(list.indexOf(month)+1)%list.length]
      return <button aria-label={'查看'+title+' '+next+' 月'} key={mode} onClick={()=>go(next,mode)}>
        <span><i className={mode==='temp'?'cs-hot':'cs-wet'}/>{title}</span>
        <b>{list.join('、')} 月</b>
        <span>{display(sample[mode][next-1])}{scales[mode].unit}</span>
      </button>
    })}
    <p>{same?'同一个月':(temp.length+rain.length>2?'最近':'')+'相隔 '+distance+' 个月'}</p>
  </div>
}
