import './HomeRouteCard.css'

export default function HomeRouteCard({base,onOpen}: {base:string;onOpen:()=>void}) {
  return <button className="home-route-card" type="button" onClick={onOpen}>
    <img src={base+'media/previews/interactive-route.webp'} width="60" height="54" loading="lazy" alt=""/>
    <span><strong>自选路线</strong><small>在当前地图选点，看沿线地形</small></span>
    <span className="home-route-arrow" aria-hidden="true">→</span>
  </button>
}
