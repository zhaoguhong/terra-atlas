import { createRoot } from 'react-dom/client'
import App,{type StudyEntry} from './App'
import {normalizeLegacyReadingUrl} from './lib/topic-url'
import './styles.css'
import './components/MapLegend.css'
import './components/MobileSheet.css'
import './components/LayerPanel.css'
import './components/Exploration.css'
import './appearance.css'
import './components/AtlasShell.css'
import './large-text.css'
function offerReload(text:string){
  const retry=document.createElement('button')
  retry.textContent=text
  retry.dataset.reload=''
  retry.onclick=event=>{if(!event.defaultPrevented)location.reload()}
  document.querySelector('.static-navigation')?.append(retry)
}
async function start(){
  normalizeLegacyReadingUrl()
  // The matching chunk has already been preloaded. Preserve static links
  // and prose until the first interactive screen can mount without suspending.
  const entry:StudyEntry={}
  if(document.getElementById('initial-article')){
    try { entry.Reader=(await import('./components/TopicReader')).default }
    catch (error) {
      // Keep the generated article, chapter links and source credits available.
      console.error('专题交互组件暂时无法加载', error)
      offerReload('互动内容未加载，点此刷新')
      return
    }
  }else if(document.querySelector('#root .static-directory')){
    try { entry.Library=(await import('./components/TopicLibrary')).default }
    catch {
      offerReload('目录搜索未加载，点此刷新')
      return
    }
  }
  createRoot(document.getElementById('root')!).render(<App {...entry}/>)
}
void start()
