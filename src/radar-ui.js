import { HZ, MIN_SCORE_SPEED, RADAR_WINDOW } from './sim.js'

const WARN_AT=165
const headlines=[
  'Die Personalabteilung hat jetzt ein Passbild.',
  'Das Passbild läuft über die Reisekosten.',
  'Auf dem Weg zum Kunden. Laut Kalender schon da.',
  'Der Kunde wollte wissen, wo ich bin. Foto folgt.',
]
const replies=[
  'Du hast zurückgeblitzt. Die Behörde blinzelt noch.',
  'Der Blitzer hat zuerst angefangen.',
  'Beide Fotos bitte an die Buchhaltung.',
  'Zurückgeblitzt. Eins zu eins gegen Flensburg.',
]

function caption(r,index){
  if(!r.points)return r.best.offLane?'Gutes Foto. Falsche Spur.':'Die Kamera dachte, du parkst.'
  if(r.replies>=4)return 'Der Blitzer führt dich jetzt als Fotografen.'
  if(r.photos>=6)return 'Die Buchhaltung fragt nach einem Mengenrabatt.'
  if(r.best.speed>=400)return 'Das Foto kam nach dir beim Kunden an.'
  const lines=r.best.reply?replies:headlines
  return lines[index%lines.length]
}

export function radarDisplay(el,flashButton,audio,points){
  const nav=el('navigation'),panel=el('radarHud'),bar=el('radarBar')
  const title=el('radarTitle'),value=el('radarValue'),lamp=el('flashInfo')
  let previous=null,remark=Math.floor(Math.random()*headlines.length)
  function update(run){
    const {last,next,armed}=run.radar
    const metres=Math.ceil(next-run.distance)
    const result=last && run.tick-last.tick<2*HZ
    const visible=result || metres<=WARN_AT
    if(last!==previous){
      if(last)audio.shutter()
      previous=last
    }
    const ready=!result && metres<=RADAR_WINDOW && run.onLeft && !armed
    flashButton.classList.toggle('counter',ready)
    lamp.classList.toggle('counter',ready)
    if(panel.hidden===visible){
      panel.hidden=!visible
      nav.classList.toggle('measuring',visible)
    }
    if(!visible)return
    let label,amount,state
    if(result){
      state=last.points?'success':'miss'
      label=last.points?(last.reply?'Zurückgeblitzt!':'Mitarbeiterfoto'):(last.offLane?'Falsche Spur':'Unter 180 km/h')
      amount=last.points?'+'+points.format(last.points)+' Pkt.':'0 Pkt.'
    }else{
      state=!run.onLeft?'miss':armed?'armed':ready?'ready':'approach'
      label=!run.onLeft?'Blitzer · nur links':run.speed<MIN_SCORE_SPEED?'Blitzer · ab 180 km/h':
        armed?'Doppelblitz ✓':ready?'Jetzt zurückblitzen!':'Blitzer · Licht ab 60 m'
      amount=metres+' m'
    }
    if(panel.dataset.phase!==state)panel.dataset.phase=state
    if(title.textContent!==label)title.textContent=label
    if(value.textContent!==amount)value.textContent=amount
    const fraction=result?1-(run.tick-last.tick)/(2*HZ):1-metres/WARN_AT
    bar.style.transform='scaleX('+fraction+')'
  }
  function receipt(r,quips){
    el('radarSlip').hidden=!r.photos
    if(!r.photos)return
    el('radarSpeed').textContent=r.best.speed+' km/h'
    el('radarTotal').textContent=r.photos+(r.photos===1?' Blitzerfoto':' Blitzerfotos')+' · +'+points.format(r.points)+' Pkt.'
    el('radarJoke').textContent=quips?caption(r,remark++):r.replies+'× zurückgeblitzt'
  }
  return {update,receipt}
}
