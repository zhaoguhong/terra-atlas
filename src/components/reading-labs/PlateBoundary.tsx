import {useLabState} from '../../lib/lab-state'
import {plates,sources} from '../../../data/reading/explore/plate-boundary.json'
import {Sketch,Sources} from './SectionSketch'

function Quakes({points}:{points:number[][]}){
  return <g fill="var(--sec-heat)" stroke="var(--surface)" strokeWidth="1.8">
    {points.map(([x,y])=><circle key={x} cx={x} cy={y} r={5.2}/>)}
  </g>
}
function Structure({id,step,label}:{id:string;step:number;label:string}){
  const rock=step>0,seismic=step===2
  if(id==='divergent')return <Sketch label={label}
    tags={[{x:230,y:32,text:'洋中脊',leader:'M230 39V70'},
      {x:94,y:95,text:'洋壳',leader:'M94 102V118'},{x:369,y:95,text:'洋壳',leader:'M369 102V118'},
      {x:230,y:233,text:rock?'地幔部分熔化':'地幔上升'}]}
    arrows={[{d:'M147 128L42 146'},{d:'M313 128L418 146'},{d:'M230 207V117',tone:'heat'}]}>
    <path fill="var(--sec-mantle)" d="M0 98H460V248H0Z"/>
    <path className="sec-sea" d="M0 39H460V137L280 99L246 78L230 85L214 78L180 99L0 137Z"/>
    <path className="sec-litho" d="M0 137L180 99L214 78L230 85Q164 164 0 189Z"/>
    <path className="sec-litho" d="M460 137L280 99L246 78L230 85Q296 164 460 189Z"/>
    <path className="sec-crust" d="M0 137L180 99L214 78L230 85L246 78L280 99L460 137V146L280 108L246 87L230 94L214 87L180 108L0 146Z"/>
    {rock&&<path d="M190 199Q221 147 228 85H232Q239 147 270 199Q228 182 190 199" fill="var(--sec-melt)"/>}
    {seismic&&<Quakes points={[[177,108],[203,97],[220,91],[243,89],[254,97],[280,105]]}/>}
  </Sketch>
  if(id==='subduction')return <Sketch label={label}
    tags={[{x:74,y:96,text:'大洋板块'},{x:176,y:48,text:'海沟',leader:'M176 55L187 122'},
      {x:305,y:28,text:'火山'},{x:392,y:142,text:'大陆一侧'},
      {x:109,y:213,text:seismic?'震源逐渐加深':'板块向下弯曲',leader:'M172 204L230 175'}]}
    arrows={[{d:'M27 121H130'},{d:'M202 160L251 209'},{d:'M428 101H359'},...(rock?[{d:'M310 179L306 82',tone:'heat' as const}]:[])]}>
    <path fill="var(--sec-mantle)" d="M0 113H460V248H0Z"/>
    <path className="sec-sea" d="M0 71H246L187 125L142 105H0Z"/>
    <path className="sec-litho" d="M0 105H142Q167 106 187 125Q234 159 306 248H261Q200 174 164 152Q144 138 122 138H0Z"/>
    <path className="sec-crust" d="M0 105H142Q167 106 187 125Q234 159 306 248H294Q226 166 181 133Q162 114 140 114H0Z"/>
    <path className="sec-upper" d="M187 125L246 71L281 65L306 36L325 62L374 57L403 64L460 59V159H299L225 158Q204 138 187 125Z"/>
    <path d="M245 71L281 65L306 36L325 62L374 57L403 64L460 59" className="sec-ridge"/>
    {rock&&<>
      <path d="M272 190Q300 156 304 39H308Q311 162 344 195Q310 183 272 190" fill="var(--sec-melt)"/>
      <path d="M261 190L279 165M283 215L296 188M301 226L314 194" stroke="var(--sec-cold)" strokeDasharray="3 5" strokeWidth="4"/>
    </>}
    {seismic&&<Quakes points={[[149,119],[175,130],[190,143],[209,156],[222,169],[237,179],[245,198],[265,210],[282,233]]}/>}
  </Sketch>
  if(id==='collision')return <Sketch label={label}
    tags={[{x:235,y:28,text:'褶皱山系'},{x:77,y:76,text:'大陆地壳'},{x:386,y:76,text:'大陆地壳'},
      {x:228,y:225,text:'山根',leader:'M228 201L235 173'}]}
    arrows={[{d:'M24 119H133'},{d:'M435 119H327'}]}>
    <path fill="var(--sec-mantle)" d="M0 126H460V248H0Z"/>
    <path className="sec-upper" d="M0 87L119 84L146 69L163 76L191 50L210 58L228 34L254 56L275 45L317 77L341 82L460 87V143Q352 129 279 171Q223 203 149 163Q92 139 0 144Z"/>
    <path className="sec-ridge" d="M0 87L119 84L146 69L163 76L191 50L210 58L228 34L254 56L275 45L317 77L341 82L460 87"/>
    {rock&&<g fill="none" stroke="var(--sec-rock)" strokeWidth="2.4">
      {[0,14,28].map(dy=><path key={dy} transform={`translate(0 ${dy})`} d="M108 90Q158 107 184 80Q195 62 210 80T238 72Q255 43 280 78Q304 94 348 96"/>)}
      <path d="M130 79L163 115L295 163M169 71L199 109L250 141"/>
    </g>}
    {seismic&&<Quakes points={[[139,94],[159,106],[177,119],[197,124],[204,109],[218,122],[237,131],[254,143]]}/>}
  </Sketch>
  return <Sketch label={label} tags={[{x:230,y:29,text:'走滑断层',leader:'M230 36V63'},
    {x:81,y:215,text:'地块甲'},{x:379,y:60,text:'地块乙'},{x:77,y:54,text:'河道',leader:rock?'M77 61V79':'M77 61V121'}]}
    arrows={[{d:'M169 208V149'},{d:'M291 40V102'}]}>
    <path className="sec-litho" d="M0 0H230V248H0Z"/>
    <path className="sec-upper" d="M230 0H460V248H230Z"/>
    <path d="M230 0V248" stroke="var(--sec-rock)" strokeWidth="3" strokeDasharray="9 4"/>
    {rock&&<path d="M0 125H460" stroke="var(--sec-cold)" opacity=".7" strokeDasharray="6 6" strokeWidth="3" fill="none"/>}
    <path d={rock?'M0 83H230V167H460':'M0 125H460'} stroke="var(--sec-cold)" fill="none" strokeWidth="7" strokeLinejoin="round"/>
    {seismic&&<Quakes points={[[228,54],[231,69],[227,103],[235,120],[232,171],[226,200],[229,221]]}/>}
  </Sketch>
}
const levels=['运动方向','地貌形成','地震位置']
export default function PlateBoundary(){
  const [id,change]=useLabState<string>('plate-boundary','subduction',v=>plates.some(p=>p.id===v))
  const [step,setStep]=useLabState<number>('plate-detail',0,v=>Number.isInteger(v)&&v>=0&&v<3)
  const plate=plates.find(p=>p.id===id)!
  const plane=id==='transform'?'俯视图':'剖面图'
  return <section className="reading-experiment sec" aria-label="板块边界与地震位置">
    <h3>海沟和火山为什么隔着一段距离？</h3>
    <p>从海底向陆地追踪一块下沉的板块，再换一种运动方式。哪些地方有海沟，哪些地方有山脉？</p>
    <div className="sec-buttons" role="group" aria-label="选择板块运动类型">
      {plates.map(p=><button key={p.id} type="button" aria-pressed={p.id===id} onClick={()=>change(p.id)}>{p.name}</button>)}
    </div>
    <div className="sec-view"><b>{plane}</b><span>{plate.example} · 示意</span></div>
    <Structure id={id} step={step} label={plate.name+plane+'。'+plate.steps[step]}/>
    <div className="sec-buttons sec-three" role="group" aria-label="选择观察内容">
      {levels.map((text,i)=><button type="button" key={text} aria-pressed={step===i} onClick={()=>setStep(i)}>{text}</button>)}
    </div>
    <p aria-live="polite" className="sec-note">{plate.steps[step]}</p>
    <small>箭头表示相对运动方向。图中各层厚度、深度和位置都未按实际比例绘制。</small>
    <Sources sources={sources}/>
  </section>
}
