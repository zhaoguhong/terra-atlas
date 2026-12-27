import {ArrowRight} from 'lucide-react'
import {knowledge} from '../lib/catalog'
import {topics} from '../lib/topics'
import {climateGroups} from '../lib/map-presentation'
import climateNotes from '../data/climate-notes.json'
import climateLegend from '../../public/data/climate-legend.json'
import type {ClimateNote} from '../types'
import ReadingFigure from './ReadingFigure'

const families=climateGroups.map(family=>({...family,id:family.id.toLowerCase()}))
export default function AtlasInfo({article,modal,onReadClimate,onLegend,onNote}:{
  article:string|null;modal:'climate'|'sources'|null;onReadClimate:()=>void;onLegend:()=>void;onNote:(code:string)=>void
}){
  const note=article?(climateNotes as ClimateNote[]).find(n=>n.code===article):null
  return note?<><span className="eyebrow">CLIMATE NOTE · {note.code}</span><h2 id="modal-title">{note.title}</h2><p>{note.description}</p>
      <h3>季节变化</h3>
      <p>{note.seasons}</p>
      <h3>景观与生活</h3>
      <p>{note.landscape}</p>{note.mediaIds?.[0]&&<ReadingFigure id={note.mediaIds[0]}/ >}{note.sections?.map(section=><section key={section.title}><h3>{section.title}</h3>
      <p>{section.body}</p>
      </section>)}<button className="secondary-button" onClick={onReadClimate}>阅读完整气候专题</button><h3>典型区域参考</h3>
      <ul>{note.examples.map((e,i)=><li key={i}>{e}</li>)}</ul><h3>观察问题</h3>
      <ul>{note.questions.map((q,i)=><li key={i}>{q}</li>)}</ul><div className="source-links">{note.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>)}</div><button className="secondary-button" onClick={onLegend}>返回气候图例</button></>:modal==='climate'?<><span className="eyebrow">KÖPPEN–GEIGER · V3</span><h2 id="modal-title">气候，也有自己的地图</h2><p className="modal-lead">1991–2020长期气候 · 点击类型阅读详细笔记</p>
      <p>第一字母表示A–E大组，后续字母描述降水季节性和温度特点。分类图采用0.5°格网，边界是概化表达，不能视为实地的突变界线。C/D按最冷月0°C分开，无独立H类。</p>
      <div className="full-climate-legend">{families.map(f=><section key={f.id}><h3>{f.id.toUpperCase()} · {f.name}<small>{f.note}</small></h3>{climateLegend.filter(c=>c.family.toLowerCase()===f.id).map(c=><button key={c.code} onClick={()=>onNote(c.code)}><i style={{background:c.color}}/><strong>{c.code}</strong><span>{c.name}</span>{!c.presentAtResolution&&<small>此尺度未出现</small>}<ArrowRight size={12}/></button>)}</section>)}</div></>:<><span className="eyebrow">ABOUT THIS ATLAS</span><h2 id="modal-title">山河图 · Terra Atlas</h2><p className="modal-lead">自由探索中国与世界的自然、人文地理。</p>
      <p>现有{knowledge.length}张精选知识卡、30种气候详细笔记和{topics.length}个可单选的地图主题。参考义务教育地理主要主题组织，保持自由探索；知识为原创中文概述，附可核对来源。</p>
      <h3>专题图文</h3>
      <p>每个主题都有简要地图介绍和独立图文阅读。照片注明拍摄地点与许可，原创示意图用于讲解过程，不表示实测地形。阅读位置、专题收藏可随探索记录导出。</p>
      <h3>自然地理与气候</h3>
      <ul><li><a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a>：公共领域。国家与陆地1:5000 万，自然区域、河湖和山峰1:1000 万；自然区域多为制图标注范围。省级范围采用1:1000 万参考数据。</li>
        <li>白令海峡水域分区取自英国海洋数据中心（2023）<a href="https://doi.org/10.14284/590" target="_blank" rel="noopener noreferrer">SeaVoX v19</a>。本站提取了该海峡并简化海岸。<a href={import.meta.env.BASE_URL+'data/strait-reference-sources.json'} target="_blank" rel="noopener noreferrer">来源与修改说明</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></li>
        <li>十四座8000米主峰名录参考UIAA，定位采用有版本记录的Wikidata坐标（CC0）。山峰点不代表山体范围，地图高程采样不用于峰顶排名。</li>
        <li>全球地形底图为土地覆盖配色与阴影，原生瓦片到4级；珠峰与富士山区域另提供Mapzen/Tilezen局部高程阴影，主要来自USGS SRTM/GMTED及NOAA ETOPO1。高程点查按真实像元读取，不代表山峰正式海拔或全球高精度地形。</li>
        <li><a href="https://www.gloh2o.org/koppen/" target="_blank" rel="noopener noreferrer">Beck V3</a>：CC BY 4.0。分类和月资料使用1991–2020、0.5°，赤道附近约55公里；月表为长期格网估计，不是站点实测或实时天气。</li></ul><h3>辅助图层资料</h3>
      <p>城市来自Natural Earth固定版本，首都标记按来源记录；流域采用BasinATLAS v1.0第3级汇水分区（Linke等，2019；CC BY 4.0），含沿海汇水分组，北纬60°以北资料较粗，南极未覆盖；板块边界来自USGS公开服务，归属Bird（2003）PB2002。三者均用于区域尺度定位和比较。</p>
      <h3>在线详细地图与三维地形</h3>
      <p>默认使用本站提供的自然底图与学习资料。在线详细地图与三维地形可按需要开启，浏览器仅请求当前视野内的地图与高程；网络不可用时，可继续使用基础地图。在线详细地图补充城镇、道路与地名，缺少中文名称时优先使用英文，再使用当地名称。</p>
      <ul><li>详细地图由<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>提供，使用<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a>与<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>数据；OpenStreetMap数据采用ODbL许可。</li>
        <li>在线三维高程来自<a href="https://mapterhorn.com/" target="_blank" rel="noopener noreferrer">Mapterhorn</a>，汇集多种来源的高程数据。不同地区的精度和更新时间可能不同，山体用于观察地形，不代表山峰正式海拔；点查优先显示本站局部数据，其他位置可手动查询 Mapzen 在线像元高程。</li></ul><h3>人文分布的读法</h3>
      <ul><li>人口：JRC GHS-POP R2023A，2020居住人口估计；按真实人口格网求和聚合至0.5°，密度以完整格网面积计算，包含格网内水域。缺失保留未知，不能当作0。</li>
        <li>宗教：公开历史国家资料，年份、分母与口径各不相同。国家着色表示已报告类别或比例，不能推断某个地方或个人的宗教。非全体人口口径不参与比例着色。</li>
        <li>语言：默认国家概览使用Unicode CLDR 48的主要通用语言资料，国家色面不表示地方母语边界。地方视图中汉语方言按IANA宏语言归属统一着色。Glottography v2.0（CC BY 4.0）提供2007年《世界语言地图集》的语言使用参考范围，部分地区与多语言重叠欠表示；名称与语系按真实Glottocode连接Glottolog 5.3。可切换语系概览或Glottolog参考点。颜色不表示人数、使用者比例或官方地位，空白不表示没有语言。国家语言概览另使用有时期说明的历史资料。</li>
        <li>国家人口与城镇人口占比：世界银行WDI、2024年；城镇定义因国家而异。</li></ul><h3>我的探索记录</h3>
      <p>收藏、专题阅读进度、主题集合和保存视图只存于当前浏览器，不上传。当前主题、底图选择、三维地形与地图角度会随视图保存。导出／导入文件可迁移记录。核心地图与知识由本站提供；在线地图与高程需要外部网络。</p>
      <div className="source-links"><a href={import.meta.env.BASE_URL+'data/transport/rail-sources.json'} target="_blank" rel="noopener noreferrer">中国铁路资料 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/transport/roads-sources.json'} target="_blank" rel="noopener noreferrer">高速公路资料 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/sources.json'} target="_blank" rel="noopener noreferrer">自然地图来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/content-sources.json'} target="_blank" rel="noopener noreferrer">知识参考清单 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/auxiliary-sources.json'} target="_blank" rel="noopener noreferrer">辅助图层来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/reading-sources.json'} target="_blank" rel="noopener noreferrer">专题与图片来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/topic-intro-review.json'} target="_blank" rel="noopener noreferrer">主题介绍审查 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/theme-sources.json'} target="_blank" rel="noopener noreferrer">主题与山峰来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/online-map-sources.json'} target="_blank" rel="noopener noreferrer">在线地图来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/learning-data-sources.json'} target="_blank" rel="noopener noreferrer">新增数据与处理 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/language-overview-sources.json'} target="_blank" rel="noopener noreferrer">世界语言概览来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/language-area-sources.json'} target="_blank" rel="noopener noreferrer">语言区域来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'data/country-context-sources.json'} target="_blank" rel="noopener noreferrer">国家概览来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'elevation/source.json'} target="_blank" rel="noopener noreferrer">局部高程来源 ↗</a>
        <a href={import.meta.env.BASE_URL+'third-party-notices.txt'} target="_blank" rel="noopener noreferrer">第三方声明 ↗</a>
        <a href={import.meta.env.BASE_URL+'licenses/LICENSE-CONTENT.md'} target="_blank" rel="noopener noreferrer">项目许可 ↗</a></div><p className="modal-note">适合全球与区域尺度学习。地图经过制图概化，不用于导航、精确测量或判断边界。</p>
      </>
}
