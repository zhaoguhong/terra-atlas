import { createRoot } from 'react-dom/client'
import App from './App'
import {normalizeLegacyReadingUrl} from './lib/topic-url'
import './styles.css'
import './components/MapLegend.css'
import './components/MobileSheet.css'
import './components/LayerPanel.css'
import './components/Exploration.css'
import './appearance.css'
import './components/AtlasShell.css'
async function start(){
  normalizeLegacyReadingUrl()
  // Keep the pre-rendered article visible while its interactive module loads.
  if(document.getElementById('initial-article')){
    try { await import('./components/TopicReader') }
    catch (error) {
      // Keep the generated article, chapter links and source credits available.
      console.error('专题交互组件暂时无法加载', error)
      const retry=document.createElement('button')
      retry.textContent='互动内容未加载，点此刷新'
      retry.onclick=()=>location.reload()
      document.querySelector('.static-navigation')?.append(retry)
      return
    }
  }
  createRoot(document.getElementById('root')!).render(<App />)
}
void start()
