import {catalog,passengerStyles,freightStyles,vanStyles,cabStyles} from './vehicle-catalog.js'

// Keep the cosmetic shuffle separate from the replay RNG. A model appears
// exactly once per deck and stays out of the first few draws after a refill.
const paints=[0x414c5b,0xb7bdc1,0x26334a,0xeee9da,0x252326,0x476474,0x706459,0x852224,0x9799a0,
  0x346357,0x246ca0,0xcc6c23,0x70182b,0xc0ad98,0x2a8589]
const cabs=[0x235783,0x972d2b,0xd4d8da,0x156469,0x343e51,0xe5dfcf,0x3b5064,0xbe4d22,0x647447,0xf5bd36,0x973b60]
const exotic=[0xff990d,0xc41b13,0x227ab4,0xe5d61c,0x11818a,0x782ebc,0xe0e2e8]

export function fleetSequence(seed){
  function shuffleIndex(state){
    return n=>{
      state=(Math.imul(state,1664525)+1013904223)>>>0
      return Math.floor(state*n/4294967296)
    }
  }
  const index=shuffleIndex(seed)
  function deck(source,draw=index){
    const cards=source.slice(),recent=[]
    const gap=Math.min(4,Math.floor(source.length/2))
    let next=cards.length
    return ()=>{
      if(next===cards.length){
        // Leave at least one valid draw at every step, without retry loops.
        for(let i=0;i<cards.length;i++){
          let choice=i,options=0
          for(let j=i;j<cards.length;j++){
            if(i<gap&&recent.slice(i).includes(cards[j]))continue
            if(draw(++options)===0)choice=j
          }
          ;[cards[choice],cards[i]]=[cards[i],cards[choice]]
        }
        next=0
      }
      const value=cards[next++]
      if(recent.length===gap)recent.shift()
      recent.push(value)
      return value
    }
  }
  const tractor=deck(cabStyles,shuffleIndex(seed^0x39ad1487))
  const car=deck(passengerStyles.filter(s=>!vanStyles.includes(s)))
  const van=deck(vanStyles),trailer=deck(freightStyles)
  let cursor=0,vanSlot=0
  const paint=deck(paints),cab=deck(cabs),bright=deck(exotic)
  return kind=>{
    if(kind==='truck')return {style:trailer(),color:cab(),cab:tractor()}
    if(kind==='car'){
      // Scatter the three van liveries through the deck. Leaving the fourth
      // slot for a different silhouette prevents two vans back to back.
      if(cursor%4===0)vanSlot=index(3)
      const style=cursor++%4===vanSlot?van():car()
      return {style,color:style==='courier'||style==='service'?catalog[style][0]:paint()}
    }
    return {style:kind,color:bright()}
  }
}
