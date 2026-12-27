import {memo,useMemo,useState,type Dispatch,type SetStateAction} from 'react'
import {filterableLanguages,languageKey,type LanguageRow} from '../lib/language-options'
import type {ThematicState} from '../types'

type Props={
  rows:LanguageRow[]|null
  family:string
  value:string
  update:Dispatch<SetStateAction<ThematicState>>
}

// Typing filters the native menu without redrawing the map or the rest of
// the sidebar. Preserve an active selection even if a new search excludes it.
export default memo(function LanguageAreaPicker({rows,family,value,update}:Props){
  const [query,setQuery]=useState('')
  const options=useMemo(()=>filterableLanguages(rows??[],family),[rows,family])
  const key=languageKey(query)
  const matches=useMemo(()=>key?options.filter(r=>r.key.includes(key)):options,[options,key])
  const selected=key&&!matches.some(r=>r.id===value)?options.find(r=>r.id===value):undefined
  const choices=useMemo(()=>matches.map(r=><option key={r.id} value={r.id}>{r.name}</option>),[matches])
  function choose(languageId:string){
    update(t=>({...t,languageId}))
  }
  return <>
    <label>查找语言<input type="search" aria-label="查找区域语言" placeholder="中文、英文名称或编号" value={query}
      onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
        if(event.nativeEvent.isComposing)return
        if(event.key==='Enter'&&matches.length===1){event.preventDefault();choose(matches[0].id)}
        if(event.key==='Escape'&&query){event.preventDefault();event.stopPropagation();setQuery('')}
      }}/></label>
    {key&&rows&&<p role="status" className="data-caption">{!matches.length?'没有匹配的语言，可换个名称或编号。':matches.length===1?'找到 '+matches[0].name+'，按回车即可在地图上查看。':'找到 '+matches.length+' 项，请在下方选择。'}</p>}
    <label>具体语言<select aria-label="区域语言筛选" value={value} disabled={!rows} onChange={event=>choose(event.target.value)}>
      <option value="all">{rows?'全部语言区域':'正在载入语言区域…'}</option>
      {selected&&<option value={selected.id}>{selected.name}（已选）</option>}
      {choices}
    </select></label>
    <p className="data-caption">图集出版于 2007 年。汉语方言按同色合并，使用区可能重叠，部分地区缺少记录。</p>
  </>
})
