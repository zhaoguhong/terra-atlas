import {test} from 'node:test'
import assert from 'node:assert/strict'
import {climateClass as classify} from '../src/lib/climate-class.ts'
import legend from '../public/data/climate-legend.json' with {type:'json'}
import monthly from '../public/data/learning-climate.json' with {type:'json'}

const equal=n=>Array(12).fill(n)
const halves=(summer,winter)=>[...Array(3).fill(winter),...Array(6).fill(summer),...Array(3).fill(winter)]
const sample=id=>monthly.places.find(p=>p.id==='climate-place-'+id)
const rotate=a=>[...a.slice(6),...a.slice(0,6)]
const code=(t,p=equal(100))=>classify(t,p).code

test('Beck V3 gates include 0 in D/EF, 10 in E, 18 in A/h and 22 in a',()=>{
  assert.equal(code(halves(11,0)),'Dfb')
  assert.equal(code(halves(11,.001)),'Cfb')
  assert.equal(code(halves(10,4)),'ET')
  assert.equal(code(halves(0,-8)),'EF')
  assert.equal(code(halves(22,18)),'Af')
  assert.equal(code(halves(22,17.999)),'Cfa')
  assert.equal(code(halves(22,14),equal(0)),'BWh')
  assert.equal(code(halves(22,13.999),equal(0)),'BWk')
  assert.equal(code(halves(21.999,3)),'Cfb')
  const short=[-38,-22,-15,-7,2,9,13,12,8,1,-10,-21]
  assert.equal(code(short),'Dfc')
  assert.equal(code([-38.001,...short.slice(1)]),'Dfd')
})

test('seasonal totals move the dry threshold even when annual rain and temperature are unchanged',()=>{
  const temps=halves(25,5)
  for(const [p,bonus,expected] of [[halves(55,5),280,'BSk'],[halves(5,55),0,'Csa'],[equal(30),140,'BSk']]){
    const result=classify(temps,p)
    assert.equal(result.annual,360)
    assert.equal(result.bonus,bonus)
    assert.equal(result.threshold,300+bonus)
    assert.equal(result.code,expected)
  }
  // Ratio 2.333 is strict in V3. Equality with either cutoff falls in the wetter group.
  assert.equal(classify(temps,halves(23.33,10)).bonus,140)
  assert.equal(classify(temps,halves(23.331,10)).bonus,280)
  assert.equal(code(halves(21,1),equal(30)),'Cfb')
  assert.equal(code(halves(21,1),equal(15)),'BSk')
  assert.equal(code(halves(21,1),equal(14.999)),'BWk')
  assert.equal(code(halves(21,1),equal(10)),'BWk')
})

test('V3 uses 60 mm and the annual sum for tropical subtypes and resolves dual dry seasons',()=>{
  assert.equal(code(equal(25),equal(60)),'Af')
  assert.equal(code(equal(25),[40,160,...Array(10).fill(130)]),'Am')
  assert.equal(code(equal(25),[39.999,160,...Array(10).fill(130)]),'Aw')
  const p=equal(80);p[0]=1;p[6]=1
  assert.equal(code(halves(25,7),p),'Csa')
  p[5]=81
  assert.equal(code(halves(25,7),p),'Cwa')
})

test('all monthly series are classified independently of the map and invariant under hemisphere swaps',()=>{
  const known=new Set(legend.map(e=>e.code))
  for(const p of monthly.places){
    const t=p.temperature,r=p.precipitation
    const result=classify(t,r)
    assert(known.has(result.code),p.name)
    assert(Math.abs(result.annual-p.annualPrecipitation)<.1,p.name)
    assert.equal(result.code,code(rotate(t),rotate(r)),p.name)
    for(const shift of [-10,-.5,0,3.5,10])for(const percent of [0,1,50,100,200]){
      const trial=classify(t,r,shift,percent)
      assert(known.has(trial.code),p.name)
      assert(Math.abs(trial.warmRain+trial.coolRain-result.annual*percent/100)<1e-7)
      assert(Math.abs(trial.mean-result.mean-shift)<1e-7)
    }
  }
  for(const [id,calculated,official] of [['urumqi','Dfb','BSk'],['beijing','Dwa','BSk'],['rome','Csa','Csa'],['harbin','Dwa','Dwa'],['tibetan-plateau','ET','ET']]){
    const site=sample(id)
    assert.equal(code(site.temperature,site.precipitation),calculated)
    assert.equal(legend.find(c=>c.value===site.climateValue).code,official)
  }
  assert.throws(()=>classify(equal(4),[2]),RangeError)
  assert.throws(()=>classify(equal(4),equal(-2)),RangeError)
  assert.throws(()=>classify(equal(4),equal(8),11),RangeError)
})

test('the ten calendar cities and climate charts agree on the cell and all twelve months',async()=>{
  const {default:calendar}=await import('../data/reading/explore/china-seasons.json',{with:{type:'json'}})
  assert.equal(calendar.places.length,10)
  for(const point of calendar.places){
    const sample=monthly.places.find(site=>point.ref===site.sourceCityId||point.id===site.referenceCardId)
    const [x,y]=point.point
    assert.deepEqual(sample.sampleCoordinates,[Math.floor(x*2)/2+.25,Math.ceil(y*2)/2-.25],point.name)
    for(const [key,table] of [['temp','temperature'],['rain','precipitation']]){
      assert.equal(point[key].length,12)
      point[key].forEach((value,i)=>assert(Math.abs(value-sample[table][i])<.00051,point.id+' '+table+' '+i))
    }
  }
})
