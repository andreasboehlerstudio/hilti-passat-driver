import { encode } from 'uqr'
import { rankAt, ranks } from './ranks.js'

// Use the same nickname rules as the leaderboard. Only an explicitly
// selected display name can accompany the run. Never share contact data.
export function nickname(value){
  if(typeof value!=='string')return ''
  const name=value.normalize('NFC').trim()
  return /^[\p{L}0-9._ -]{2,18}$/u.test(name)?name:''
}

export function scoreCard(run){
  return {
    score:String(run.score), tick:run.tick, speed:Math.round(run.bestSpeed),
    passed:run.overtakeCount
  }
}

export function savedCard(json,best){
  try{
    const card=JSON.parse(json)
    if(best>0n && card?.score===String(best) && card.tick>0 &&
      [card.tick,card.speed,card.passed].every(n=>Number.isSafeInteger(n)&&n>=0))return card
  }catch{ /* Older installations only stored the points. */ }
}

const el=id=>document.getElementById(id)
const red='#e50625'
const numbers=new Intl.NumberFormat('de-DE')
const display='italic 900 60px "Barlow Condensed"'
const label='700 36px Barlow'

// The recipient's own name and record are independent of this invitation.
export function challengeURL(score,value){
  const name=nickname(value)
  return 'https://andreasboehlerstudio.github.io/hilti-passat-driver/#ziel='+score+
    (name?'&name='+encodeURIComponent(name):'')
}

export function readChallenge(hash){
  const match=/^#ziel=(0|[1-9][0-9]{0,29})(?:&name=([^&]{1,216}))?$/.exec(hash)
  if(!match)return null
  let name=''
  if(match[2]){
    try{name=nickname(decodeURIComponent(match[2]))}catch{return null}
    if(!name)return null
  }
  return {score:BigInt(match[1]),name}
}

export function challengeTarget(hash){
  return readChallenge(hash)?.score??null
}

export function sharePayload(file,score,accepts,value){
  const files=[file]
  const name=nickname(value)
  const url=challengeURL(score,name)
  const text=(name?name+' fordert dich heraus! ':'')+'Schaffst du mehr als '+
    numbers.format(BigInt(score))+(String(score)==='1'?' Punkt':' Punkte')+' in HILTI Passat Driver?'
  // Some share sheets allow attachments with text but no separate URL.
  for(const payload of [{files,text,url},{files,text:text+'\n'+url},{files}]){
    try{if(accepts(payload))return payload}catch{ /* Try the simpler payload. */ }
  }
  return null
}

// Draw the same paths and medal colours as the result screen. The source can
// be hidden or showing a different drive when opened from the main menu.
function paintBadge(ctx,level,x,y,width){
  const badge=el('promotion').querySelector('.badge').cloneNode(true)
  badge.dataset.level=level
  badge.style.cssText='position:fixed;visibility:hidden;pointer-events:none'
  el('shareDialog').append(badge)
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(width/52,width/52)
  try{
    for(const node of badge.querySelectorAll('path')){
      const style=getComputedStyle(node)
      if(style.display==='none')continue
      const path=new Path2D(node.getAttribute('d'))
      ctx.globalAlpha=Number(style.opacity)
      if(style.fill!=='none'){
        ctx.fillStyle=style.fill
        ctx.fill(path)
      }
      if(style.stroke!=='none'){
        ctx.lineWidth=parseFloat(style.strokeWidth)
        ctx.strokeStyle=style.stroke
        ctx.stroke(path)
      }
    }
    return getComputedStyle(badge).color
  }finally{
    ctx.restore()
    badge.remove()
  }
}

async function picture(src){
  const image=new Image()
  image.src=src
  try{await image.decode();return image}catch{return null}
}

function drawCard(ctx,photo,logo,card,record,story){
  const {rank,time}=rankAt(card.tick)
  const {width:w,height:h}=ctx.canvas
  const top=story?246:72
  const lower=story?1220:922
  const fade=(a,b,c1,c2)=>{
    const gradient=ctx.createLinearGradient(0,a,0,b)
    gradient.addColorStop(0,c1)
    gradient.addColorStop(1,c2)
    ctx.fillStyle=gradient
    ctx.fillRect(0,a,w,b-a)
  }
  const text=(value,x,y,size,limit,font=display,color='#fff')=>{
    ctx.font=font.replace(/\d+px/,size+'px')
    const length=ctx.measureText(value).width
    if(length>limit)ctx.font=font.replace(/\d+px/,Math.floor(size*limit/length)+'px')
    ctx.fillStyle=color
    ctx.fillText(value,x,y)
    return ctx.measureText(value).width
  }
  const slash=(x,y,width,height,color)=>{
    ctx.save()
    ctx.translate(x,y)
    ctx.transform(1,0,-.2,1,0,0)
    ctx.fillStyle=color
    ctx.fillRect(0,0,width,height)
    ctx.restore()
  }

  // Keep the car, sunlight and score in frame in both crops. Leave the top
  // and bottom of the story clear for the receiving app's overlays.
  fade(0,h,'#25272c','#080a11')
  if(photo)ctx.drawImage(photo,0,story?-185:-450,w,w*photo.naturalHeight/photo.naturalWidth)
  fade(0,story?702:434,'#070911bf','#06081100')
  fade(lower-135,lower+165,'#05070a00','#08090def')
  fade(lower+165,h,'#08090def','#08090d80')

  if(logo)ctx.drawImage(logo,76,top,205,48)
  else{
    ctx.fillStyle=red
    ctx.fillRect(76,top,205,48)
    text('HILTI',110,top+41,49,150,label)
  }
  const title=text('PASSAT DRIVER',297,top+48,68,470)
  for(let i=0;i<3;i++)slash(324+title+i*21,top,13,48,[red,'#e5062599','#e5062555'][i])

  const base=story?658:407
  if(card.nickname){
    const tag=record?'HIGHSCORE':'PUNKTE'
    const tagWidth=record?215:158
    ctx.font=label.replace('36px','47px')
    const nameWidth=Math.min(900-tagWidth,Math.ceil(ctx.measureText(card.nickname).width)+54)
    slash(84+tagWidth,base-242,nameWidth,66,'#101117ec')
    slash(84,base-242,tagWidth,66,red)
    text(tag,99,base-195,43,tagWidth-40)
    text(card.nickname,106+tagWidth,base-194,47,nameWidth-54,label)
  }else{
    const tag=record?'MEIN HIGHSCORE':'MEINE PUNKTE'
    slash(84,base-232,record?280:245,56,red)
    text(tag,98,base-190,40,record?299:254,display)
  }
  ctx.shadowColor='#03040c96'
  ctx.shadowBlur=22
  ctx.shadowOffsetY=6
  text(numbers.format(BigInt(card.score)),64,base,220,933)
  ctx.shadowColor='transparent'
  ctx.shadowBlur=ctx.shadowOffsetY=0

  const medal=paintBadge(ctx,rank.level,76,lower+13,115)
  text('HILTI-DIENSTGRAD   '+rank.level+' / '+(ranks.length-1),218,lower+48,29,475,label,medal)
  const name=rank.title.toUpperCase()
  if(name.length>23&&name.includes(' ')){
    const split=name.indexOf(' ')
    text(name.slice(0,split),215,lower+102,60,475)
    text(name.slice(split+1),215,lower+154,60,475)
  }else text(name,215,lower+127,82,475)
  const line=lower+(story?211:195)
  ctx.fillStyle='#ffffff4d'
  ctx.fillRect(78,line,611,2)
  ctx.fillStyle=red
  ctx.fillRect(78,line,90,5)
  const stats=[
    ['FAHRZEIT',time,78,162],
    ['SPITZE',String(card.speed),288,117,'km/h'],
    ['ÜBERHOLT',numbers.format(card.passed),529,161],
  ]
  for(const [name,value,x,limit,unit] of stats){
    text(name,x,line+57,29,limit,label,'#cdced4')
    const length=text(value,x-3,line+135,75,limit)
    if(unit)text(unit,x+length+6,line+135,39,77)
  }
  for(const x of [251,491])slash(x+10,line+37,3,95,'#ffffff3d')

  // An opaque four-module quiet zone and integer pixels keep the code
  // readable even if a messenger rescales the full image.
  const qr=encode(challengeURL(card.score,card.nickname),{ecc:'M',border:4})
  const scale=Math.floor(270/qr.size)
  const size=scale*qr.size
  const x=732+Math.floor((270-size)/2)
  const y=lower+Math.floor((270-size)/2)+(story?10:0)
  ctx.fillStyle='#fff'
  ctx.fillRect(x,y,size,size)
  ctx.fillStyle='#000'
  for(let row=0;row<qr.size;row++){
    for(let col=0;col<qr.size;col++){
      if(qr.data[row][col])ctx.fillRect(x+col*scale,y+row*scale,scale,scale)
    }
  }
  const caption=lower+(story?302:290)
  slash(738,caption,264,51,red)
  ctx.textAlign='center'
  text('KNACK DEN SCORE!',865,caption+38,38,235)
}

async function render(card,record,story){
  const [photo,logo]=await Promise.all([
    picture('./portrait.webp'),picture(document.querySelector('h1 img').src),
    document.fonts.load(display).catch(()=>{}),document.fonts.load(label).catch(()=>{})
  ])
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=story?1920:1350
  try{
    drawCard(canvas.getContext('2d',{alpha:false}),photo,logo,card,record,story)
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!png)throw Error('PNG')
    return png
  }finally{
    canvas.width=canvas.height=0
  }
}

function createDialog(){
  const dialog=el('shareDialog')
  const preview=el('shareImage')
  const hint=el('shareHint')
  const progress=el('shareProgress')
  const send=el('shareFile')
  const save=el('saveFile')
  const storyButton=el('formatStory')
  const postButton=el('formatPost')
  const copy=el('copyChallenge')
  const link=el('challengeLink')
  const include=el('includeName')
  const alias=el('shareName')
  let card,record,payload,url,version=0,editTimer,noticeTimer

  // On-screen keyboards shrink the visual viewport, especially in landscape.
  function fitKeyboard(){
    const view=window.visualViewport
    if(!view||!dialog.open)return
    const keyboard=view.height<innerHeight-65
    dialog.classList.toggle('editing',keyboard)
    dialog.classList.toggle('compactEdit',keyboard&&view.height<340)
    if(keyboard){
      dialog.style.setProperty('--visible-top',view.offsetTop+'px')
      dialog.style.setProperty('--visible-height',view.height+'px')
    }
  }
  window.visualViewport?.addEventListener('resize',fitKeyboard)
  window.visualViewport?.addEventListener('scroll',fitKeyboard)

  function release(){
    clearTimeout(editTimer)
    clearTimeout(noticeTimer)
    version++
    send.hidden=save.hidden=preview.hidden=true
    preview.removeAttribute('src')
    save.removeAttribute('href')
    if(url)URL.revokeObjectURL(url)
    url=payload=null
  }

  async function prepare(story){
    release()
    const token=version
    const name=include.checked?nickname(alias.value):''
    const imageCard={...card,nickname:name}
    const {rank,time}=rankAt(card.tick)
    link.value=challengeURL(card.score,name)
    preview.alt='HILTI Passat Driver · '+(name?name+' · ':'')+numbers.format(BigInt(card.score))+
      ' Punkte · '+rank.title+' · Fahrzeit '+time+' · QR-Code zum Spiel'
    copy.disabled=false
    include.disabled=!nickname(alias.value)
    storyButton.disabled=postButton.disabled=true
    storyButton.setAttribute('aria-pressed',story)
    postButton.setAttribute('aria-pressed',!story)
    progress.hidden=false
    progress.textContent='Bild wird erstellt …'
    link.hidden=true
    hint.hidden=false
    hint.textContent=alias.value.trim()&&!nickname(alias.value)?'Ungültiger Spitzname. Bild und Link bleiben anonym.':''
    try{
      const png=await render(imageCard,record,story)
      if(token!==version||!dialog.open)return
      const filename='hilti-passat-'+card.score+'-'+(story?'story':'beitrag')+'.png'
      url=URL.createObjectURL(png)
      preview.src=url
      await preview.decode()
      if(token!==version||!dialog.open)return
      progress.hidden=true
      save.href=url
      save.download=filename
      preview.hidden=save.hidden=false
      // Build the payload before the tap to preserve transient user activation.
      if(navigator.share&&navigator.canShare&&typeof File!=='undefined'){
        const file=new File([png],filename,{type:'image/png'})
        payload=sharePayload(file,card.score,data=>navigator.canShare(data),imageCard.nickname)
      }
      send.hidden=!payload
      send.disabled=false
    }catch{
      if(token!==version||!dialog.open)return
      progress.textContent='Bild konnte nicht erstellt werden.'
      hint.textContent='Tippe erneut auf ein Format.'
    }finally{
      if(token===version)storyButton.disabled=postButton.disabled=false
    }
  }

  const refresh=()=>prepare(storyButton.getAttribute('aria-pressed')==='true')
  include.onchange=refresh
  alias.oninput=()=>{
    // Don't encode full-size PNGs for every keypress. Invalidate the
    // previous file and URL immediately so an old name cannot be sent.
    release()
    include.checked=!!nickname(alias.value)
    include.disabled=!include.checked
    copy.disabled=true
    link.hidden=true
    link.value=''
    hint.textContent=''
    progress.textContent='Vorschau wird aktualisiert …'
    progress.hidden=false
    editTimer=setTimeout(refresh,360)
  }
  alias.onkeydown=event=>{
    if(event.key==='Enter'){
      event.preventDefault()
      alias.blur()
      refresh()
    }
  }
  copy.onclick=async()=>{
    const token=version
    try{
      await navigator.clipboard.writeText(link.value)
      if(token!==version)return
      hint.hidden=false
      link.hidden=true
      hint.textContent='Spiellink kopiert!'
      clearTimeout(noticeTimer)
      noticeTimer=setTimeout(()=>{hint.textContent=''},1800)
    }catch{
      if(token!==version)return
      hint.hidden=true
      link.hidden=false
      link.focus()
      link.select()
      link.setSelectionRange(0,link.value.length)
    }
  }
  link.onblur=()=>{link.hidden=true}
  send.onclick=async()=>{
    if(!payload||send.disabled)return
    const token=version
    send.disabled=true
    try{await navigator.share(payload)}
    catch(error){
      if(token!==version||error?.name==='AbortError')return
      link.hidden=true
      hint.hidden=false
      if(payload.text){
        // A fresh user tap is required for a second share attempt.
        payload={files:payload.files}
        hint.textContent='Erneut tippen für Bild ohne Text.'
      }else hint.textContent='Bitte Bild speichern und Link kopieren.'
    }finally{
      if(token===version)send.disabled=false
    }
  }
  storyButton.onclick=()=>prepare(true)
  postButton.onclick=()=>prepare(false)
  el('closeShare').onclick=()=>dialog.close()
  dialog.addEventListener('close',()=>{if(!dialog.open)release()})
  return (data,highscore)=>{
    card=data
    alias.value=nickname(data.nickname)
    include.checked=!!alias.value
    record=highscore
    el('shareTitle').textContent=record?'Highscore teilen':'Fahrt teilen'
    dialog.showModal()
    fitKeyboard()
    prepare(true)
  }
}

let open
export function shareCard(card,record){
  open??=createDialog()
  open(card,record)
}
