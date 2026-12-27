import {useEffect, useState} from 'react'
import {Download, X} from 'lucide-react'
import type {ClimatePlace} from '../../types'
import {name, type Metric} from './model'
import {useDialog} from './useDialog'

type Props = {sites:ClimatePlace[]; month:number; metric:Metric; close:()=>void}
export function PostcardDialog({sites,month,metric,close}: Props) {
  const panel = useDialog()
  const [image,setImage] = useState('')
  const [error,setError] = useState(false)
  const [attempt,setAttempt] = useState(0)
  const title = sites.map(name).join('与')+' · '+month+' 月'+(metric==='rain'?'降水量':'均温')
  useEffect(() => {
    let active = true, url = ''
    setError(false)
    setImage('')
    import('./postcard').then(module=>module.postcard(sites,month,metric)).then(blob=>{
      if (active) {
        url = URL.createObjectURL(blob)
        setImage(url)
      }
    }).catch(()=>{ if (active) setError(true) })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  },[attempt,sites,month,metric])
  return <dialog className="lt-picker" ref={panel} aria-labelledby="lt-postcard-title"
      onCancel={e=>{e.preventDefault(); close()}} onClick={e=>{if(e.target===panel.current)close()}}>
    <div className="lt-picker-content lt-postcard">
      <div className="lt-picker-title">
        <h2 id="lt-postcard-title">保存气候图</h2>
        <button aria-label="关闭气候图" onClick={close}><X size={20}/></button>
      </div>
      {image ? <>
        <img src={image} width={1080} height={1350} alt={title}/>
        <div><a download={title+'.png'} href={image}><Download size={16}/>下载 PNG</a><span>手机上也可长按图片保存</span></div>
      </> : error ? <p role="alert">图片未能生成。<button onClick={()=>setAttempt(n=>n+1)}>重试</button></p> :
        <p role="status">正在绘制气候图…</p>}
    </div>
  </dialog>
}
