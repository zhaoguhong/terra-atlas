import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {useAppearance} from './lib/appearance'
import RoutePlanner from './RoutePlanner'
import './qinling.css'

function readAppearance(){
  try{
    const value=JSON.parse(localStorage.getItem('terra-atlas-v1')||'null')?.appearance
    if(value==='light'||value==='dark')return value
  }catch{/* Apply the system preference when browser storage is unavailable. */}
  return 'system' as const
}

function RoutesPage(){
  const [, ,appearance]=useAppearance(readAppearance())
  // Edits use replaceState. Only actual navigation to a different fragment
  // should reset the editor and cancel requests for the previous route.
  const [entry,setEntry]=useState(0)
  useEffect(()=>{
    const navigate=()=>setEntry(n=>n+1)
    window.addEventListener('hashchange',navigate)
    return ()=>window.removeEventListener('hashchange',navigate)
  },[])
  return <RoutePlanner key={entry} appearance={appearance}/>
}
createRoot(document.getElementById('root')!).render(<RoutesPage/>)
