import provinceNames from '../data/province-names.json' with {type:'json'}
import additionalNames from '../data/bound-place-names.json' with {type:'json'}
import pinyin from '../data/place-pinyin.json' with {type:'json'}
import bindings from '../data/feature-bindings.json' with {type:'json'}
import type {Knowledge} from '../types'

export function cardSearchNames(card:Knowledge){
  const syllables=(pinyin as Record<string,string>)[card.id]?.split(' ')||[]
  const fullNames=((bindings as Record<string,string[]>)[card.id]||[]).map(id=>(provinceNames as Record<string,string>)[id])
  const aliases=(additionalNames as Record<string,string[]>)[card.id]||[]
  return [card.name.split('：')[0],card.name,card.englishName,...fullNames,...card.aliases,...aliases,
    ...(card.tags||[]),syllables.join(''),syllables.map(s=>s[0]).join('')]
}
