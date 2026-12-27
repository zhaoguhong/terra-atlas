import {lazy,Suspense,useState} from 'react'
import {useStudyDialog} from './useStudyDialog'
import {Shapes,X} from 'lucide-react'
import {outlines} from '../lib/shape-comparison'
import type {Coordinate} from '../lib/measure'
import './ShapeComparison.css'

const ShapeBoard=lazy(()=>import('./ShapeComparisonBoard'))
// Several islands can share their country's source feature. Pick a named
// national example only when that association is intentional.
const countryExamples:Record<string,string>={
  'country-jpn':'honshu','country-gbr':'great-britain','country-isl':'iceland',
  'country-mdg':'madagascar','country-aus':'australian-mainland','country-grl':'greenland','country-twn':'taiwan-island',
}
export default function ShapeComparison({featureId,placeId,mapCenter}:{featureId?:string;placeId?:string;mapCenter?:Coordinate}){
  const [open,setOpen]=useState(false)
  const dialog=useStudyDialog(open)
  const shape=outlines.find(item=>item.id===placeId)||outlines.find(item=>item.id===(featureId&&(countryExamples[featureId]??featureId)))
  if(featureId&&!shape)return null
  return <>
    <button className="secondary-button shape-launch" aria-haspopup="dialog" onClick={()=>setOpen(true)}><Shapes size={15}/>{shape?'比较'+shape.name+'的大小':'比较地理轮廓'}</button>
    {open&&<dialog className="shape-comparison" ref={dialog} aria-label="地理轮廓大小对照" onClose={()=>setOpen(false)}>
      <header><h2>把轮廓放到一起</h2><button aria-label="关闭轮廓对照" className="icon-button" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
      <Suspense fallback={<p role="status">正在打开轮廓对照…</p>}><ShapeBoard initial={shape??outlines[0]} mapCenter={mapCenter}/></Suspense>
    </dialog>}
  </>
}
