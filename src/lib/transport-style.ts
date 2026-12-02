import type {TransportKind} from '../types'

export const transportClasses = {
  highspeed:{layer:'highspeedRail',label:'高铁',color:'#b54038',dark:'#ff8d86'},
  rail:{layer:'conventionalRail',label:'普速铁路',color:'#425e71',dark:'#b1cbdb'},
  expressway:{layer:'expressways',label:'高速公路',color:'#9b6413',dark:'#f4c46b'},
} as const
export const transportKinds:TransportKind[] = ['highspeed','rail','expressway']
