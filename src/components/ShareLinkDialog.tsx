import {useLayoutEffect,useRef} from 'react'
import {X} from 'lucide-react'
import './ShareLinkDialog.css'

/** Clipboard access can be unavailable in embedded browsers and private tabs. */
export default function ShareLinkDialog({url,label,onClose}:{url:string;label:string;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const input=useRef<HTMLInputElement>(null)
  useLayoutEffect(()=>{
    const box=dialog.current!
    const before=document.activeElement
    if(typeof box.showModal==='function')box.showModal()
    else box.setAttribute('open','')
    input.current?.focus({preventScroll:true})
    input.current?.select()
    return ()=>{
      if(box.open&&box.close)box.close()
      if(before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true})
    }
  },[])
  return <dialog ref={dialog} className="share-link-dialog" aria-label={label} onCancel={onClose}
    onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();onClose()}
      if(e.key==='Tab'&&!dialog.current?.showModal){e.preventDefault();(document.activeElement===input.current?dialog.current?.querySelector('button'):input.current)?.focus()}
    }}>
    <div><strong>{label}</strong><button onClick={onClose} aria-label="关闭"><X size={18}/></button></div>
    <label>复制下面的链接，分享当前画面
      <input ref={input} readOnly value={url} onFocus={e=>e.currentTarget.select()} onClick={e=>e.currentTarget.select()}/>
    </label>
  </dialog>
}
