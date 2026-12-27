import {useId,type ReactNode} from 'react'
import './SectionSketch.css'

type Arrow={d:string;tone?:'wind'|'cold'|'heat'|'rock'}
type Tag={x:number;y:number;text:string;leader?:string}

// All drawings are process diagrams. No geographic features or measurements
// are projected into these coordinate systems.
export function Sketch({label,tags,arrows,children}:{label:string;tags:Tag[];arrows:Arrow[];children:ReactNode}){
  const id=useId().replace(/[^a-z0-9]/gi,'')
  return <svg className="sec-picture" viewBox="0 0 460 248" role="img" aria-label={label}>
    <defs>{['wind','cold','heat','rock'].map(tone=>
      <marker key={tone} id={id+tone} viewBox="0 0 10 10" markerWidth={4} markerHeight={4} refX={8} refY={5} orient="auto">
        <path d="M0 0L10 5L0 10L2 5Z" fill={`var(--sec-${tone})`}/>
      </marker>)}</defs>
    {children}
    {arrows.map(({d,tone='rock'},i)=><path key={i} d={d} stroke={`var(--sec-${tone})`} markerEnd={`url(#${id}${tone})`}
      fill="none" strokeWidth="4" strokeLinecap="round"/>)}
    {tags.map(({x,y,text,leader})=><g key={x+'-'+y}>
      {leader&&<path d={leader} fill="none" stroke="var(--ink)" strokeWidth="1.5"/>}
      <text x={x} y={y} textAnchor="middle">{text}</text>
    </g>)}
  </svg>
}
export function Sources({sources}:{sources:{title:string;url:string}[]}){
  return <details className="sec-sources">
    <summary>图示依据</summary>
    {sources.map(source=><a key={source.url} href={source.url} rel="noreferrer" target="_blank">{source.title} ↗</a>)}
  </details>
}
