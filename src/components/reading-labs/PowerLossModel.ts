export const sentMW=800
export const segmentKm=200
export const segmentCount=12
export const maxKm=segmentKm*segmentCount
export const options=[800,1600] as const
type Boost=typeof options[number]
type Voltage=400|Boost
type State={km:number;kv:Boost}
export const initial:State={km:1000,kv:800}

export function valid(v:{km:number;kv:number}):v is State{
  return !!v&&Number.isInteger(v.km)&&v.km>=segmentKm&&v.km<=maxKm&&
    v.km%segmentKm===0&&options.some(kv=>kv===v.kv)
}

// Steady two-wire DC. Voltage is measured between conductors at the source.
// Using kA and ohms gives kV for voltage drops and MW for losses directly.
export function transmission(km:number,kv:Voltage){
  const ohms=2*km*.01
  const kiloamps=sentMW/kv
  const lost=kiloamps**2*ohms
  return {km,kv,ohms,amps:kiloamps*1000,lost,received:sentMW-lost,
    receivedKV:kv-kiloamps*ohms,perSegment:lost/(km/segmentKm)}
}
