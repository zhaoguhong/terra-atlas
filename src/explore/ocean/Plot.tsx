import {useId} from 'react'
import {display,months} from './model'

type Props={series:number[][];month:number;select:(month:number)=>void}
const x=(m:number)=>m*32+16
export default function Plot({series,month,select}:Props){
  const label=useId()
  const [a,b]=series
  const gaps=months.map(m=>Math.abs(a[m-1]-b[m-1]))
  const minGap=Math.min(...gaps),maxGap=Math.max(...gaps)
  const far=gaps.indexOf(maxGap)+1,near=gaps.indexOf(minGap)+1
  const low=50*Math.floor(Math.min(...a,...b)/50),high=Math.max(low+100,50*Math.ceil(Math.max(...a,...b)/50))
  const y=(value:number)=>162-(value-low)*144/(high-low)
  const step=high-low>250?100:50
  const guides=Array.from({length:1+Math.floor((high-low)/step)},(_,i)=>low+i*step)
  if(guides.at(-1)!==high)guides.push(high)
  return <>
    <svg className="oc-plot" viewBox="0 0 416 202" role="img" aria-labelledby={label}
      onClick={e=>{
        const rect=e.currentTarget.getBoundingClientRect()
        const m=Math.floor((e.clientX-rect.left)*13/rect.width)
        if(m>=1&&m<=12)select(m)
      }}>
      <title id={label}>A、B 两点的逐月海温，单位摄氏度。{month} 月分别为 {display(a[month-1])} 和 {display(b[month-1])}。可展开下方数据表。</title>
      <rect x={x(month)-15} width="30" y="3" height="195" rx="8" fill="var(--surface-alt)"/>
      {guides.map(v=><g key={v}>
        <path d={`M32 ${y(v)}H416`} stroke="var(--line)"/>
        <text x="25" y={y(v)+5} textAnchor="end">{v/10}</text>
      </g>)}
      <path d={`M${x(month)} ${y(a[month-1])}V${y(b[month-1])}`} stroke="var(--ink-muted)" strokeDasharray="3 3"/>
      {series.map((row,i)=><path key={i} d={'M'+row.map((v,m)=>x(m+1)+' '+y(v)).join('L')}
        stroke={`var(--oc-${i})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={i?'6 5':undefined} fill="none"/>)}
      {months.map(m=>{
        const radius=month===m?7:4
        return <g key={m}>
          <text x={x(m)} y="191" textAnchor="middle" fontWeight={month===m?800:400}>{m}</text>
          <rect x={x(m)-radius} y={y(b[m-1])-radius} width={radius*2} height={radius*2}
            fill="var(--surface)" stroke="var(--oc-1)" strokeWidth="2.5"/>
          <circle cx={x(m)} cy={y(a[m-1])} r={radius-1} fill="var(--oc-0)" stroke="var(--surface)" strokeWidth="1"/>
        </g>
      })}
    </svg>
    <div className="oc-range">
      {minGap===maxGap?<span>每月相差 {display(maxGap)}℃</span>:<>
        <button onClick={()=>select(far)}>相差最大 <b>{far} 月 · {display(maxGap)}℃</b></button>
        <button onClick={()=>select(near)}>相差最小 <b>{near} 月 · {display(minGap)}℃</b></button>
      </>}
    </div>
    <details className="oc-table">
      <summary>查看逐月数据表</summary>
      <table aria-label="两点逐月海面温度和温差，单位摄氏度">
        <thead><tr><th>月份</th><th>A (℃)</th><th>B (℃)</th><th>温差 (℃)</th></tr></thead>
        <tbody>{months.map(m=><tr key={m} data-active={m===month}>
          <th scope="row"><button aria-pressed={m===month} onClick={()=>select(m)}>{m} 月</button></th>
          <td>{display(a[m-1])}</td><td>{display(b[m-1])}</td><td>{display(gaps[m-1])}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>
}
