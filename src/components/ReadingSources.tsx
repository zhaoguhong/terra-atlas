import {useId,useLayoutEffect,useRef,useState} from 'react'
import {BookOpen,Link2,Search,X} from 'lucide-react'
import {useStudyDialog} from './useStudyDialog'
import {normalize} from '../lib/search'
import type {TopicArticle} from '../types'

type Sources=TopicArticle['sources']
type Jump=(number:number)=>void

type Chapter = {title:string;numbers:number[]}

// Continuations share the heading above them. Offer one source list at the end
// of that chapter, keeping each citation's existing article number and URL.
export function chapterReferences(article:TopicArticle|null){
  const result=new Map<string,Chapter>()
  if(!article?.sectionSources)return result
  let title=''
  const numbers=new Set<number>()
  article.sections.forEach((section,i)=>{
    if(!section.continuation)title=section.title
    for(const n of article.sectionSources?.[section.id]??[])if(article.sources[n-1])numbers.add(n)
    if(!article.sections[i+1]?.continuation&&numbers.size){
      result.set(section.id,{title,numbers:[...numbers].sort((a,b)=>a-b)})
      numbers.clear()
    }
  })
  return result
}

export function ChapterSources({chapter,sources,share}:{chapter:Chapter;sources:Sources;share:Jump}){
  const [open,setOpen]=useState(false)
  const dialog=useStudyDialog(open)
  const id=useId()
  return <>
    <button type="button" className="chapter-source-button" aria-haspopup="dialog"
      onClick={()=>setOpen(true)}><BookOpen size={15} aria-hidden="true"/>本节参考 · {chapter.numbers.length} 项</button>
    {open&&<dialog className="chapter-sources" ref={dialog} aria-labelledby={id} onClose={()=>setOpen(false)}>
      <header>
        <strong id={id}>本节参考</strong>
        <button type="button" className="icon-button" onClick={()=>dialog.current?.close()} aria-label="关闭本节参考"><X size={19}/></button>
      </header>
      <div className="chapter-source-list">
        <p>{chapter.title}</p>
        {chapter.numbers.map(n=><div key={n} className="reading-reference">
          <a href={sources[n-1].url} target="_blank" rel="noopener noreferrer">
            <span className="reading-citation-number">{n}</span><span>{sources[n-1].title} ↗</span>
          </a>
          <button type="button" onClick={()=>{dialog.current?.close();share(n)}} aria-label={'分享第 '+n+' 项来源'} title="复制这项来源在专题中的位置">
            <Link2 size={16} aria-hidden="true"/>
          </button>
        </div>)}
        <small>编号与文末资料来源一致。点击资料名会在新标签页打开原文。</small>
      </div>
    </dialog>}
  </>
}

// Look up a citation without filtering the document itself. Its row number,
// position on reload and share URL are independent of the lookup query.
function SourceLookup({sources,jump}:{sources:Sources;jump:Jump}){
  const id=useId()
  const [input,setInput]=useState('')
  const [cursor,setCursor]=useState(0)
  const list=useRef<HTMLDivElement>(null)
  const query=normalize(input).replace(/^第?(\d+)项?$/,'$1')
  const matches=query?sources.flatMap((s,i)=>
    query===String(i+1)||normalize(s.title).includes(query)?[i]:[]):[]
  const number=Number(query)-1
  const exact=matches.indexOf(number)
  if(exact>0)matches.unshift(...matches.splice(exact,1))
  const selected=matches[cursor]
  const clear=()=>{setInput('');setCursor(0)}
  function choose(i:number){
    clear()
    jump(i+1)
  }
  useLayoutEffect(()=>{
    const panel=list.current
    if(!panel||!query)return
    if(!cursor){
      const reader=panel.closest('.reading-body')
      const lookup=panel.parentElement
      if(reader&&lookup){
        const bounds=reader.getBoundingClientRect()
        const area=lookup.getBoundingClientRect()
        const space=Math.min(bounds.bottom,(window.visualViewport?.height??window.innerHeight))-area.bottom
        if(space<Math.min(panel.clientHeight+8,150)&&area.top>bounds.top+8)reader.scrollTop+=area.top-bounds.top-8
      }
    }
    const target=panel.children[cursor] as HTMLElement|undefined
    if(!target)return
    const top=target.offsetTop-panel.scrollTop
    panel.scrollTop+=top<0||target.offsetHeight>panel.clientHeight?top:Math.max(0,top+target.offsetHeight-panel.clientHeight)
  },[cursor,query])

  return <div className="reading-source-lookup" onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget))clear()
  }}>
    <label>
      <Search size={17} aria-hidden="true"/>
      <input value={input} type="search" role="combobox" aria-autocomplete="list" autoComplete="off"
        aria-label="查找资料来源" placeholder="输入序号、标题或机构名"
        aria-controls={matches.length?id:undefined} aria-expanded={!!matches.length}
        aria-activedescendant={selected===undefined?undefined:id+'-'+selected}
        onChange={event=>{setInput(event.target.value);setCursor(0)}}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229){
            if(event.key==='Escape')event.stopPropagation()
            return
          }
          if(event.key==='Escape'&&input){
            event.stopPropagation()
            event.preventDefault()
            clear()
          }else if((event.key==='ArrowDown'||event.key==='ArrowUp')&&selected!==undefined){
            event.preventDefault()
            setCursor(Math.max(0,Math.min(matches.length-1,cursor+(event.key==='ArrowDown'?1:-1))))
          }else if(event.key==='Enter'&&selected!==undefined){
            event.preventDefault()
            choose(selected)
          }
        }}/>
    </label>
    <span role="status">{query?(matches.length?matches.length+' 项匹配':'没找到这项来源'):''}</span>
    {query&&<div id={id} ref={list} role="listbox" aria-label="匹配的来源" className="reading-source-results">
      {matches.map((i,j)=><div role="option" key={i} id={id+'-'+i} aria-selected={cursor===j}
        onMouseDown={event=>event.preventDefault()} onClick={()=>choose(i)}>
        <span className="reading-citation-number">{i+1}</span><span>{sources[i].title}</span>
      </div>)}
    </div>}
  </div>
}

export default function ReadingSources({sources,open,jump,share}:{
  sources:Sources;open:boolean;jump:Jump;share:Jump
}){
  return <>
    {!import.meta.env.SSR&&sources.length>=12&&<SourceLookup sources={sources} jump={jump}/>}
    {sources.map((source,index)=><div className="reading-reference" key={source.url}>
      <a data-reading-anchor={'source-'+(index+1)} href={source.url} target="_blank" rel="noopener noreferrer">
        <span className="reading-citation-number">{index+1}</span><span>{source.title} ↗</span>
      </a>
      {open&&<button type="button" onClick={()=>share(index+1)} aria-label={'分享第 '+(index+1)+' 项来源'} title="复制这项来源在专题中的位置">
        <Link2 size={16} aria-hidden="true"/>
      </button>}
    </div>)}
  </>
}
