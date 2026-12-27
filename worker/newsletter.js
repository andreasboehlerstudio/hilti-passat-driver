import {confirmation,welcome,announcement} from './mail.js'

const origin='https://andreasboehlerstudio.github.io'
const service='https://hpd-newsletter.wardrobedraft-service.workers.dev'
const support='support@andreasboehler.com'
const title='Andreas Boehler Studio'
const game=origin+'/hilti-passat-driver/'
const transactional='https://api.brevo.com/v3/smtp/email'
const enabled=env=>Boolean((env.BREVO_SMTP_USER&&env.BREVO_SMTP_KEY)||env.BREVO_API_KEY)
const noStore={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}

function actionPage(action,message) {
  const confirm=action==='confirm'
  const text=confirm?'Anmeldung bestätigen':'Vom Newsletter abmelden'
  const label=confirm?'Newsletter · Schritt 2 von 2':'Newsletter · Abmeldung'
  const prompt=confirm
    ? 'Bestätige jetzt, dass du den Newsletter zu HILTI Passat Driver vom Andreas Boehler Studio erhalten möchtest. Danach schicken wir dir deine Willkommensmail.'
    : 'Möchtest du wirklich keine weiteren Spielneuigkeiten erhalten?'
  // Mail previews cannot consent. Only a deliberate POST submits the token.
  // The fragment never goes into server URLs, third-party assets or link previews.
  const form=`
    <div id="missing" role="status">
      <p>Der persönliche Teil deines Links fehlt oder ist unvollständig.</p>
      <p>Öffne den Link direkt aus deiner E-Mail erneut in einem Browser. Wenn das nicht hilft, kopiere den vollständigen Link einschließlich der Zeichen nach dem # in die Adresszeile.</p>
      <noscript>Aktiviere dafür bitte JavaScript.</noscript>
    </div>
    <form hidden action="/${action}" method="post">
      <p>${prompt}</p>
      <input type="hidden" name="token">
      <button type="submit" disabled>${text}</button>
      ${confirm?'<small>Du kannst dich jederzeit wieder abmelden.</small>':''}
    </form>
    <script>
      const form=document.querySelector('form')
      const token=location.hash.slice(1)
      if(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token)){
        form.elements.token.value=token.toLowerCase()
        form.querySelector('button').disabled=false
        form.hidden=false
        document.getElementById('missing').hidden=true
      }
      if(location.hash)history.replaceState(null,'',location.pathname)
    </script>`
  return new Response(`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Newsletter · HILTI Passat Driver</title>
  <style>
    *{box-sizing:border-box}body{display:grid;min-height:100vh;min-height:100dvh;place-items:center;margin:0;padding:16px;background:#101114;color:white;font:16px/1.5 system-ui,sans-serif}
    main{width:min(100%,480px);background:#1e2025;overflow:hidden;border-radius:10px}
    img{display:block;width:100%;height:auto;border-bottom:4px solid #d2051e}
    section{padding:clamp(18px,5vw,32px)}
    h1{margin:0 0 16px;font:bold italic clamp(23px,6vw,32px)/1.1 Arial,sans-serif}
    form{margin:0}button{width:100%;background:#d2051e;color:white;border:0;border-radius:5px;padding:15px 6px;font:inherit;font-weight:bold;cursor:pointer}
    button:focus-visible,a:focus-visible{outline:3px solid white;outline-offset:3px}
    small{display:block;margin:10px 0 0;color:#dfe0e5;text-align:center}
    a{color:#e1e3e7;display:inline-block;padding:10px 0;margin-top:12px;font-size:14px}
    p{margin:0 0 20px;color:#eaebef}
  </style></head>
  <body><main><img src="${game}newsletter-passat.jpg" width="600" height="244" alt="HILTI Passat Driver">
    <section>
      <h1>${message?'Newsletter':label}</h1>
      ${message?'<p role="status">'+message+'</p>':form}
      <a href="${game}">Zurück zum Spiel</a>
    </section>
  </main></body></html>`,{
    headers:{...noStore,'Content-Type':'text/html;charset=UTF-8','Content-Security-Policy':"default-src 'none'; img-src https://andreasboehlerstudio.github.io; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}
  })
}

async function limitedText(request){
  if(!request.body)return ''
  let text='',size=0
  const decoder=new TextDecoder()
  for await(const part of request.body){
    size+=part.byteLength
    if(size>1024)return ''
    text+=decoder.decode(part,{stream:true})
  }
  return text+decoder.decode()
}

async function handle(request,env){
  const url=new URL(request.url)
  const action=url.pathname.slice(1)
  if(action==='confirm'||action==='unsubscribe'){
    if(request.method==='GET')return actionPage(action)
    if(request.method!=='POST')return new Response(null,{status:405})
    const token=new URLSearchParams(await limitedText(request)).get('token')
    if(!/^[a-f0-9-]{36}$/.test(token))return actionPage(action,'Dieser Link ist ungültig.')
    if(action==='unsubscribe'){
      await env.DB.prepare('DELETE FROM subscribers WHERE token=?').bind(token).run()
      return actionPage(action,'Du bist abgemeldet. Du bekommst keine weiteren Spielneuigkeiten.')
    }
    const result=await env.DB.prepare(`UPDATE subscribers SET confirmed_at=unixepoch(),retry_at=0
      WHERE token=? AND confirmed_at IS NULL AND sent_at > unixepoch()-604800`).bind(token).run()
    return actionPage(action,result.meta.changes?'Danke, deine Anmeldung ist bestätigt. Deine Willkommensmail folgt automatisch in wenigen Minuten.':'Der Link wurde bereits verwendet oder ist abgelaufen.')
  }
  if(action!=='subscribe')return new Response(null,{status:404})
  const site=request.headers.get('Origin')
  const local=['localhost','127.0.0.1'].includes(url.hostname)
  if(site!==origin&&!(local&&['http://127.0.0.1:5187','http://localhost:5187'].includes(site)))return new Response(null,{status:403})
  const headers={...noStore,'Access-Control-Allow-Origin':site,'Access-Control-Allow-Headers':'Content-Type',
    'Access-Control-Allow-Methods':'POST, OPTIONS',Vary:'Origin'}
  const reply=(data,status=200)=>Response.json(data,{headers,status})
  if(request.method==='OPTIONS')return new Response(null,{headers,status:204})
  if(request.method!=='POST')return reply({},405)
  if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({},415)
  if(env.LIMITER){
    const limit=await env.LIMITER.limit({key:request.headers.get('CF-Connecting-IP')||'local'})
    if(!limit.success)return reply({error:'Bitte warte einen Moment.'},429)
  }
  let body
  try{body=JSON.parse(await limitedText(request))}catch{return reply({},400)}
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():''
  if(body?.consent!==true||email.length>254||!/^[^\s@<>(),;:"]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email)){
    return reply({error:'Bitte prüfe deine E-Mail-Adresse und die Einwilligung.'},400)
  }
  try{
    await env.DB.prepare(`INSERT INTO subscribers(email,token) VALUES (?,?)
      ON CONFLICT(email) DO UPDATE SET token=excluded.token, requested_at=unixepoch(), sent_at=NULL, retry_at=0
      WHERE confirmed_at IS NULL AND sent_at<=unixepoch()-604800`).bind(email,crypto.randomUUID()).run()
    // Existing and new addresses always get the same response.
    return reply({accepted:true,deliveryEnabled:enabled(env)})
  }catch{return reply({error:'Die Anmeldung ist gerade nicht erreichbar.'},503)}
}

// Leave a buffer below the daily Free limit. Attempts also consume a slot.
export async function sendBySmtp(env,email,content,transport){
  const {WorkerMailer,LogLevel}=transport||await import('@workermailer/smtp')
  await WorkerMailer.send({
    host:'smtp-relay.brevo.com',port:465,secure:true,startTls:false,
    credentials:{username:env.BREVO_SMTP_USER,password:env.BREVO_SMTP_KEY},
    authType:'login',logLevel:LogLevel.NONE,socketTimeoutMs:12000,responseTimeoutMs:10000
  },{
    from:env.sender,reply:support,to:email,
    subject:content.subject,html:content.htmlContent,text:content.textContent
  })
}

async function send(env,email,content){
  const slot=await env.DB.prepare(`INSERT INTO quota(day,used) VALUES (date('now'),1)
    ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<270`).run()
  if(!slot.meta.changes)return false
  if(env.BREVO_SMTP_USER&&env.BREVO_SMTP_KEY){
    try{
      await sendBySmtp(env,email,content)
      return true
    }catch(error){
      console.error(JSON.stringify({operation:'smtp',code:error.code||'delivery-failed'}))
      return false
    }
  }
  const response=await fetch(transactional,{
    method:'POST',headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({sender:env.sender,replyTo:{email:support},to:[{email}],...content}),
    signal:AbortSignal.timeout(10000)
  })
  if(!response.ok)console.error(JSON.stringify({operation:'delivery',status:response.status}))
  return response.ok
}

async function onboarding(env){
  const db=env.DB
  const next=await db.prepare(`SELECT * FROM subscribers WHERE retry_at<=unixepoch()
    AND (sent_at IS NULL OR (confirmed_at IS NOT NULL AND (welcomed_at IS NULL OR notified_at IS NULL)))
    ORDER BY confirmed_at IS NULL,requested_at LIMIT 1`).first()
  if(!next)return null
  const {email,token}=next
  const lock=await db.prepare(`UPDATE subscribers SET retry_at=unixepoch()+1800
    WHERE token=? AND retry_at<=unixepoch() AND sent_at IS ? AND welcomed_at IS ? AND notified_at IS ?`)
    .bind(token,next.sent_at,next.welcomed_at,next.notified_at).run()
  if(!lock.meta.changes)return false
  let recipient=email,content,column
  if(!next.sent_at){
    column='sent_at'
    content=confirmation(service+'/confirm#'+token)
  }else if(!next.welcomed_at){
    column='welcomed_at'
    content=welcome(service+'/unsubscribe#'+token)
  }else{
    column='notified_at'
    recipient=support
    content={subject:'Bestätigte Anmeldung für HILTI Passat Driver',textContent:'Neue bestätigte Newsletter-Adresse für HILTI Passat Driver: '+email}
  }
  if(!await send(env,recipient,content))return false
  await db.prepare('UPDATE subscribers SET '+column+'=unixepoch(),retry_at=0 WHERE token=?').bind(token).run()
  return true
}

async function deliverCampaign(env){
  const db=env.DB
  const issue=await db.prepare(`SELECT * FROM campaigns WHERE scheduled_at<=unixepoch()
    AND approved_at<=unixepoch() AND closed_at IS NULL ORDER BY scheduled_at,id LIMIT 1`).first()
  if(!issue)return false
  const next=await db.prepare(`SELECT s.email, s.token FROM subscribers s LEFT JOIN deliveries d ON s.email=d.email AND d.campaign_id=?
    WHERE s.confirmed_at<=? AND s.welcomed_at IS NOT NULL AND d.sent_at IS NULL AND COALESCE(d.retry_at,0)<=unixepoch()
    LIMIT 1`).bind(issue.id,issue.scheduled_at).first()
  if(!next){
    await db.prepare(`UPDATE campaigns SET closed_at=unixepoch() WHERE id=?
      AND NOT EXISTS (SELECT 1 FROM deliveries WHERE campaign_id=? AND sent_at IS NULL)`).bind(issue.id,issue.id).run()
    return false
  }
  const lock=await db.prepare(`INSERT INTO deliveries(campaign_id,email,retry_at) VALUES (?,?,unixepoch()+1800)
    ON CONFLICT(campaign_id,email) DO UPDATE SET retry_at=unixepoch()+1800 WHERE sent_at IS NULL AND retry_at<=unixepoch()`).bind(issue.id,next.email).run()
  if(!lock.meta.changes)return false
  if(!await send(env,next.email,announcement(issue,service+'/unsubscribe#'+next.token)))return false
  await db.prepare('UPDATE deliveries SET sent_at=unixepoch() WHERE email=? AND campaign_id=?').bind(next.email,issue.id).run()
  return true
}

async function scheduled(controller,env){
  const db=env.DB
  await db.prepare(`DELETE FROM subscribers WHERE confirmed_at IS NULL AND
    ((sent_at IS NULL AND requested_at<unixepoch()-2592000) OR sent_at<=unixepoch()-604800)`).run()
  if(!enabled(env))return
  const quota=await db.prepare("SELECT used FROM quota WHERE day=date('now')").first()
  if(quota?.used>=270)return
  const sender=await db.prepare("SELECT name,email FROM sender WHERE id=1").first()
  const delivery={DB:db,BREVO_API_KEY:env.BREVO_API_KEY,
    BREVO_SMTP_USER:env.BREVO_SMTP_USER,BREVO_SMTP_KEY:env.BREVO_SMTP_KEY,sender:sender||{name:title,email:support}}
  for(let i=0;i<5;i++){
    const onboard=await onboarding(delivery)
    if(onboard===false)break
    if(onboard===null&&!await deliverCampaign(delivery))break
  }
}

export default {fetch:handle,scheduled}
