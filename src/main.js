import { createRun, step, LEFT, RIGHT, GAS, BRAKE, FLASH, BLINK, HZ, MAX_SPEED } from './sim.js'
import { rankAt, ranks } from './ranks.js'
import { shareCard, scoreCard, savedCard, challengeTarget, readChallenge, nickname } from './share.js'
import { DriverVoice } from './voice.js'
import comments from '../scripts/lines.json'
import { DriveAudio } from './audio.js'
import { radarDisplay } from './radar-ui.js'
import { getBoard, buildReplay, pendingRun, submitScore, subscribe } from './leaderboard.js'
import { attachTouch } from './device.js'
import { routeAt, stagesForMenu } from './route.js'
import { region } from './regions.js'
import { citySubjects } from './cities.js'
import { createDrive } from './drive.js'
import { routeLoader } from './route-loading.js'

const el=id=>document.getElementById(id)
const routeLoad=routeLoader()
const points=new Intl.NumberFormat('de-DE')
const km=m=> (m/1000).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' km'
const labels={maps:'Karte wählen',newsletter:'Newsletter',quality:'Grafik',end:'Feierabend!',paused:'Pause',help:'Spielhilfe',about:'Über das Spiel',board:'Rangliste',error:'Startproblem'}
const audio=new DriveAudio()
const voice=new DriverVoice(audio)
let quips=true,voiceTimer
const controls=new Map()
const flashButton=document.querySelector('[data-key="16"]')
const radar=radarDisplay(el,flashButton,audio,points)
const scorePanel=document.querySelector('.score')
const indicatorButton=document.querySelector('[data-key="32"]')
const indicatorInfo=el('indicatorInfo')
let mapView='city'
let quality='auto', weather='auto', stage=stagesForMenu[0]
let screen='intro', sound=true, best=0n, run, seed, inputs, pulse=0, lastMask=0
let bestCard, lastCard
let draw, loading, lastTime, remainder=0
let pendingFrame=0
try{
  if(localStorage.getItem('hpd.mapView')==='road')mapView='road'
  const destination=localStorage.getItem('hpd.stage')
  stage=stagesForMenu.find(s=>s.city===destination)||stage
  const storedSky=localStorage.getItem('hpd.weather')
  if(['auto','clear','rain','snow'].includes(storedSky))weather=storedSky
  const saved=localStorage.getItem('hpd.graphics')
  if(['auto','ultra','eco'].includes(saved))quality=saved
  best=BigInt(localStorage.getItem('hpd.best')||'0')
  bestCard=savedCard(localStorage.getItem('hpd.bestCard'),best)
  sound=localStorage.getItem('hpd.sound')!=='off'
  quips=localStorage.getItem('hpd.voice')!=='off'
}catch { /* Private sessions can play without a saved record. */ }

function saveLocal(key,value){
  try{localStorage.setItem('hpd.'+key,value)}catch{}
}

// Freeze the target when the run starts. Opening a second invitation or
// going back in the browser must not change the result of a running drive.
let runGoal=null,challenger=''
function showInvitation(){
  const invite=readChallenge(location.hash)
  const prompt=el('challengePrompt')
  prompt.hidden=!invite
  el('startCaption').textContent=invite?.name?'Rekord knacken':'Fahrt starten'
  if(!invite)return
  const {name,score}=invite
  prompt.textContent=(name?name+' · ':'Knacke ')+points.format(score)+(score===1n?' Punkt':' Punkte')
}
window.addEventListener('hashchange',()=>{if(screen==='menu')showInvitation()})

function show(name){
  stopShowcase()
  screen=name
  document.body.dataset.screen=name
  el('overlay').classList.remove('entering-name')
  if(name==='menu'){
    showInvitation()
    el('menuRoad').textContent=stage.road
    el('menuDestination').textContent=stage.city
    queueShowcase()
  }
  controls.clear()
  resetTouch()
  pulse=0
  document.activeElement?.blur()
  if(name!=='play')audio.silence()
  if(name!=='play'&&name!=='end')voice.pause()
  el('voiceStatus').classList.remove('visible')
  if(name==='menu'){
    const record=el('record')
    const label=record.querySelector('span')
    label.textContent=best?'Rekord ':'Endlosfahrt'
    if(best){
      const value=document.createElement('strong')
      value.textContent=points.format(best)
      label.append(value)
    }
    record.disabled=!bestCard
    if(bestCard)record.setAttribute('aria-label','Rekord '+points.format(best)+' als Bild teilen')
  }
  const panel=!!labels[name]
  el('overlay').hidden=!panel
  if(!panel)return
  el('heading').textContent=name==='end'&&runGoal!==null
    ? (run.score>runGoal?'Geknackt!':'Nicht ganz!')
    : labels[name]
  for(const id of ['maps','newsletter','quality','help','about','board','error','stats'])el(id).hidden=id!==(name==='end'?'stats':name)
  el('confirm').querySelector('span').textContent=({end:'Nochmal fahren',paused:'Weiterfahren',error:'Neu laden'})[name]||'Zurück'
  el('home').hidden=!['end','paused','error'].includes(name)
  el('dismiss').hidden=name==='end'||name==='error'
  if(name==='end'||name==='newsletter')prepareSubscription(name==='end')
  if(name==='board'||name==='end')showScoreForm()
  document.querySelector('.panel').scrollTop=0
}

// Silent attract mode. The score, input replay and game clock stay untouched.
let showcaseTimer=0,showcaseFrame=0,sceneNumber=0
const still=matchMedia('(prefers-reduced-motion: reduce)')
function stopShowcase(){
  clearTimeout(showcaseTimer)
  cancelAnimationFrame(showcaseFrame)
  document.body.classList.remove('cinema')
}
function queueShowcase(){
  if(el('shareDialog').open||still.matches||quality==='eco'||navigator.connection?.saveData||document.hidden)return
  showcaseTimer=setTimeout(()=>{
    if(screen!=='menu'||!draw||document.hidden)return
    const index=sceneNumber++
    const demo=createRun(100+index)
    demo.cars=demo.cars.filter(car=>car.z>55)
    const start=performance.now()
    // Keep every menu shot on the selected stage, including the approach.
    const arrival=stage.length-550
    const position=[innerWidth<innerHeight?235:142,arrival,.34*arrival,.72*arrival]
    const offset=stage.start+position[index%position.length]
    let previous=start-50
    function track(now){
      if(screen!=='menu'||document.hidden)return stopShowcase()
      const elapsed=(now-start)*.001
      if(elapsed>=10.8){
        stopShowcase()
        queueShowcase()
        return
      }
      if(now-previous>=32){
        const dt=Math.min(.1,(now-previous)/1000)
        previous=now
        demo.tick=Math.floor(elapsed*60)
        demo.distance=offset+elapsed*28
        for(const car of demo.cars)car.z-=dt*(car.lane===0?5:7)
        const p=Math.min(1,elapsed/10.8)
        draw(demo,false,dt,{index,progress:p*p*(3-2*p)})
        document.body.classList.toggle('cinema',elapsed<9.5)
      }
      showcaseFrame=requestAnimationFrame(track)
    }
    showcaseFrame=requestAnimationFrame(track)
  },4100)
}
still.addEventListener('change',()=>{
  stopShowcase()
  if(screen==='menu')queueShowcase()
})
function menu(){show('menu')}
function skip(){if(screen==='intro')menu()}
el('intro').onclick=skip
setTimeout(skip,1900)
const qualityOptions=document.querySelectorAll('[data-quality]')
const weatherOptions=document.querySelectorAll('[data-weather]')
for(const button of weatherOptions)button.onclick=()=>{
  weather=button.dataset.weather
  saveLocal('weather',weather)
  highlightQuality()
  draw?.setWeather(weather)
}
function highlightQuality(){
  for(const button of weatherOptions)button.setAttribute('aria-pressed',String(button.dataset.weather===weather))
  for(const button of qualityOptions){
    button.setAttribute('aria-pressed',String(button.dataset.quality===quality))
  }
}
for(const button of qualityOptions)button.onclick=()=>{
  quality=button.dataset.quality
  saveLocal('graphics',quality)
  highlightQuality()
  draw?.setQuality(quality)
}
el('graphics').onclick=()=>{
  highlightQuality()
  show('quality')
}
el('rules').onclick=()=>show('help')
function openAbout(){
  show('about')
  el('dismiss').focus({preventScroll:true})
}
el('studioInfo').onclick=openAbout

const citySearch=el('findCity'),stageList=el('stageList')
const normalizeCity=name=>name.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/([aou])e/g,'$1')
const terrainFilters=Array.from(el('mapFilters').querySelectorAll('button'))
const viewButtons=Array.from(el('mapView').querySelectorAll('button'))
const renderMapImages=[]
let terrain=terrainFilters[0],startOnSelect=false,mapSession=0
const choices=stagesForMenu.map(leg=>{
  const button=document.createElement('button')
  button.className='stage'
  const number=document.createElement('small')
  number.textContent=String(leg.index+1).padStart(2,'0')
  const shot=document.createElement('span')
  shot.className='stageShot'
  const img=new Image(320,180)
  img.alt=''
  img.loading='lazy'
  img.fetchPriority='low'
  img.decoding='async'
  const cityArt='./cities/'+number.textContent+'.webp'
  const preview='./previews/'+number.textContent+'.webp'
  shot.append(img,number)
  const copy=document.createElement('span')
  copy.className='stageCopy'
  const name=document.createElement('strong')
  name.textContent=leg.city
  const scene=document.createElement('span')
  const route=region(leg.city)
  const subject=citySubjects[leg.index]
  let artAvailable=true
  function renderImage(){
    const useArt=mapView==='city'&&artAvailable
    const src=useArt?cityArt:preview
    scene.textContent=useArt?subject:route.title
    if(img.getAttribute('src')!==src)img.src=src
  }
  img.onerror=()=>{
    if(img.getAttribute('src')!==cityArt)return
    artAvailable=false
    renderImage()
  }
  renderMapImages.push(renderImage)
  const from=document.createElement('span')
  from.textContent='ab '+leg.from
  const length=document.createElement('small')
  length.textContent=leg.km+' km'
  const stats=document.createElement('span')
  stats.className='stageStats'
  stats.append(from,length)
  copy.append(name,scene,stats)
  button.append(shot,copy)
  button.dataset.terrain=route.type
  button.dataset.search=normalizeCity([leg.city,route.title,subject].join(' '))
  button.onclick=()=>{
    if(el('start').disabled)return
    stage=leg
    sceneNumber=0
    saveLocal('stage',stage.city)
    if(startOnSelect){
      for(const choice of choices)choice.setAttribute('aria-pressed',String(choice===button))
      start()
    }else{
      menu()
      routeLoad.picked()
    }
  }
  stageList.append(button)
  return button
})
function updateMapView(){
  for(const button of viewButtons)button.setAttribute('aria-pressed',String(button.dataset.view===mapView))
  for(const renderImage of renderMapImages)renderImage()
}
for(const button of viewButtons)button.onclick=()=>{
  if(mapView===button.dataset.view)return
  mapView=button.dataset.view
  saveLocal('mapView',mapView)
  updateMapView()
}
function filterCities(){
  const q=normalizeCity(citySearch.value.trim())
  const types=terrain.dataset.terrain.split(' ')
  for(const filter of terrainFilters)filter.setAttribute('aria-pressed',String(filter===terrain))
  let visible=0
  for(const leg of stagesForMenu){
    const button=choices[leg.index]
    button.hidden=!(types[0]==='all'||types.includes(button.dataset.terrain))||!button.dataset.search.includes(q)
    button.setAttribute('aria-pressed',String(leg===stage))
    if(!button.hidden)visible++
  }
  el('noCity').hidden=visible!==0
  el('cityCount').textContent=visible+' / '+choices.length
  stageList.scrollTop=0
}
for(const filter of terrainFilters)filter.onclick=()=>{
  terrain=filter
  filterCities()
}
function resetMaps(){
  terrain=terrainFilters[0]
  citySearch.value=''
  filterCities()
}
el('resetMaps').onclick=resetMaps
// Keep the results visible above a mobile keyboard without resizing gameplay.
function sizeGallery(){
  if(screen!=='maps'||!window.visualViewport)return
  const view=window.visualViewport
  const overlay=el('overlay')
  overlay.style.setProperty('--map-height',view.height+'px')
  overlay.style.setProperty('--map-top',view.offsetTop+'px')
  overlay.classList.toggle('mapShort',view.height<335&&view.height<window.innerHeight-60)
}
window.visualViewport?.addEventListener('resize',sizeGallery)
window.visualViewport?.addEventListener('scroll',sizeGallery)
function openGallery(startNow,keyboard){
  startOnSelect=startNow
  mapSession++
  show('maps')
  el('heading').textContent=startNow?'Startziel wählen':labels.maps
  el('mapHint').textContent=startNow?'Stadt wählen und direkt losfahren.':'Stadt merken und zurück zum Menü.'
  sizeGallery()
  updateMapView()
  resetMaps()
  const current=choices[stage.index]
  stageList.scrollTop=current.offsetTop-(stageList.clientHeight-current.offsetHeight)/2
  if(keyboard)current.focus({preventScroll:true})
}
el('chooseMap').onclick=event=>openGallery(false,event.detail===0)
el('start').onclick=event=>openGallery(true,event.detail===0)
citySearch.oninput=filterCities
citySearch.onkeydown=event=>{
  if(event.key==='Escape'){
    event.preventDefault()
    event.stopPropagation()
    menu()
  }else if(event.key==='Enter'){
    event.preventDefault()
    event.stopPropagation()
    choices.find(b=>!b.hidden)?.click()
  }
}
el('home').onclick=()=>{
  // Retrying keeps the challenge. Returning home ends it.
  if(runGoal!==null&&runGoal===challengeTarget(location.hash)){
    history.replaceState(history.state,'',location.pathname+location.search)
  }
  menu()
}
el('confirm').onclick=()=>{
  if(screen==='end')start()
  else if(screen==='paused')resume()
  else if(screen==='error')location.reload()
  else closePanel()
}
el('dismiss').onclick=closePanel
el('overlay').onclick=event=>{
  if(event.target===el('overlay')&&['maps','quality','board','help','about','newsletter'].includes(screen))closePanel()
}

// Use the very same shield as the result screen. No textures or WebGL
// work are needed to draw the board, even with all 30 entries visible.
const shield=el('promotion').querySelector('.badge')
function badgeFor(level){
  const badge=shield.cloneNode(true)
  badge.dataset.level=level
  return badge
}

function scoreEntry(row,index){
  const item=el('scoreEntry').content.firstElementChild.cloneNode(true)
  const {name,score,ticks}=row
  // Only verified simulation time determines a grade. Never infer one
  // from points, top speed or distance on a legacy score.
  const result=Number.isSafeInteger(ticks)&&ticks>0?rankAt(ticks):null
  const place=item.querySelector('.place')
  place.textContent=String(index+1).padStart(2,'0')
  place.after(badgeFor(result?.rank.level??'unknown'))
  item.querySelector('.driver').textContent=name
  if(publishedName&&name.toLowerCase()===publishedName.toLowerCase())item.classList.add('own-score')
  item.querySelector('.grade').textContent=result?.rank.title??'Frühere Fahrt'
  item.querySelector('.driving-time').textContent=result?.time??'–'
  const value=points.format(BigInt(score))
  item.querySelector('.points').textContent=value
  if(value.length>11)item.classList.add('long-score')
  return item
}

function emptyBoard(){
  const empty=el('emptyTemplate').content.firstElementChild.cloneNode(true)
  const guide=el('rankList').cloneNode(true)
  guide.removeAttribute('id')
  guide.className='grade-guide'
  empty.append(guide)
  return empty
}

let boardRequest=0
async function board(force=false){
  const requestId=++boardRequest
  show('board')
  const rows=el('rows')
  const note=el('boardNote')
  el('reload').disabled=true
  rows.setAttribute('aria-busy','true')
  note.textContent='Lade Rangliste …'
  if(!force){
    rows.replaceChildren()
    rows.scrollTop=0
    el('boardLabels').hidden=true
  }
  try{
    const list=await getBoard({force})
    if(requestId!==boardRequest)return
    const content=document.createDocumentFragment()
    if(!list.length)content.append(emptyBoard())
    else list.forEach((row,index)=>content.append(scoreEntry(row,index)))
    el('boardLabels').hidden=!list.length
    rows.replaceChildren(content)
    const own=rows.querySelector('.own-score')
    if(own&&screen==='board'&&entry.done)rows.scrollTop=own.offsetTop-rows.offsetTop-(rows.clientHeight-own.offsetHeight)/2
    note.textContent=list.length
      ? 'Pro Spitzname zählt die höchste Punktzahl.'
      : 'Für den Dienstgrad zählt die Fahrzeit ohne Pausen.'
  }catch{
    if(requestId!==boardRequest)return
    rows.replaceChildren()
    el('boardLabels').hidden=true
    note.textContent='Rangliste nicht erreichbar. Bitte versuche es später erneut.'
  }finally{
    if(requestId===boardRequest){
      rows.removeAttribute('aria-busy')
      el('reload').disabled=false
    }
  }
}
el('ranking').onclick=()=>board()
el('reload').onclick=()=>board(true)

el('voice').onclick=()=>{
  quips=!quips
  saveLocal('voice',quips?'on':'off')
  soundStatus()
  const status=el('voiceStatus')
  status.textContent=quips?(sound?'Sprüche beim Ergebnis':'Sprüche · Ton aus'):'Sprüche aus'
  status.classList.add('visible')
  clearTimeout(voiceTimer)
  voiceTimer=setTimeout(()=>status.classList.remove('visible'),1550)
}
function soundStatus(){
  voice.enable(quips&&sound)
  el('voice').setAttribute('aria-pressed',String(quips))
  el('voice').title=quips?'Sprüche beim Ergebnis ausschalten':'Sprüche beim Ergebnis einschalten'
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
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    el('fullscreen').hidden=true
  }
}

// The grade timeline is built once. While driving only the caption changes,
// at most once per second, independently of the 3D render rate.
for(const {title,seconds,level} of ranks.slice(1)){
  const item=document.createElement('li')
  const time=document.createElement('strong')
  time.textContent=rankAt(seconds*HZ).time
  const name=document.createElement('span')
  name.textContent=title
  item.append(badgeFor(level),name,time)
  el('rankList').append(item)
}
let lastSecond=-1
function updateTime(){
  const second=Math.floor(run.tick/HZ)
  if(second===lastSecond)return
  lastSecond=second
  const {time,rank}=rankAt(run.tick)
  el('driveTime').textContent=time
  el('driveTime').title=rank.title
}
function showRank(result){
  const {rank,next,remaining,progress,time}=result
  const card=el('promotion')
  card.dataset.level=rank.level
  shield.dataset.level=rank.level
  el('driveDuration').textContent=time
  el('rankName').textContent=rank.title
  el('rankIndex').textContent=rank.level+' / '+(ranks.length-1)
  el('rankProgress').style.transform='scaleX('+progress+')'
  el('rankNext').textContent=next
    ? 'Noch '+remaining+' Sek. bis '+next.title
    : 'Höchster Dienstgrad erreicht'
}

function finish(){
  show('crash')
  audio.crash()
  const record=run.score>best
  if(record){
    best=run.score
    saveLocal('best',String(best))
  }
  lastCard=scoreCard(run)
  lastCard.nickname=nickname(el('nickname').value)
  if(record||(!bestCard && best>0n && run.score===best)){
    bestCard=lastCard
    saveLocal('bestCard',JSON.stringify(bestCard))
  }
  const result=rankAt(run.tick)
  showRank(result)
  el('scoreLabel').classList.toggle('goal',runGoal!==null)
  el('scoreLabel').textContent=runGoal!==null?(challenger||'Ziel')+' · '+points.format(runGoal):record?'Neuer Rekord':'Punkte'
  el('result').textContent=points.format(run.score)
  el('result').classList.toggle('wide',run.score>=10000000n)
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
  radar.receipt(run.radar,quips)
  entry={run:pendingRun(buildReplay(seed,inputs,run))}
  keepRun(entry.run)
  setTimeout(()=>{
    show('end')
    const line=voice.finish(run,record,result.rank)
    el('driverRemark').textContent='„'+comments[line]+'“'
    el('patience').textContent=['Im Zeitplan','Ungeduldig','Genervt','Auf 180'][voice.peak]
    el('verdict').dataset.level=voice.peak
    el('verdict').hidden=!quips
    el('hearAgain').hidden=!sound
  },300)
}

// A later, lower-scoring run may be by someone else on this device.
function rememberDriver(){
  if(!lastCard||(screen!=='end'&&!(screen==='board'&&entry.run)))return
  const name=nickname(el('nickname').value)
  if(lastCard.nickname===name)return
  lastCard.nickname=name
  if(lastCard===bestCard)saveLocal('bestCard',JSON.stringify(bestCard))
}
el('nickname').onchange=rememberDriver
el('shareRun').onclick=()=>{
  rememberDriver()
  shareCard(lastCard,lastCard===bestCard)
}
el('record').onclick=()=>{
  if(!bestCard)return
  stopShowcase()
  shareCard(bestCard,true)
}
el('shareDialog').addEventListener('close',()=>{
  if(screen==='menu')queueShowcase()
})

// The same form follows the player from the board to the finish screen.
// Naming a driver before the start never submits a score.
const scoreForm=el('scoreForm')
const driver=el('nickname')
const send=el('send')
let entry={}
let publishedName='',guestName=''
function guestAlias(){
  if(!guestName){
    guestName='Gast-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase()
    saveLocal('guest',guestName)
  }
  return guestName
}
try{
  publishedName=nickname(localStorage.getItem('hpd.name'))
  guestName=localStorage.getItem('hpd.guest')||''
  if(!/^Gast-[0-9A-F]{8}$/.test(guestName))guestName=''
  driver.value=publishedName===guestName?'':publishedName
}catch{}
try{
  entry.run=pendingRun(sessionStorage.getItem('hpd.pendingRun'))
  if(entry.run)driver.value=nickname(sessionStorage.getItem('hpd.pendingName'))
}catch{}

function keepRun(run){
  try{
    sessionStorage.removeItem('hpd.pendingRun')
    sessionStorage.removeItem('hpd.pendingName')
    if(run){
      sessionStorage.setItem('hpd.pendingName',nickname(driver.value))
      sessionStorage.setItem('hpd.pendingRun',run.replay)
    }
  }catch{ /* The current page also works with private storage disabled. */ }
}

function showScoreForm(){
  const onBoard=screen==='board'
  const parent=el(onBoard?'boardEntry':'entry')
  if(scoreForm.parentElement!==parent)parent.prepend(scoreForm)
  const startFirst=onBoard&&!entry.run
  const locked=!!entry.busy||(!onBoard&&!entry.run)
  driver.disabled=send.disabled=locked
  driver.removeAttribute('aria-invalid')
  send.querySelector('span').textContent=startFirst?'Fahrt starten':entry.busy?'Prüfung …':entry.done?'Geprüft':driver.value.trim()?'Eintragen':'Als Gast'
  send.querySelector('use').setAttribute('href',startFirst?'#go':'#cup')
  el('entryScore').hidden=!(onBoard&&entry.run)
  el('entryScore').textContent=entry.run?points.format(entry.run.score)+' Pkt.':''
  el('openBoard').hidden=!entry.done
  el('sendHint').textContent=entry.message||(startFirst
    ? 'Nach der Fahrt mit diesem Namen eintragen.'
    : entry.run?'Name und Fahrwerte sind öffentlich.':'Diese Fahrt ist zu lang für die Rangliste.')
}

// On mobile the keyboard can cover the bottom half of the layout viewport.
// Keep the field and the submit button together in the visible area.
function fitDriverForm(){
  const view=window.visualViewport
  const overlay=el('overlay')
  if(!view||!['end','board'].includes(screen))return
  const focused=document.activeElement
  const editingEmail=screen==='end'&&el('subscription').contains(focused)
  const typing=(driver===focused||editingEmail||overlay.classList.contains('entering-name'))
    && view.height<innerHeight-65
  overlay.classList.toggle('entering-name',typing)
  if(typing){
    overlay.style.setProperty('--name-height',view.height+'px')
    overlay.style.setProperty('--name-top',view.offsetTop+'px')
    const panel=scoreForm.closest('.panel')
    const field=editingEmail?el('email'):driver
    const delta=field.getBoundingClientRect().top-panel.getBoundingClientRect().top
    panel.scrollTop+=delta-Math.max(0,(panel.clientHeight-field.offsetHeight-(editingEmail?90:0))/2)
  }
}
driver.addEventListener('focus',fitDriverForm)
window.visualViewport?.addEventListener('resize',fitDriverForm)
window.visualViewport?.addEventListener('scroll',fitDriverForm)

driver.oninput=()=>{
  if(entry.run){
    send.querySelector('span').textContent=driver.value.trim()?'Eintragen':'Als Gast'
    try{sessionStorage.setItem('hpd.pendingName',nickname(driver.value))}catch{}
  }
  if((entry.message||driver.hasAttribute('aria-invalid'))&&!entry.busy){
    entry.message=''
    showScoreForm()
  }
}
el('hearAgain').onclick=()=>{
  if(screen==='end' && sound && quips){
    audio.enable(true)
    voice.replay()
  }
}
el('openBoard').onclick=()=>board(true)
scoreForm.onsubmit=async event=>{
  event.preventDefault()
  if(!['end','board'].includes(screen)||send.disabled||entry.busy)return
  const name=nickname(driver.value)
  if(!name&&driver.value.trim()){
    driver.setAttribute('aria-invalid','true')
    el('sendHint').textContent='2–18 Zeichen. Erlaubt sind Buchstaben, Zahlen, Leerzeichen, Punkt, Bindestrich und Unterstrich.'
    driver.focus()
    return
  }
  driver.value=name
  if(!entry.run){
    if(screen==='board')openGallery(true,false)
    return
  }
  rememberDriver()
  // A guest alias is only generated on an explicit score submission.
  // Reuse it so repeat attempts improve one entry.
  const alias=name||guestAlias()
  const current=entry
  current.busy=true
  current.message='Fahrt wird geprüft …'
  showScoreForm()
  try{
    const result=await submitScore(alias,current.run.replay,percent=>{
      if(current===entry)el('sendHint').textContent=current.message='Fahrt wird geprüft · '+percent+' %'
    })
    if(current!==entry)return
    if(result.rank&&!result.improved){
      current.message='Für diesen Namen zählt bereits eine gleich gute oder bessere Fahrt auf Platz '+result.rank+'. Wähle bei Bedarf einen anderen Namen.'
    }else{
      keepRun(null)
      current.run=null
      current.done=true
      if(result.rank){
        publishedName=alias
        saveLocal('name',alias)
        current.message='Eingetragen! '+alias+' liegt auf Platz '+result.rank+'.'
      }else current.message='Gültige Fahrt. Für die Top 30 hat es diesmal nicht gereicht.'
    }
    if(screen==='board')board(true)
  }catch(error){
    if(current!==entry)return
    current.message=error.constructor===Error?error.message:'Keine Verbindung zur Rangliste. Bitte erneut versuchen.'
  }finally{
    current.busy=false
    if(current===entry&&['board','end'].includes(screen))showScoreForm()
  }
}

// Two independent forms. Move the same newsletter controls so the
// confirmation flow stays identical without attaching email to a replay.
let subscriptionSession=0
function prepareSubscription(inline){
  subscriptionSession++
  const area=el('subscription')
  el(inline?'entry':'newsletter').append(area)
  area.classList.remove('editing')
  el('newsForm').reset()
  el('signup').disabled=false
  el('mailHint').hidden=true
  area.querySelector('.privacy').open=false
}
function revealConsent(){
  el('subscription').classList.add('editing')
  fitDriverForm()
}
el('email').addEventListener('focus',revealConsent)
el('email').addEventListener('input',revealConsent)
el('newsForm').addEventListener('invalid',revealConsent,true)
function closePanel(){
  if(screen==='about'){
    const url=new URL(location.href)
    if(url.searchParams.get('info')==='studio'){
      url.searchParams.delete('info')
      history.replaceState(history.state,'',url)
    }
    menu()
    el('studioInfo').focus({preventScroll:true})
  }else if(screen==='paused')resume()
  else menu()
}
el('newsMenu').onclick=()=>show('newsletter')
el('newsForm').onsubmit=async event=>{
  event.preventDefault()
  const session=subscriptionSession
  const email=el('email').value.trim()
  const consent=el('optin').checked
  if(!consent||!event.target.reportValidity()||el('signup').disabled)return
  const hint=el('mailHint')
  hint.hidden=false
  hint.textContent='Anmeldung wird gespeichert …'
  el('signup').disabled=true
  try{
    const reply=await subscribe(email,consent)
    if(session!==subscriptionSession)return
    el('newsForm').reset()
    el('subscription').classList.remove('editing')
    hint.textContent=reply.deliveryEnabled
      ? 'Danke! Bei einer neuen Anmeldung erhältst du eine E-Mail. Öffne den Link und tippe innerhalb von 7 Tagen auf „Anmeldung bestätigen“.'
      : 'Danke! Deine Adresse ist für die Bestätigung vorgemerkt. Der Mailversand ist noch nicht aktiv.'
  }catch{
    if(session!==subscriptionSession)return
    hint.textContent='Anmeldung nicht möglich. Prüfe deine Adresse oder versuche es später erneut.'
    el('signup').disabled=false
  }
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
let lit=-1,previousRoute=''
function hud(){
  const target=routeAt(stage.start+run.distance)
  const key=target.city+target.km+target.road+target.country
  if(key!==previousRoute){
    el('routeNumber').textContent=target.road
    el('routeNumber').style.background=['CH','IT','SI','HR','SK'].includes(target.country)?'#086543':'#12569d'
    el('destination').textContent=target.city
    el('distance').textContent=target.km+' km'
    previousRoute=key
  }
  el('progress').style.transform='scaleX('+target.progress+')'
  radar.update(run)
  updateTime()
  el('points').textContent=points.format(run.score)
  el('combo').textContent='×'+run.combo
  el('speed').textContent=Math.round(run.speed)
  const fill=Math.round(run.speed/MAX_SPEED*58)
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
  flashButton.classList.toggle('ready',run.flashReady)
  flashButton.classList.toggle('fired',run.flash>.15)
  scorePanel.classList.toggle('long',run.score>=10000000n)
  const illuminated=run.indicator&&run.indicatorPhase<20
  indicatorInfo.classList.toggle('on',illuminated)
  indicatorInfo.classList.toggle('active',run.indicator)
  indicatorButton.classList.toggle('on',illuminated)
  if(indicatorButton.getAttribute('aria-pressed')!==String(run.indicator)){
    indicatorButton.setAttribute('aria-pressed',String(run.indicator))
  }
  const notice=el('notice')
  notice.classList.toggle('alert',run.blocked||run.slow)
  if(run.blocked)notice.textContent=run.waiting?'Spur belegt · Bremsen!':'Lichthupe + bremsen!'
  else if(run.slow)notice.textContent='Zu langsam  −600 Pkt./s'
  else if(run.slowTicks)notice.textContent='Gas geben · 180 km/h'
  else if(!run.onLeft)notice.textContent=run.flashReady?'Lichthupe frei · Punkte nur links':'Punkte nur links'
  else if(run.indicator && run.indicatorTarget!=null)notice.textContent='Blinker links · Platz machen!'
  else if(run.tick<270 && run.flashReady && document.body.classList.contains('touch'))notice.textContent='Tippen für Lichthupe'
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
    voice.update(run,mask)
    pulse=0
    remainder--
  }
  const brake=!!(held&BRAKE)
  hud()
  const climate=draw(run,brake,dt)
  if(run.crashed)return finish()
  audio.update(run,brake,!!(held&GAS),climate)
  audio.setIndicator(run.indicator&&run.indicatorPhase<20)
  pendingFrame=requestAnimationFrame(animate)
}

function prepare(){
  if(!loading)loading=createDrive(el('world'),quality,routeLoad.progress).then(render=>{
    draw=render
    draw.setQuality(quality)
    draw.setWeather(weather)
    routeLoad.progress('start')
  })
  return loading
}
async function start(){
  const origin=screen,session=mapSession
  if((origin!=='end'&&!(origin==='maps'&&startOnSelect))||el('start').disabled)return
  voice.pause()
  audio.enable(sound)
  el('start').disabled=true
  try{
    if(origin==='maps'&&!await routeLoad.wait(stage,stage.city,prepare(),choices[stage.index]))return
    if(screen!==origin||session!==mapSession)return
    seed=crypto.getRandomValues(new Uint32Array(1))[0]
    draw.setStage(stage.start)
    run=createRun(seed)
    lastSecond=-1
    const invite=readChallenge(location.hash)
    runGoal=invite?.score??null
    challenger=invite?.name||''
    el('pace').classList.toggle('goal',runGoal!==null)
    el('personalBest').textContent=runGoal!==null?'Ziel '+points.format(runGoal):best?points.format(best):'–'
    inputs=[]
    lastMask=remainder=0
    hud()
    voice.start(run)
    // The restart reuses the loaded scene. Let the next animation frame
    // render once, avoiding a second synchronous WebGL draw on a tap.
    if(origin==='maps')draw(run,false,0)
    routeLoad.close()
    if(document.hidden)show('paused')
    else resume()
  }catch(error){
    console.error(error)
    el('error').textContent=error instanceof Event||error.name==='TimeoutError'||!navigator.onLine
      ? 'Die Strecke konnte nicht geladen werden. Prüfe deine Verbindung und lade das Spiel neu.'
      : 'Die 3D-Ansicht konnte nicht starten. Prüfe, ob WebGL 2 und die Hardwarebeschleunigung im Browser verfügbar sind.'
    show('error')
  }finally{
    routeLoad.close()
    el('start').disabled=false
  }
}
el('pauseGame').onclick=pause
const keys={ArrowLeft:LEFT,KeyA:LEFT,ArrowRight:RIGHT,KeyD:RIGHT,ArrowUp:GAS,KeyW:GAS,ArrowDown:BRAKE,KeyS:BRAKE,Space:FLASH,KeyQ:BLINK}
function press(id,bit){
  if(screen!=='play')return
  if(audio.ctx && audio.ctx.state!=='running')audio.unlock()
  if(bit===FLASH)audio.click()
  if(bit===GAS||bit===BRAKE)controls.set(id,bit)
  else pulse|=bit
}
window.addEventListener('keydown',event=>{
  if(el('shareDialog').open||routeLoad.active)return
  if(event.altKey||event.metaKey||event.ctrlKey||event.target instanceof HTMLInputElement)return
  if(screen==='intro')return skip()
  if(event.code==='Escape'||event.code==='KeyP'){
    if(event.repeat)return
    if(screen==='play')pause()
    else if(screen==='paused')resume()
    else if(screen!=='crash')closePanel()
    return
  }
  if(screen==='play'&&keys[event.code]){
    event.preventDefault()
    if(!event.repeat)press(event.code,keys[event.code])
  }else if(!event.repeat&&event.target===document.body){
    if(screen==='menu'&&(event.code==='Enter'||event.code==='Space')){
      event.preventDefault()
      openGallery(true,true)
    }else if(event.code==='Enter'&&screen==='paused')resume()
    else if((event.code==='Enter'||event.code==='KeyR')&&screen==='end')start()
  }
})
window.addEventListener('keyup',event=>controls.delete(event.code))
window.addEventListener('blur',()=>{pause();voice.pause()})
window.addEventListener('resize',()=>{
  // The drawing buffer is reset on resize, even when the game clock is stopped.
  requestAnimationFrame(()=>{
    if(draw && run && ['paused','crash','end'].includes(screen))draw(run,false,0)
  })
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopShowcase();pause();voice.pause()}
  else if(screen==='menu')queueShowcase()
})
const resetTouch = attachTouch(el('world'), press, controls, () => screen === 'play')
document.addEventListener('click', event => {
  const button = event.target.closest('button:not([data-key])')
  if (button && sound) {
    audio.enable(true)
    audio.menuClick()
  }
})
window.addEventListener('pagehide', pause)
window.addEventListener('orientationchange', () => {
  resetTouch()
  controls.clear()
  pulse = 0
})
if(new URLSearchParams(location.search).get('info')==='studio')openAbout()
prepare().catch(()=>routeLoad.progress('error'))
