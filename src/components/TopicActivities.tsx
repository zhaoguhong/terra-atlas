import {useLabState} from '../lib/lab-state'
import {useMemo} from 'react'
import {Anchor,Compass,Snowflake,Waves} from 'lucide-react'
import {useLocalJson} from '../lib/learning'
import SeasonSnowMap from './SeasonSnowMap'
import './ChinaRegionsActivities.css'
import './TopicActivities.css'

/* ==================== 2. Season Snow Satellite Callout ==================== */
export function SeasonSnowCallout(){
  return <section className="reading-experiment cr-widget cr-sichuan-callout" aria-label="逐月卫星积雪互动地图">
    <div className="cr-sichuan-body">
      <div>
        <span className="cr-kicker"><Snowflake size={14} aria-hidden="true"/>卫星观测 · Terra MODIS 逐月积雪</span>
        <h3>一年里，哪些地方的积雪先融化？</h3>
        <p>同样到了 7 月，北美低地的积雪大多已经融化，南美洲南部却正在过冬。图上颜色越深，表示这个月平均有越大比例的地面被雪覆盖。要了解积雪有多厚，还需雪深资料。</p>
      </div>
      <div className="cr-sichuan-action">
        <SeasonSnowMap/>
      </div>
    </div>
  </section>
}

/* ==================== 4. Yangtze River Trace Explorer ==================== */
interface RiverReachFeature {
  properties: {river: string; from: string; to: string}
  geometry: {coordinates: [number, number][]}
}
interface RiverReachCollection {features: RiverReachFeature[]}

const RIVER_NODES = [
  {id:'yichang',name:'宜昌',river:'长江干流',role:'上中游分界 · 出峡入平原',note:'长江冲出三峡峡谷，江面陡然放宽、坡降骤减，从此进入地势低平、曲流密布的江汉与洞庭平原。'},
  {id:'danjiangkou',name:'丹江口',river:'汉江',role:'水库下游的两条水路',note:'从丹江口水库沿汉江往下游走，先到襄阳，再到武汉。南水北调中线从水库另引一部分水，经陶岔渠首往北送。图中只画了沿河的水路。'},
  {id:'xiangyang',name:'襄阳',river:'汉江中游',role:'穿行盆地与丘陵走廊',note:'汉江流出秦巴山地后在这里穿过南阳盆地南缘，河谷开阔，向东南奔往江汉平原。'},
  {id:'wuhan',name:'武汉',river:'汉江入长江处',role:'两路来水在此汇合',note:'从宜昌来的长江干流和从襄阳来的汉江在武汉汇合。过了汇流口，两路水就能沿同一条河道流向湖口。'},
  {id:'hukou',name:'湖口',river:'鄱阳湖入江口',role:'江湖相通',note:'从武汉顺流到这里，沿干流还能继续往南京走。南边另有水道通向鄱阳湖。湖水通常从这里排入长江，江水涨得高时也会倒流进湖。'},
  {id:'nanjing',name:'南京',river:'长江下游',role:'深水宽江与感潮河段',note:'江面宽阔深邃，大型海轮可直达内陆港口，潮汐涨落已开始影响下游水位。'},
  {id:'estuary',name:'长江口',river:'入东海口',role:'泥沙沉积与河口三角洲',note:'淡水与海水交汇，携带的泥沙在宽阔河口淤积出崇明岛与沙洲，汇入东海大陆架。'},
] as const

export function YangtzeTraceLab(){
  const trace = useLocalJson<RiverReachCollection>('data/river-trace/reaches.geojson')
  const [selected, setSelected] = useLabState<string>('yangtze-trace','wuhan',value=>RIVER_NODES.some(item=>item.id===value))

  const svgData = useMemo(() => {
    if (!trace.data) return null
    const minLon = 109.5, maxLon = 123.0, minLat = 28.5, maxLat = 33.4
    const W = 620, H = 220, pad = 28
    const proj = ([lon, lat]: [number, number]) => [
      pad + (lon - minLon) / (maxLon - minLon) * (W - pad * 2),
      H - pad - (lat - minLat) / (maxLat - minLat) * (H - pad * 2),
    ]
    const pts = new Map<string, [number, number]>()
    const paths = trace.data.features.map(f => {
      const coords = f.geometry.coordinates
      pts.set(f.properties.from, proj(coords[0]) as [number, number])
      pts.set(f.properties.to, proj(coords[coords.length - 1]) as [number, number])
      const d = coords.map((c, i) => {
        const [px, py] = proj(c)
        return `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`
      }).join(' ')
      return {key:`${f.properties.from}-${f.properties.to}`, river:f.properties.river, from:f.properties.from, to:f.properties.to, d}
    })
    return {paths, pts, W, H}
  }, [trace.data])

  const node = RIVER_NODES.find(n => n.id === selected) || RIVER_NODES[0]
  // The six published reaches have one downstream exit each. Follow their
  // IDs, since display order puts two different upstream branches together.
  const downstream = new Set([selected])
  let exit=selected
  while(svgData){
    const reach=svgData.paths.find(path=>path.from===exit)
    if(!reach||downstream.has(reach.to))break
    downstream.add(reach.to)
    exit=reach.to
  }
  const itinerary=Array.from(downstream,id=>RIVER_NODES.find(n=>n.id===id)?.name).join(' → ')

  return <section className="reading-experiment cr-widget" aria-label="长江与汉江河道节点漫游">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Waves size={14} aria-hidden="true"/>河道追踪 · 汉江与长江中下游</span>
        <h3>从丹江口顺流而下，会经过宜昌吗？</h3>
      </div>
      <p>分别从丹江口和宜昌出发，加粗的河段显示水往哪里流。看看两条水路从哪座城市开始重合。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择长江与汉江节点">
      {RIVER_NODES.map(n => (
        <button key={n.id} type="button" aria-pressed={selected === n.id} onClick={() => setSelected(n.id)}>
          {n.name}
        </button>
      ))}
    </div>

    {trace.error ? <div className="cr-status" role="alert"><span>河道数据未能加载。</span><button type="button" onClick={trace.retry}>重试</button></div> : !svgData ? (
      <p className="cr-status" role="status">正在加载河道节点…</p>
    ) : (
      <div className="cr-chart-wrap">
        <div className="ta-river-key"><span>汉江</span><span>长江</span></div>
        <svg className="ta-diagram-svg ta-river-map" viewBox={`0 0 ${svgData.W} ${svgData.H}`} role="img" aria-label="汉江与长江中下游河道节点图">
          {svgData.paths.map(p => (
            <path key={p.key} d={p.d} fill="none" data-downstream={downstream.has(p.from)} className={p.river === '汉江' ? 'ta-river-han' : 'ta-river-yangtze'}/>
          ))}
          {RIVER_NODES.map(n => {
            const pt = svgData.pts.get(n.id)
            if (!pt) return null
            const active = n.id === selected
            return <g key={n.id} className="ta-node-hit" onClick={() => setSelected(n.id)}>
              <circle cx={pt[0]} cy={pt[1]} r={active ? 8 : 5} className={active ? 'ta-river-dot is-on' : 'ta-river-dot'}/>
              <text x={pt[0]+(n.id==='xiangyang'?14:0)} y={pt[1]+(n.id==='hukou'||n.id==='yichang'?32:n.id==='xiangyang'?5:-15)}
                textAnchor={n.id==='xiangyang'?'start':'middle'} className={active ? 'ta-svg-label is-on' : 'ta-svg-label'}>{n.name}</text>
            </g>
          })}
        </svg>
      </div>
    )}

    <div className="ta-detail-card" aria-live="polite">
      {svgData&&<p className="ta-river-journey">{downstream.size>1?itinerary:'长江口 → 东海'}</p>}
      <div className="ta-detail-top">
        <strong>{node.name} · {node.role}</strong>
        <span>{node.river}</span>
      </div>
      <p>{node.note}</p>
    </div>
    <small className="cr-footnote"><a href={import.meta.env.BASE_URL+'data/river-trace/sources.json'} target="_blank" rel="noreferrer">© OpenStreetMap 贡献者 · ODbL 1.0</a>。沿汉江和长江的主水道提取并简化线形，河口只画出其中一条水道。</small>
  </section>
}

/* ==================== 6. Landform Agent Workshop ==================== */
const LANDFORM_AGENTS = [
  {id:'river',name:'流水雕塑',erosion:'V 形峡谷、瀑布、河流阶地（上游下切为主）',deposition:'冲积扇、河弯内侧的边滩、冲积平原与河口三角洲',china:'长江三峡、雅鲁藏布大峡谷、华北平原、长江三角洲',key:'河流出山口后，河道展宽，水流减速。较粗的砾石常先沉下，细沙和泥还能随水流向更远的地方。'},
  {id:'karst',name:'喀斯特溶蚀',erosion:'峰丛峰林、溶洞、天坑、暗河（碳酸盐岩遇含二氧化碳水溶解）',deposition:'洞内的钟乳石、石笋和石柱，地表的钙华池',china:'桂林漓江峰林、云南石林、重庆武隆天坑、黄龙钙华',key:'水沿裂隙溶解石灰岩。流进溶洞的水释放二氧化碳，碳酸钙又能从水里析出，附着在洞顶或洞底。'},
  {id:'wind',name:'风沙搬运',erosion:'风蚀蘑菇、雅丹垄槽（强风挟沙磨蚀软硬不均的湖相沉积层）',deposition:'新月形沙丘、沙垄，以及细粉尘沉降堆积出的黄土',china:'塔克拉玛干沙丘、柴达木与罗布泊雅丹、黄土高原',key:'粗砾留在戈壁，中砂聚成沙丘，最轻的粉尘被大风搬运上千公里落成黄土。'},
  {id:'glacier',name:'冰川刨蚀',erosion:'角峰、刃脊、冰斗、U 形宽谷与峡湾',deposition:'大小不一的岩块、砂砾和细泥混在一起，堆成冰碛垄',china:'青藏高原与天山高海拔冰斗、贡嘎山与念青唐古拉冰川谷',key:'冰川底部夹带的岩块磨蚀谷底和谷壁。冰融化后，大小混杂的碎屑留在原地。'},
  {id:'coast',name:'海浪海岸',erosion:'海蚀崖、海蚀洞、海蚀拱门与海蚀柱',deposition:'沙滩、沙嘴、离岸沙坝与淤泥质潮滩',china:'山东与辽东基岩海蚀岸、江苏与渤海湾淤泥潮滩',key:'波浪能量常集中在突出的岬角，岸壁容易后退。沿岸流搬运沙粒，在波浪较弱的海湾里，沙子更容易留下来。'},
] as const

export function LandformAgentLab(){
  const [agent, setAgent] = useLabState<string>('landform-agent','river',value=>LANDFORM_AGENTS.some(item=>item.id===value))
  const cur = LANDFORM_AGENTS.find(a => a.id === agent) || LANDFORM_AGENTS[0]

  return <section className="reading-experiment cr-widget" aria-label="外力地貌雕塑谱系对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Compass size={14} aria-hidden="true"/>地貌比较 · 侵蚀与堆积</span>
        <h3>从山谷带走的石头，最后落在哪里？</h3>
      </div>
      <p>同一处河弯，外侧的岸壁受冲刷，内侧却能积起沙滩。换到沙丘或冰川，哪些地方的物质被带走，又在哪里堆积下来？</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择地表外力">
      {LANDFORM_AGENTS.map(a => (
        <button key={a.id} type="button" aria-pressed={agent === a.id} onClick={() => setAgent(a.id)}>
          {a.name}
        </button>
      ))}
    </div>

    <div className="ta-two-col" aria-live="polite">
      <div className="ta-mini-card">
        <span>侵蚀形成的地貌</span>
        <p>{cur.erosion}</p>
      </div>
      <div className="ta-mini-card">
        <span>堆积形成的地貌</span>
        <p>{cur.deposition}</p>
      </div>
    </div>
    <div className="ta-detail-card">
      <dl className="ta-kv">
        <div><dt>核心机制</dt><dd>{cur.key}</dd></div>
        <div><dt>中国代表</dt><dd>{cur.china}</dd></div>
      </dl>
    </div>
  </section>
}

/* ==================== 11. Maritime Chokepoints Lab ==================== */
const CHOKEPOINTS = [
  {id:'suez',name:'苏伊士运河',link:'红海 ↔ 地中海（亚欧主干线）',detour:'到鹿特丹，绕好望角比走运河多远取决于起点。新加坡出发约多走 6,400 千米，吉达出发约多走 12,600 千米。',limit:'两端海面高度相近，船只不必经过升降船闸。满载的船还要看船宽和吃水能否满足通航要求。'},
  {id:'panama',name:'巴拿马运河',link:'大西洋 ↔ 太平洋（美洲东西岸）',detour:'在美洲东西岸间航行，绕南美洲南端要多走多远，取决于两个港口离运河和南美洲南端各有多远。',limit:'船闸把船升到海拔约 26 米的加通湖，再从另一侧降回海面。过闸要用淡水，湖水偏低时可能限制吃水或减少过闸船次。'},
  {id:'malacca',name:'马六甲海峡',link:'印度洋 ↔ 新加坡海峡 ↔ 南海',detour:'从波斯湾到东亚，改走更南面的巽他海峡或龙目海峡，往往要多航行一段。',limit:'可走的航道比海峡窄。要在几条航道之间选择，除了海程，还得考虑船舶的吃水和沿途水深。'},
  {id:'gibraltar',name:'直布罗陀海峡',link:'地中海 ↔ 大西洋',detour:'这是地中海通往大西洋的天然出口。地中海的船只若改从苏伊士运河出发，要先到印度洋，绕过非洲南端才能进入大西洋。',limit:'海峡最窄处两岸相距约 13 千米。海峡表层有大西洋水向东流入，下层有更咸、更密的地中海水向西流出。'},
] as const

export function MaritimeChokepointLab(){
  const [picked, setPicked] = useLabState<string>('maritime-chokepoint','suez',value=>CHOKEPOINTS.some(item=>item.id===value))
  const cur = CHOKEPOINTS.find(c => c.id === picked) || CHOKEPOINTS[0]

  return <section className="reading-experiment cr-widget" aria-label="全球海运咽喉对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Anchor size={14} aria-hidden="true"/>航运咽喉 · 地理通道与绕行代价</span>
        <h3>同一条海路要是走不通，船还能从哪里过？</h3>
      </div>
      <p>运河穿过陆地，海峡从两片陆地之间通过。对照两端连接的海域，就能看出停航时货轮要往哪里绕。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="选择海运通道">
      {CHOKEPOINTS.map(c => (
        <button key={c.id} type="button" aria-pressed={picked === c.id} onClick={() => setPicked(c.id)}>
          {c.name}
        </button>
      ))}
    </div>

    <div className="ta-detail-card" aria-live="polite">
      <div className="ta-detail-top">
        <strong>{cur.name}</strong>
        <span>{cur.link}</span>
      </div>
      <dl className="ta-kv">
        <div><dt>绕行代价</dt><dd>{cur.detour}</dd></div>
        <div><dt>通行瓶颈</dt><dd>{cur.limit}</dd></div>
      </dl>
    </div>
  </section>
}
