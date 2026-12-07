import {languageCategory} from '../lib/map-presentation'
import { numberText,useLocalJson, type CountryIndicators,type CountryLanguages,type HumanData } from '../lib/learning'

export default function CountryContext({countryId}:{countryId:string}){
  const indicators=useLocalJson<CountryIndicators>('data/learning-country-indicators.json')
  const languages=useLocalJson<CountryLanguages>('data/learning-country-languages.json')
  const human=useLocalJson<HumanData>('data/learning-human.json')
  const stat=indicators.data?.countries.find(c=>c.countryId===countryId)
  const overviewData=useLocalJson<typeof import('../../public/data/language-overview.json')>('data/language-overview.json')
  const overview=overviewData.data?.countries.find(country=>country.countryId===countryId)
  const lang=languages.data?.countries.find(c=>c.countryId===countryId)
  const religion=human.data?.religion.countries.find(c=>c.countryId===countryId)
  const error=indicators.error||languages.error||human.error||overviewData.error
  const loaded=!!indicators.data&&!!languages.data&&!!human.data
  const scopeNote=countryId==='country-chn'?'人口、语言和宗教资料沿用来源的中国大陆统计口径；台湾、香港、澳门资料按原来源分列，地图上的中国范围包含这些地区。':countryId==='country-twn'?'中国台湾地区资料，沿用来源的统计范围与年份；与福建省金门、马祖等岛屿相关的统计口径须按具体来源理解。':countryId==='country-hkg'?'中国香港特别行政区资料。':countryId==='country-mac'?'中国澳门特别行政区资料。':null
  return <div className="country-context" data-testid="country-context">
    {scopeNote&&<p className="scope-note" data-testid="china-statistics-scope">{scopeNote}</p>}
    {indicators.data&&<section className="reading-section">
      <h3>人口与城镇 · {indicators.data.year}</h3>
      <dl className="facts">
        <div><dt>总人口</dt><dd>{stat?.population==null?'暂无本地区单列值':numberText(stat.population,'人')}</dd></div>
        <div><dt>城镇人口占比</dt><dd>{stat?.urbanPercent==null?'暂无本地区单列值':numberText(stat.urbanPercent,'%')}</dd></div>
      </dl>
      {indicators.data.scopeNotes?.[countryId]&&<p className="scope-note">{indicators.data.scopeNotes[countryId]}</p>}
      <p className="data-caption">世界银行 WDI。各地按各自的城镇定义统计。地图上的人口密度另用 2020 年格网估计。</p>
      <details><summary>查看指标来源</summary>
        <a href="https://data.worldbank.org/indicator/SP.POP.TOTL" target="_blank" rel="noopener noreferrer">世界银行 · 总人口 ↗</a>
        <a href="https://data.worldbank.org/indicator/SP.URB.TOTL.IN.ZS" target="_blank" rel="noopener noreferrer">世界银行 · 城镇人口占总人口比例 ↗</a>
      </details>
    </section>}
    {religion&&<section className="reading-section religion-profile"><h3>宗教构成 · {religion.period||'原资料未注明时期'}</h3>
      {religion.scope!=='population'&&<p className="scope-note">统计口径：{religion.scope==='affiliated'?'有宗教关联者':religion.scope==='practicing'?'实践者估计':religion.scope==='citizens'?'本国公民':religion.scope==='age-limited'?'限定年龄组':'混合或不明确口径'}，不按全体居民比例与其他国家或地区比较。</p>}
      <div className="share-bars">{human.data!.religion.categories.map(c=>{const value=religion.shares[c.id];return value==null?null:<div key={c.id}><span>{c.name}</span><div><i style={{width:`${Math.min(100,value)}%`,background:c.color}}/></div><strong>{numberText(value,'%')}</strong></div>})}</div>
      <p className="data-caption">未列出的类别为缺失，不能视为0%。多重宗教认同或统计口径可造成比例不能相加。</p>
      <details><summary>原资料与口径说明</summary><p className="source-excerpt">{religion.sourceText}</p>{Array.isArray(religion.notes)?religion.notes.map((n,i)=><p key={i}>{n}</p>):religion.notes&&<p>{religion.notes}</p>}<a href={import.meta.env.BASE_URL+'data/learning-data-sources.json'} target="_blank" rel="noopener noreferrer">历史国家与地区资料的来源与处理 ↗</a></details>
    </section>}
    {overview?.displayId&&<section className="reading-section"><h3>世界语言图的着色依据</h3><p>主要通用语言：<strong>{languageCategory(overview.displayId)?.name}</strong></p><p>来源列出的语言：{[...new Set(overview.languages.map(language=>language.name))].join('、')}。</p><p className="data-caption">{overview.selectionBasis==='national-official'?'在来源为该国家或地区列出的官方／事实官方语言中，选使用比例最高的一种着色。':'来源未列出该国家或地区的官方语言，按使用比例最高的语言着色。'} 同一国家或地区可同时使用多种语言，颜色不是方言边界。</p><a href="https://www.unicode.org/cldr/charts/48/supplemental/territory_language_information.html" target="_blank" rel="noopener noreferrer">Unicode CLDR 48 · 国家与地区语言资料 ↗</a></section>}
    {lang&&<section className="reading-section country-languages"><h3>国家与地区语言概览</h3><ul className="country-language-list">{(lang.sourceEntries||lang.languages.map(language=>language.sourceLabel||language.name)).map((entry,index)=>{
      const language=lang.languages.find(language=>(language.sourceLabel||language.name)===entry)
      if(language)return <li key={index}><span>{language.name}</span></li>
      return lang.untranslatedEntries?.includes(entry)?<li className="untranslated-language" key={index}><small>原文条目</small><span>{entry}</span></li>:null
    })}</ul><p className="data-caption">{lang.period}。按资料原有顺序列举，未译名称与混合说明保留原文；不是完整语言名录，也不表示当前法定地位或使用比例。</p><details><summary>查看历史资料说明</summary><p className="source-excerpt">{lang.sourceText}</p><a href={lang.sourceUrl} target="_blank" rel="noopener noreferrer">固定资料快照 ↗</a></details></section>}
    {loaded&&(stat||lang||religion)&&(!lang||!religion)&&<p className="data-caption">
      {(!lang&&!religion)?'历史语言资料及宗教构成资料均未收录本地区。':!lang?'历史语言资料未收录本地区。':'宗教构成资料未收录本地区。'}
    </p>}
    {!stat&&!lang&&!religion&&!error&&<p className="data-caption" role="status">{loaded?'当前资料未收录这个地区的统计信息，仍可结合地图观察自然环境。':'正在读取区域统计资料…'}</p>}
    {error&&<p className="resource-error">{error}<button onClick={()=>{indicators.retry();languages.retry();human.retry();overviewData.retry()}}>重新读取</button></p>}
  </div>
}
