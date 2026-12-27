import {useEffect,useState} from 'react'
import {routeHillshade,type Hillshade} from '../lib/route-hillshade'

type Plan=Parameters<typeof routeHillshade>[0]

export function useRouteHillshade(enabled:boolean,plan:Plan,pinned:number[]){
  const [result,setResult]=useState<{plan:Plan;pinned:number[];shade:Hillshade}>()
  useEffect(()=>{
    setResult(undefined)
    if(!enabled||pinned.length!==2)return
    const draw=routeHillshade(plan,pinned)
    function paint(){
      const start=performance.now()
      do{
        const step=draw.next()
        if(step.done){
          if(step.value)setResult({plan,pinned,shade:step.value})
          return
        }
      }while(performance.now()-start<4)
      frame=requestAnimationFrame(paint)
    }
    let frame=requestAnimationFrame(paint)
    return ()=>cancelAnimationFrame(frame)
  },[enabled,plan,pinned])
  // An edit must hide the previous selection immediately, before effects run.
  return enabled&&result?.plan===plan&&result.pinned===pinned?result.shade:undefined
}
