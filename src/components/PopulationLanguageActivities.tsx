import {useLabState} from '../lib/lab-state'
import {useMemo} from 'react'
import {Globe, Users} from 'lucide-react'
import {useLocalJson, type CountryIndicators} from '../lib/learning'
import './ChinaRegionsActivities.css'
import './TopicActivities.css'

type Populated = CountryIndicators['countries'][number] & {population: number; statisticsScopeNote?: string}
const name = (entry: Populated) => entry.countryId==='country-chn' ? '中国大陆' : entry.name

const POP_PRESETS = [
  {title:'中国大陆与印度',a:'country-chn',b:'country-ind'},
  {title:'日本与尼日利亚',a:'country-jpn',b:'country-nga'},
  {title:'澳大利亚与新加坡',a:'country-aus',b:'country-sgp'},
  {title:'美国与德国',a:'country-usa',b:'country-deu'},
]
const formatPop = (n: number) => n >= 1e8 ? `${(n / 1e8).toFixed(2)} 亿`
  : n >= 1e6 ? `${Math.round(n / 1e4).toLocaleString('zh-CN')} 万` : n.toLocaleString('zh-CN')+' 人'

function explain(a: Populated,b: Populated) {
  if(a.countryId===b.countryId)return '已选中同一地区，换一项即可比较。'
  if(a.urbanPercent==null||b.urbanPercent==null)return '城镇人口占比资料不全，仍可比较总人口。'
  const [large,small] = a.population>b.population ? [a,b] : [b,a]
  const [high,low] = a.urbanPercent>b.urbanPercent ? [a,b] : [b,a]
  const ratio = large.population/small.population
  const difference = Math.abs(a.urbanPercent-b.urbanPercent)
  const count = ratio<1.05?'两地总人口相近':`${name(large)}的总人口约为${name(small)}的 ${ratio.toLocaleString('zh-CN',{maximumFractionDigits:1})} 倍`
  const share = difference<0.1?'两地城镇人口占比接近':`${name(high)}的城镇人口占比高出${name(low)} ${difference.toFixed(1)} 个百分点`
  return count+'。'+share+'。'
}

export function PopulationCountryCompare(){
  const file = useLocalJson<CountryIndicators>('data/learning-country-indicators.json')
  const validCountry=(v:string)=>typeof v==='string'&&/^country-[a-z]{3}$/.test(v)
  const [storedA,setIdA]=useLabState<string>('country-a',POP_PRESETS[0].a,validCountry)
  const [storedB,setIdB]=useLabState<string>('country-b',POP_PRESETS[0].b,validCountry)

  const list = useMemo(() => (file.data?.countries || []).filter((c): c is Populated => c.population!==null && Number.isFinite(c.population) && c.population > 0).sort((a, b) => b.population - a.population), [file.data])
  const byId = useMemo(() => new Map(list.map(c => [c.countryId, c])), [list])
  const idA=byId.has(storedA)?storedA:POP_PRESETS[0].a
  const idB=byId.has(storedB)?storedB:POP_PRESETS[0].b
  const cA = byId.get(idA), cB = byId.get(idB)
  const preset = POP_PRESETS.find(p => p.a === idA && p.b === idB)

  return <section className="reading-experiment cr-widget" aria-label="国家人口总量与城镇化率对照台">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Users size={14} aria-hidden="true"/>世界银行 · 人口与城镇化</span>
        <h3>人口较多，城镇人口占比也较高吗？</h3>
      </div>
      <p>上图比较人口总数，下图比较每百人中有多少人住在城镇。</p>
    </div>

    <div className="cr-presets" role="group" aria-label="推荐国家人口对照">
      {POP_PRESETS.map(p => (
        <button key={p.a} type="button" aria-pressed={preset === p} onClick={() => {setIdA(p.a); setIdB(p.b)}}>
          {p.title}
        </button>
      ))}
    </div>

    {file.error || file.data&&(!cA||!cB) ? <div className="cr-status" role="alert"><span>国家人口数据未能加载。</span><button type="button" onClick={file.retry}>重试</button></div> : !cA || !cB ? (
      <p className="cr-status" role="status">正在加载国家人口统计数据…</p>
    ) : (
      <>
        <div className="cr-pickers">
          <label className="cr-picker">
            <span><i className="cr-dot cr-dot-a"/>国家或地区 A</span>
            <select aria-label="选择国家或地区 A" value={idA} onChange={e => setIdA(e.target.value)}>
              {list.map(c => <option key={c.countryId} value={c.countryId}>{name(c)}（{formatPop(c.population)}）</option>)}
            </select>
          </label>
          <label className="cr-picker">
            <span><i className="cr-dot cr-dot-b"/>国家或地区 B</span>
            <select aria-label="选择国家或地区 B" value={idB} onChange={e => setIdB(e.target.value)}>
              {list.map(c => <option key={c.countryId} value={c.countryId}>{name(c)}（{formatPop(c.population)}）</option>)}
            </select>
          </label>
        </div>

        <p className="cr-insight" aria-live="polite">{explain(cA,cB)}</p>

        <div className="ta-bars-card" aria-live="polite">
          <div className="ta-pop-group">
            <span>总人口规模对比（同一比例尺）</span>
            {[cA, cB].map((c, idx) => {
              const max = Math.max(cA.population, cB.population)
              return <div key={idx} className="ta-bar-row">
                <span><i className={`cr-dot ${idx === 0 ? 'cr-dot-a' : 'cr-dot-b'}`}/>{name(c)}</span>
                <div className="cr-rain-track"><i className={idx === 0 ? 'ta-fill-a' : 'ta-fill-b'} style={{width:`${c.population / max * 100}%`}}/></div>
                <strong>{formatPop(c.population)}</strong>
              </div>
            })}
          </div>
          <div className="ta-pop-group">
            <span>城镇人口占比（满格 100%）</span>
            {[cA, cB].map((c, idx) => (
              <div key={idx} className="ta-bar-row">
                <span><i className={`cr-dot ${idx === 0 ? 'cr-dot-a' : 'cr-dot-b'}`}/>{name(c)}</span>
                <div className="cr-rain-track"><i className={idx === 0 ? 'ta-fill-a' : 'ta-fill-b'} style={{width:`${c.urbanPercent ?? 0}%`}}/></div>
                <strong>{c.urbanPercent != null ? `${c.urbanPercent.toFixed(1)}%` : '暂无'}</strong>
              </div>
            ))}
          </div>
        </div>
        <small className="cr-footnote"><a href={import.meta.env.BASE_URL+'data/country-context-sources.json'} target="_blank" rel="noreferrer">世界银行 WDI · {file.data?.year} 年</a>。城镇按各地定义统计。地图上的人口密度采用 2020 年格网。
          {[...new Set([cA,cB].map(c=>c.statisticsScopeNote||file.data?.scopeNotes?.[c.countryId]).filter(Boolean))].join('')}</small>
      </>
    )}
  </section>
}

interface LangFamily {id: string; name: string; nameEn: string; color: string; count: number}
interface LangFamilyFile {version: string; families: LangFamily[]}

const familyLabel = (f: LangFamily) => f.id==='sign1238'?'手语类':f.name
const FAMILY_NOTES: Record<string, string> = {
  sign1238:'Glottolog 把多种手语合列在这一组。归到同一组，不能据此认定这些手语有共同的祖先。',
  atla1278:'在本站收录的语言参考点中，大西洋—刚果语系的语言种数最多，其中包括班图诸语言。',
  aust1307:'南岛语系的语言分布在印度洋和太平洋的许多岛屿上。马达加斯加岛、台湾岛和复活节岛上都能找到这一语系的语言。',
  indo1319:'印欧语系的语言分布在欧洲、南亚、伊朗高原等地。随着历史上的人口迁移，英语、西班牙语等也传到了其他大洲。',
  sino1245:'汉藏语系包括汉语、藏语、缅甸语等。语言参考点从东亚延伸到喜马拉雅山南麓和东南亚山地。',
  afro1255:'横跨北非、非洲之角与西亚，涵盖阿拉伯语、希伯来语、阿姆哈拉语及柏柏尔语族。',
  nucl1709:'核心跨新几内亚语系的参考点集中在新几内亚岛。岛的西部和东部都有这一语系的语言，有些语言跨越了印度尼西亚和巴布亚新几内亚的国界。',
  pama1250:'这一组的参考点都在澳大利亚，从西海岸附近一直延伸到东海岸。每个点只标出一种语言的参考位置，无法据此划定它的使用范围。',
}

export function LanguageFamilyExplorer(){
  const file = useLocalJson<LangFamilyFile>('data/learning-language-families.json')
  const [picked, setPicked] = useLabState<string>('language-family','atla1278',id=>typeof id==='string'&&/^[a-z]{4}[0-9]{4}$/.test(id))

  const top = useMemo(() => (file.data?.families || []).slice(0, 8), [file.data])
  const total = useMemo(() => (file.data?.families || []).reduce((n, f) => n + f.count, 0), [file.data])
  const current = top.find(f => f.id === picked) || top[0]

  return <section className="reading-experiment cr-widget" aria-label="全球主要语系语言数量探索器">
    <div className="cr-head">
      <div>
        <span className="cr-kicker"><Globe size={14} aria-hidden="true"/>语种统计 · Glottolog 5.3</span>
        <h3>哪些组收录的语言种数较多？</h3>
      </div>
      <p>每种有地理参考点的语言计一次，使用人数多少不影响条形长度。图中列出收录语种最多的八组。</p>
    </div>

    {file.error || file.data&&!current ? <div className="cr-status" role="alert"><span>语系数据未能加载。</span><button type="button" onClick={file.retry}>重试</button></div> : !top.length || !current ? (
      <p className="cr-status" role="status">正在加载 Glottolog 语系统计…</p>
    ) : (
      <>
        <div className="ta-bars-card">
          {top.map(f => {
            const pct = f.count / top[0].count * 100
            const active = f.id === current.id
            return <button key={f.id} type="button" className={`ta-fam-row${active ? ' is-on' : ''}`} aria-pressed={active} onClick={() => setPicked(f.id)}>
              <span>{familyLabel(f)}</span>
              <div className="cr-rain-track"><i style={{width:`${pct}%`, background:f.color}}/></div>
              <strong>{f.count} 种</strong>
            </button>
          })}
        </div>
        <div className="ta-detail-card" aria-live="polite">
          <div className="ta-detail-top">
            <strong>{familyLabel(current)}（{current.nameEn}）</strong>
            <span>占本库收录语言约 {(current.count / Math.max(1, total) * 100).toFixed(1)}%</span>
          </div>
          {FAMILY_NOTES[current.id]&&<p>{FAMILY_NOTES[current.id]}</p>}
        </div>
        <small className="cr-footnote"><a href={import.meta.env.BASE_URL+'data/learning-data-sources.json'} target="_blank" rel="noreferrer">Glottolog {file.data?.version}</a> · 本站收录 {total.toLocaleString('zh-CN')} 种语言，按 {file.data?.families.length} 组统计，包括语系、手语类和孤立语言等。</small>
      </>
    )}
  </section>
}
