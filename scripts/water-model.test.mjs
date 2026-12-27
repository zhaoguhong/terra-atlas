import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  balance,durations,rainDepth,isRain,halves,release,lastDay,initialVolume,lastYear,lakeHistory,initialSalt,inputSalt,
} from '../src/components/reading-labs/waterModel.ts'

function close(actual,expected){assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected)}

test('unit rainfall: 845 choices conserve 60 mm and never turn a slower storm into extra runoff',()=>{
  for(let space=0;space<=60;space+=5)for(let limit=0;limit<=60;limit+=5){
    let previous=rainDepth
    for(const hours of durations){
      const settings={hours,space,limit}
      assert.ok(isRain(settings))
      const {rate,stored,drainage,runoff,firstMinute}=balance(settings)
      close(rate*hours,60)
      close(stored+drainage+runoff,60)
      assert.ok(runoff>=0&&runoff<=previous&&drainage>=0&&stored===space)
      close(drainage,Math.min(limit,rate)*(hours-space/rate))
      if(firstMinute===null)close(runoff,0)
      else{
        assert.ok(firstMinute>=0&&firstMinute<60*hours)
        close(rate*firstMinute/60,space)
        close((rate-limit)*(hours-firstMinute/60),runoff)
      }
      previous=runoff
    }
  }
  for(const patch of [{hours:.05},{space:3},{limit:65},{space:'5'}])
    assert.equal(isRain({hours:1,space:5,limit:0,...patch}),false)
  assert.deepEqual(balance({hours:2,space:20,limit:10}),
    {rate:30,stored:20,drainage:40/3,runoff:40-40/3,firstMinute:40})
})

test('daily baseflow equals the exact decrease in each store for every half-life and day',()=>{
  for(const half of halves){
    let remaining=initialVolume
    for(let day=0;day<=lastDay;day++){
      const {left,today,total}=release(day,half)
      close(remaining-today,left)
      close(left+total,initialVolume)
      if(day%half===0)close(left,initialVolume/2**(day/half))
      remaining=left
    }
  }
  assert.ok(release(1,3).today>release(1,12).today)
  assert.ok(release(12,3).today<release(12,12).today)
})

test('annual salt and water budgets: both limits, 19 mixed cases and dilution in the outlet',()=>{
  for(let percent=0;percent<=100;percent+=5){
    const {states,outlet,evaporated}=lakeHistory(percent)
    close(outlet+evaporated,20)
    assert.equal(states.length,lastYear+1)
    let mass=initialSalt
    for(const {year,mass:next,saltOut,concentration} of states){
      close(next,mass+(year?inputSalt:0)-saltOut)
      close(next,concentration*100000)
      if(year)close(saltOut,concentration*outlet*1000)
      assert.ok(next>=mass&&saltOut>=0)
      if(percent===100)close(concentration,.2+.04*year)
      if(percent===0)close(concentration,.2)
      if(percent===50)close(concentration,.4-.2*(10/11)**year)
      mass=next
    }
  }
})
