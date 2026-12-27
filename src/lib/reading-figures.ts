import rawMedia from '../data/reading-figures.json' with {type:'json'}
import type {ReadingMedia} from '../types'

export const mediaById=new Map((rawMedia as ReadingMedia[]).map(item=>[item.id,item]))
