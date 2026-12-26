import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {announcement} from '../worker/mail.js'

const execute=promisify(execFile)
const cwd=fileURLToPath(new URL('../',import.meta.url))
const page=await readFile(new URL('./studio.html',import.meta.url))
const cli='node_modules/wrangler/bin/wrangler.js'
const token=randomUUID()
const test=process.argv.includes('--test')
async function run(args){
  const {stdout}=await execute(process.execPath,[cli,...args,'--config','wrangler.newsletter.jsonc'],{
    cwd,windowsHide:true,timeout:30000,maxBuffer:1200000
  })
  return JSON.parse(stdout)
}
async function sql(command){
  const rows=await run(['d1','execute','DB',test?'--local':'--remote','--command',command,'--json'])
  return rows[0].results
}
async function enabled(){
  if(test)return true
  const names=(await run(['secret','list','--format','json'])).map(item=>item.name)
  return names.includes('BREVO_API_KEY')||(names.includes('BREVO_SMTP_USER')&&names.includes('BREVO_SMTP_KEY'))
}
function literal(text){
  return "CAST(X'"+Buffer.from(text,'utf8').toString('hex')+"' AS TEXT)"
}
async function handle(path,data){
  if(path==='/status'){
    const [rows,active]=await Promise.all([
      run(['d1','execute','DB',test?'--local':'--remote','--command',
        'SELECT count(*) AS total,count(confirmed_at) AS active FROM subscribers; SELECT id,subject,scheduled_at,closed_at FROM campaigns ORDER BY id DESC LIMIT 10; SELECT name,email FROM sender WHERE id=1','--json']),
      enabled()
    ])
    return {...rows[0].results[0],ready:active,campaigns:rows[1].results,test,sender:rows[2].results[0]}
  }
  if(path==='/sender'){
    const name=String(data.name||'').trim(),email=String(data.email||'').trim()
    if(!name||name.length>80||/[<>\r\n]/.test(name)||email.length>254||!/^[^\s@<>(),;:"]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(email))throw Error()
    await sql('UPDATE sender SET name='+literal(name)+', email='+literal(email)+' WHERE id=1')
    return {ok:true}
  }
  if(path==='/list'){
    return {rows:await sql('SELECT email,confirmed_at FROM subscribers ORDER BY requested_at DESC LIMIT 300')}
  }
  if(path==='/cancel'&&Number.isSafeInteger(data.id)){
    await sql('UPDATE campaigns SET closed_at=unixepoch() WHERE id='+data.id+' AND closed_at IS NULL')
    return {ok:true}
  }
  const subject=String(data.subject||'').trim(),body=String(data.body||'').trim()
  if(!subject||!body||subject.length>125||body.length>6500)throw Error()
  if(path==='/preview')return {preview:announcement({subject,body},'https://example.invalid/preview').htmlContent}
  if(path==='/schedule'){
    const at=Math.floor(Number(data.time)/1000)
    if(data.approved!==true||!Number.isSafeInteger(at)||at<Date.now()/1000+60||!await enabled())throw Error()
    await sql('INSERT INTO campaigns (subject,body,scheduled_at) VALUES ('+literal(subject)+','+literal(body)+','+at+')')
    return {ok:true}
  }
  throw Error()
}
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src https://andreasboehlerstudio.github.io; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  if(req.headers.host!==server.address().address+':'+server.address().port)return res.writeHead(403).end()
  if(req.method==='GET'&&req.url==='/')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(page)
  if(req.method!=='POST'||req.headers.origin!==base||req.headers.authorization!=='Bearer '+token)return res.writeHead(403).end()
  try{
    let content=''
    req.setEncoding('utf8')
    for await(const part of req){content+=part;if(content.length>30000)throw Error()}
    const result=await handle(req.url,JSON.parse(content))
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
  }catch(error){if(test)console.warn(error.message.slice(0,600));res.writeHead(400).end()}
})
let base
server.listen(0,'127.0.0.1',()=>{
  base='http://127.0.0.1:'+server.address().port
  const url=base+'/#'+token
  console.log('Privates Newsletter-Studio. Dieses Fenster zum Beenden schliessen.\n'+url)
  if(!test&&process.platform==='win32'&&!process.argv.includes('--no-open')){
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},()=>{})
  }
})
