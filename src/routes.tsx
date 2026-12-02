import {createRoot} from 'react-dom/client'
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
  return <RoutePlanner appearance={appearance}/>
}
createRoot(document.getElementById('root')!).render(<RoutesPage/>)
