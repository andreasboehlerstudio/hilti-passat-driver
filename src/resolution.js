// Use gameplay frame times only. Lower resolution independently of geometry,
// effects and the DOM HUD. Desktop Ultra always uses the selected resolution.
export function adaptiveResolution({mode,handheld}){
  const ultra=mode==='ultra'
  let scale=1, elapsed=0, frames=0, near30=0, slow=0, steady=0

  function restart(){
    elapsed=frames=near30=slow=steady=0
  }
  function sample(dt){
    if((ultra&&!handheld)||!(dt>0&&dt<.2))return false
    elapsed+=dt
    frames++
    if(Math.abs(dt-1/30)<.003)near30++
    if(elapsed<1.15||frames<14)return false

    // Power saving can cap requestAnimationFrame at 30 Hz. Distinguish a
    // regular cadence from erratic frame times with the same average.
    const average=elapsed/frames
    const capped=handheld&&near30>=frames*.85&&average<.036
    elapsed=frames=near30=0
    slow=!capped&&average>(ultra?.036:.026) ? slow+1 : 0
    steady=capped||average<(ultra?.028:.018) ? steady+1 : 0

    // A single heavy section should not soften the image on phones.
    let next=scale
    if(slow>=(handheld?2:1)){
      next=ultra ? Math.max(.75,scale*.9) : Math.max(.58,scale*.83)
    }else if(steady>=(capped?5:3)){
      next=Math.min(1,scale+.08)
    }
    if(next===scale)return false
    scale=next
    slow=steady=0
    return true
  }
  return {get scale(){return scale},sample,restart}
}
