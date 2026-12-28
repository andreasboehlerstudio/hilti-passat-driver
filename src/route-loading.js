import './route-loading.css'

// The menu can be opened before the scenery and the vehicle are ready.
// Only cancel the player's request to start, never the shared preload.
export function routeLoader(){
  const de=document.documentElement.lang==='de'
  const labels=de ? {
    assets:'Strecke wird geladen …',scene:'Landschaft wird aufgebaut …',
    cars:'Fahrzeuge werden vorbereitet …',start:'Motor startet …',
    cancel:'Abbrechen',slow:'Das Laden dauert etwas länger.',picked:'Gewählt',wait:'Lädt …',
  } : {
    assets:'Loading route…',scene:'Building scenery…',
    cars:'Preparing vehicles…',start:'Starting engine…',
    cancel:'Cancel',slow:'Loading is taking a little longer.',picked:'Selected',wait:'Loading…',
  }
  const dialog=document.createElement('dialog')
  dialog.id='routeLoading'
  dialog.setAttribute('aria-labelledby','loadCity')
  dialog.setAttribute('aria-describedby','loadStatus')
  dialog.innerHTML=`
    <div class="loadScene">
      <img alt="" decoding="async">
      <div class="loadCaption"><span class="route"></span><strong id="loadCity"></strong></div>
    </div>
    <div class="loadLine" aria-hidden="true"></div>
    <div class="loadFooter">
      <div role="status" aria-atomic="true"><strong id="loadStatus"></strong><small hidden></small></div>
      <button type="button" id="cancelLoad"></button>
    </div>`
  document.body.append(dialog)
  const image=dialog.querySelector('img')
  const status=dialog.querySelector('#loadStatus')
  const slow=dialog.querySelector('small')
  const back=dialog.querySelector('button')
  const picker=document.getElementById('chooseMap')
  const note=picker.querySelector('strong')
  const caption=note.textContent
  let phase='assets',cancel,slowTimer,noticeTimer,timeout
  image.onerror=()=>{image.hidden=true}
  slow.textContent=labels.slow
  back.textContent=labels.cancel
  back.onclick=()=>cancel?.(false)
  dialog.oncancel=event=>{event.preventDefault();back.click()}

  function clearChoice(){
    clearTimeout(noticeTimer)
    delete picker.dataset.choice
    note.textContent=caption
  }
  function picked(){
    clearTimeout(noticeTimer)
    if(phase==='error')return clearChoice()
    picker.dataset.choice=phase==='start'?'ready':'waiting'
    note.textContent=phase==='start'?'✓ '+labels.picked:labels.wait
    if(phase==='start')noticeTimer=setTimeout(clearChoice,3000)
  }
  function progress(next){
    phase=next
    if(dialog.open)status.textContent=labels[next]
    if(picker.dataset.choice&&(next==='start'||next==='error'))picked()
  }
  function close(){
    clearTimeout(slowTimer)
    clearTimeout(timeout)
    cancel=null
    if(dialog.open)dialog.close()
  }
  async function wait(stage,city,loading,card){
    clearChoice()
    dialog.querySelector('.route').textContent=stage.road
    dialog.querySelector('#loadCity').textContent=city
    status.textContent=labels[phase]
    image.hidden=false
    // Reuse the selected card at full size, without downloading a second
    // route image. Direct starts have no gallery thumbnail yet.
    const preview=card.querySelector('img')
    image.src=preview.getAttribute('src')||'./cities/'+String(stage.index+1).padStart(2,'0')+'.webp'
    slow.hidden=true
    slowTimer=setTimeout(()=>{slow.hidden=false},8000)
    const stopped=new Promise((resolve,reject)=>{
      cancel=resolve
      timeout=setTimeout(()=>reject(new DOMException('Route load timed out','TimeoutError')),45000)
    })
    // Drop keyboard focus before opening so closing the dialog cannot bring
    // the phone keyboard back over a running game.
    document.activeElement?.blur()
    dialog.showModal()
    if(!await Promise.race([loading.then(()=>true),stopped]))return false
    clearTimeout(timeout)
    // A cached scene can still compile shaders for hundreds of milliseconds
    // on its first draw. Let the browser paint the dialog before that work.
    const painted=new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))
    return Promise.race([painted,stopped])
  }
  return {progress,picked,close,wait,get active(){return dialog.open}}
}
