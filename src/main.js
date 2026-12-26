import { createRun, step, LEFT, RIGHT, GAS, BRAKE, FLASH, HZ } from './sim.js'
import { DriveAudio } from './audio.js'
import { getBoard, scoreLink } from './leaderboard.js'
import { createDrive } from './drive.js'

const el=id=>document.getElementById(id)
const points=new Intl.NumberFormat('de-DE')
const km=m=> (m/1000).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' km'
const labels={end:'Feierabend!',paused:'Pause',help:'Spielhilfe',board:'Rangliste',error:'Startproblem'}
const audio=new DriveAudio()
const controls=new Map()
let screen='intro', sound=true, best=0n, run, seed, inputs, pulse=0, lastMask=0
let draw, loading, lastTime, remainder=0
let pendingFrame=0
try{
  best=BigInt(localStorage.getItem('hpd.best')||'0')
  sound=localStorage.getItem('hpd.sound')!=='off'
}catch { /* Private sessions can play without a saved record. */ }

function saveLocal(key,value){
  try{localStorage.setItem('hpd.'+key,value)}catch{}
}

function show(name){
  screen=name
  document.body.dataset.screen=name
  controls.clear()
  pulse=0
  document.activeElement?.blur()
  if(name!=='play')audio.silence()
  if(name==='menu')el('record').textContent=best?'Rekord '+points.format(best):'Endlosfahrt'
  const panel=!!labels[name]
  el('overlay').hidden=!panel
  if(!panel)return
  el('heading').textContent=labels[name]
  for(const id of ['help','board','error','stats'])el(id).hidden=id!==(name==='end'?'stats':name)
  el('confirm').querySelector('span').textContent=({end:'Nochmal fahren',paused:'Weiterfahren',error:'Neu laden'})[name]||'Zurück'
  el('home').hidden=!['end','paused','error'].includes(name)
  el('dismiss').hidden=name==='end'||name==='error'
  document.querySelector('.panel').scrollTop=0
}

function menu(){show('menu')}
function skip(){if(screen==='intro')menu()}
el('intro').onclick=skip
setTimeout(skip,1900)
el('rules').onclick=()=>show('help')
el('home').onclick=menu
el('confirm').onclick=()=>{
  if(screen==='end')start()
  else if(screen==='paused')resume()
  else if(screen==='error')location.reload()
  else menu()
}
el('dismiss').onclick=()=>screen==='paused'?resume():menu()
el('overlay').onclick=event=>{
  if(event.target===el('overlay')&&['board','help'].includes(screen))menu()
}

async function board(force=false){
  show('board')
  const rows=el('rows')
  rows.textContent='Lade Rangliste …'
  el('reload').disabled=true
  try{
    const list=await getBoard({force})
    rows.replaceChildren()
    if(!list.length)rows.textContent='Noch keine Einträge. Hol dir Platz 1!'
    for(const [i,row] of list.entries()){
      const item=document.createElement('div')
      item.className='entry'
      const name=document.createElement('span')
      name.textContent=row.name
      const position=document.createElement('b')
      position.textContent=String(i+1).padStart(2,'0')
      const score=document.createElement('strong')
      score.textContent=points.format(BigInt(row.score))
      item.append(position,name,score)
      rows.append(item)
    }
  }catch{
    rows.textContent='GitHub ist gerade nicht erreichbar. Bitte versuche es später erneut.'
  }finally{el('reload').disabled=false}
}
el('ranking').onclick=()=>board()
el('reload').onclick=()=>board(true)

function soundStatus(){
  el('sound').querySelector('use').setAttribute('href',sound?'#volume':'#muted')
  el('sound').setAttribute('aria-label',sound?'Ton ausschalten':'Ton einschalten')
}
soundStatus()
el('sound').onclick=()=>{
  sound=!sound
  saveLocal('sound',sound?'on':'off')
  soundStatus()
  audio.enable(sound)
}
el('fullscreen').hidden=!document.fullscreenEnabled
el('fullscreen').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}

function finish(){
  show('crash')
  audio.crash()
  const record=run.score>best
  if(record){
    best=run.score
    saveLocal('best',String(best))
  }
  el('scoreLabel').textContent=record?'Neuer persönlicher Rekord':'Punkte'
  el('result').textContent=points.format(run.score)
  const stats=[['Strecke',km(run.distance)],['Spitze',Math.round(run.bestSpeed)+' km/h'],['Überholt',points.format(run.overtakeCount)]]
  el('numbers').replaceChildren()
  for(const [title,value] of stats){
    const pair=document.createElement('div')
    const label=document.createElement('small')
    label.textContent=title
    const number=document.createElement('strong')
    number.textContent=value
    pair.append(number,label)
    el('numbers').append(pair)
  }
  const {url,copyText}=scoreLink(seed,inputs,run)
  el('send').href=url
  el('replay').hidden=!copyText
  el('replay').value=copyText||''
  el('replay').onclick=()=>el('replay').select()
  el('sendHint').textContent=copyText
    ? 'Kopiere den Fahrbericht ins GitHub-Issue und sende ihn ab. Dein Profilname und die Fahrt werden öffentlich.'
    : 'Sende das vorausgefüllte Issue auf GitHub ab. Dein Profilname und die Fahrt werden öffentlich. Die Prüfung dauert einen Moment.'
  if(navigator.clipboard && copyText)el('send').onclick=()=>{navigator.clipboard.writeText(copyText).catch(()=>{})}
  else el('send').onclick=null
  setTimeout(()=>show('end'),470)
}

// Use real elements for the score, feedback and speed, independent of WebGL resolution.
const ticks=[]
for(let i=0;i<=58;i++){
  const tick=document.createElementNS('http://www.w3.org/2000/svg','path')
  tick.setAttribute('d','M120 16V'+(i%5===0?32:25))
  tick.setAttribute('transform','rotate('+(-121+i*3.65)+' 120 120)')
  tick.setAttribute('stroke-width',i%5===0?'3.5':'2')
  ticks.push(tick)
  el('arc').append(tick)
}
let lit=-1
function hud(){
  el('points').textContent=points.format(run.score)
  el('combo').textContent='×'+run.combo
  el('speed').textContent=Math.round(run.speed)
  const fill=Math.round(run.speed/465*58)
  if(fill!==lit){
    ticks.forEach((element,i)=>element.setAttribute('stroke',i>fill?'#ffffff52':i>fill-4?'#ff3036':'white'))
    lit=fill
  }
  const age=(run.tick-run.gainTick)/HZ
  el('bonus').textContent=age<.83?'+'+points.format(run.lastGain):''
  el('bonus').style.opacity=Math.min(1,Math.max(0,(.83-age)*3))
  const lamp=el('flashInfo')
  lamp.classList.toggle('on',run.flash>.2)
  lamp.classList.toggle('ready',run.flashReady)
  document.querySelector('[data-key="16"]').classList.toggle('ready',run.flashReady||run.flash>.2)
  const notice=el('notice')
  notice.classList.toggle('alert',run.blocked||run.slow)
  if(run.blocked)notice.textContent=run.waiting?'Mitte belegt · Bremsen!':'Lichthupe + bremsen!'
  else if(run.slow)notice.textContent='Zu langsam  −600 Pkt./s'
  else if(run.slowTicks)notice.textContent='Gas geben · 180 km/h'
  else if(!run.onLeft)notice.textContent='Nur links gibt’s Punkte'
  else if(run.tick<270 && run.flashReady && matchMedia('(pointer:coarse)').matches)notice.textContent='Lichthupe antippen'
  else notice.textContent=''
}

function pause(){
  if(screen!=='play')return
  cancelAnimationFrame(pendingFrame)
  show('paused')
}
function resume(){
  show('play')
  audio.enable(sound)
  lastTime=performance.now()
  pendingFrame=requestAnimationFrame(animate)
}
function animate(now){
  if(screen!=='play')return
  const dt=Math.max(0,Math.min((now-lastTime)/1000,.12))
  lastTime=now
  remainder+=dt*HZ
  let held=0
  for(const bit of controls.values())held|=bit
  while(remainder>=1&&!run.crashed){
    const mask=pulse|held
    if(mask!==lastMask){
      inputs.push([run.tick,mask])
      lastMask=mask
    }
    step(run,mask)
    pulse=0
    remainder--
  }
  const brake=!!(held&BRAKE)
  hud()
  draw(run,brake,dt)
  if(run.crashed)return finish()
  audio.update(run,brake)
  pendingFrame=requestAnimationFrame(animate)
}

function prepare(){
  if(!loading)loading=createDrive(el('world')).then(render=>{draw=render})
  return loading
}
async function start(){
  if(!['menu','end'].includes(screen)||el('start').disabled)return
  audio.enable(sound)
  el('start').disabled=true
  const title=el('start').querySelector('span')
  title.textContent='Motor startet …'
  try{
    await prepare()
    if(!['menu','end'].includes(screen))return
    seed=crypto.getRandomValues(new Uint32Array(1))[0]
    run=createRun(seed)
    inputs=[]
    lastMask=remainder=0
    hud()
    draw(run,false,0)
    resume()
  }catch(error){
    console.error(error)
    el('error').textContent='Die 3D-Ansicht konnte nicht starten. Prüfe, ob WebGL 2 und die Hardwarebeschleunigung im Browser verfügbar sind.'
    show('error')
  }finally{
    title.textContent='Fahrt starten'
    el('start').disabled=false
  }
}
el('start').onclick=start
el('pauseGame').onclick=pause
const keys={ArrowLeft:LEFT,KeyA:LEFT,ArrowRight:RIGHT,KeyD:RIGHT,ArrowUp:GAS,KeyW:GAS,ArrowDown:BRAKE,KeyS:BRAKE,Space:FLASH}
function press(id,bit){
  if(screen!=='play')return
  if(bit===FLASH)audio.click()
  if(bit===GAS||bit===BRAKE)controls.set(id,bit)
  else pulse|=bit
}
window.addEventListener('keydown',event=>{
  if(event.altKey||event.metaKey||event.ctrlKey)return
  if(screen==='intro')return skip()
  if(event.code==='Escape'||event.code==='KeyP'){
    if(event.repeat)return
    if(screen==='play')pause()
    else if(screen==='paused')resume()
    else if(screen!=='crash')menu()
    return
  }
  if(screen==='play'&&keys[event.code]){
    event.preventDefault()
    if(!event.repeat)press(event.code,keys[event.code])
  }else if(event.code==='Enter'&&!event.repeat&&event.target===document.body){
    if(screen==='paused')resume()
    else start()
  }
})
window.addEventListener('keyup',event=>controls.delete(event.code))
window.addEventListener('blur',pause)
window.addEventListener('resize',()=>{
  // The drawing buffer is reset on resize, even when the game clock is stopped.
  requestAnimationFrame(()=>{
    if(draw && run && ['paused','crash','end'].includes(screen))draw(run,false,0)
  })
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',event=>{
    event.preventDefault()
    button.setPointerCapture(event.pointerId)
    press(event.pointerId,Number(button.dataset.key))
  })
  button.addEventListener('lostpointercapture',event=>controls.delete(event.pointerId))
}
prepare().catch(()=>{})
