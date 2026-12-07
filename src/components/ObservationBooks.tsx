import {useEffect,useRef,useState} from 'react'
import {ArrowDown,ArrowUp,BookOpen,Plus,X} from 'lucide-react'
import type {ObservationBook} from '../lib/storage'
import type {SavedView} from '../types'

interface Props{
  startAt?:{bookId:string;viewId:string}
  books:ObservationBook[]
  views:SavedView[]
  update:(apply:(books:ObservationBook[])=>ObservationBook[])=>void
  annotate:(id:string,note:string)=>void
  onRead:(bookId:string,viewId:string)=>void
  onClose:()=>void
}
export default function ObservationBooks({startAt,books,views,update,annotate,onRead,onClose}:Props){
  const ref=useRef<HTMLDialogElement>(null)
  const [name,setName]=useState('')
  const [id,setId]=useState(startAt?.bookId??books[0]?.id??'')
  const [viewId,setViewId]=useState(startAt?.viewId??views[0]?.id??'')
  const book=books.find(b=>b.id===id)??books[0]
  const view=views.find(v=>v.id===viewId)??views[0]
  const pages=(book?.views??[]).flatMap(id=>views.find(v=>v.id===id)??[])
  useEffect(()=>{ref.current?.showModal()},[])
  function change(transform:(ids:string[])=>string[]){
    if(book)update(items=>items.map(b=>b.id===book.id?{...b,views:transform(b.views.filter(id=>views.some(v=>v.id===id)))}:b))
  }
  function move(viewId:string,step:number){
    change(ids=>{
      const from=ids.indexOf(viewId),to=from+step
      if(from<0||to<0||to>=ids.length)return ids
      const next=[...ids];next.splice(to,0,...next.splice(from,1));return next
    })
  }
  function create(){
    if(!name.trim()||books.length>=40)return
    const newId='book-'+crypto.getRandomValues(new Uint32Array(4)).join('-')
    update(items=>items.length>=40?items:[...items,{id:newId,name:name.trim(),views:[]}])
    setId(newId);setName('')
  }
  return <dialog className="field-dialog book-editor" ref={ref} aria-labelledby="book-title" onClose={onClose}>
    <header><h2 id="book-title">地图观察册</h2><button className="icon-button" aria-label="关闭观察册编辑" onClick={()=>ref.current?.close()}><X size={18}/></button></header>
    <form onSubmit={e=>{e.preventDefault();create()}}><label>新观察册<input value={name} maxLength={80} placeholder="例如：河谷里的城市" onChange={e=>setName(e.target.value)}/></label><button className="secondary-button" disabled={!name.trim()||books.length>=40}><Plus size={14}/>创建</button></form>
    {books.length>0&&<label>当前观察册<select aria-label="当前观察册" value={book.id} onChange={e=>setId(e.target.value)}>{books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    {view?<><label>已保存的视图<select aria-label="已保存的视图" value={view.id} onChange={e=>setViewId(e.target.value)}>{views.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <label>这幅地图上的观察<textarea key={view.id} maxLength={1000} value={view.observation??''} onChange={e=>annotate(view.id,e.target.value)} placeholder="你在这里发现了什么？"/></label>
      {book&&<button className="secondary-button" disabled={book.views.includes(view.id)} onClick={()=>change(ids=>ids.includes(view.id)?ids:[...ids,view.id])}><Plus size={14}/>{book.views.includes(view.id)?'已在册中':'添加为一页'}</button>}</>:<p>在收藏面板保存一个地图视图，就可以为它写下观察并编入册中。</p>}
    {book&&<><ol className="book-pages">{pages.map((p,i)=><li key={p.id}><button className="book-page-title" onClick={()=>setViewId(p.id)}>{i+1}. {p.name}</button>
      <button aria-label={'上移 '+p.name} disabled={!i} onClick={()=>move(p.id,-1)}><ArrowUp size={15}/></button>
      <button aria-label={'下移 '+p.name} disabled={i===pages.length-1} onClick={()=>move(p.id,1)}><ArrowDown size={15}/></button>
      <button aria-label={'移出观察册 '+p.name} onClick={()=>change(ids=>ids.filter(id=>id!==p.id))}><X size={15}/></button></li>)}</ol>
      <footer><button className="secondary-button" disabled={!pages.length} onClick={()=>onRead(book.id,pages[0].id)}><BookOpen size={15}/>在地图上翻阅</button>
      {!pages.length&&<button className="text-button" onClick={()=>update(items=>items.filter(b=>b.id!==book.id))}>删除空册</button>}</footer></>}
  </dialog>
}
