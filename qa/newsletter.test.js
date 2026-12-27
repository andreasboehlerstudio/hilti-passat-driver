import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import worker,{sendBySmtp} from '../worker/newsletter.js'

const origin = 'https://andreasboehlerstudio.github.io'
const base = 'https://hpd-newsletter.wardrobedraft-service.workers.dev'
const reader = 'fahrer@example.test'
const pending = 'anwaerter@example.test'

function database(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(readFileSync(new URL('../worker/newsletter.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql)
      let params = []
      return {
        bind(...args) {
          params = args
          return this
        },
        first(column) {
          const row = stmt.get(...params)
          return (column ? row?.[column] : row) ?? null
        },
        all: () => ({ results: stmt.all(...params) }),
        run: () => ({ meta: stmt.run(...params) }),
        execute() { return /^(SELECT|WITH)\b|\bRETURNING\b/i.test(sql.trim()) ? this.all() : this.run() },
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const results = statements.map(stmt => stmt.execute())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { db, DB }
}

function fixture(t) {
  const { db, DB } = database(t)
  const env = { DB, BREVO_API_KEY: 'test-key' }
  const sent = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new Request(input, options)
    assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email')
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.get('api-key'), env.BREVO_API_KEY)
    sent.push(await request.json())
    return Response.json({ messageId: 'test-' + sent.length }, { status: 201 })
  })
  const jobs = []
  const ctx = { waitUntil: promise => jobs.push(promise) }
  async function flush() {
    while (jobs.length) await Promise.all(jobs.splice(0))
  }
  async function request(path, options = {}) {
    const response = await worker.fetch(new Request(base + path, options), env, ctx)
    await flush()
    return response
  }
  async function tick() {
    await worker.scheduled({}, env, ctx)
    await flush()
  }
  const subscribe = (email, consent = true, site = origin) => request('/subscribe', {
    method: 'POST',
    headers: { origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, consent }),
  })
  const act = (path, token) => request(path, {
    method: 'POST', headers: { origin: base }, body: new URLSearchParams({ token }),
  })
  const subscriber = email => db.prepare('SELECT * FROM subscribers WHERE email = ?').get(email)
  const inbox = email => sent.filter(mail => mail.to.some(to => to.email === email))
  return { db, env, sent, inbox, request, subscribe, act, subscriber, tick }
}

function actionToken(message, path) {
  const match = message.textContent.split('\n').find(line => line.startsWith(base + path + '#'))
  assert.ok(match, 'Missing ' + path + ' link')
  const token = new URL(match).hash.slice(1)
  assert.ok(token)
  assert.ok(message.htmlContent.includes(token))
  return token
}

test('invalid consent, malformed addresses and foreign origins do not subscribe anyone', async t => {
  const { db, sent, subscribe, tick } = fixture(t)
  for (const bad of [false, 'true', 1, null]) assert.ok(!(await subscribe(reader, bad)).ok)
  assert.ok(!(await subscribe('invalid')).ok)
  assert.ok(!(await subscribe(reader, true, 'https://other.example.test')).ok)
  await tick()
  assert.equal(db.prepare('SELECT count(*) AS n FROM subscribers').get().n, 0)
  assert.equal(sent.length, 0)
})

test('there is no public subscriber list or signup status disclosure', async t => {
  const { subscribe, request, subscriber } = fixture(t)
  const first = await subscribe(reader)
  assert.equal(first.headers.get('access-control-allow-origin'), origin)
  const duplicate = await subscribe(reader.toUpperCase())
  assert.equal(first.status, duplicate.status)
  assert.deepEqual(await first.json(), await duplicate.json())
  for (const path of ['/', '/subscribers', '/subscribe', '/admin/subscribers', '/campaigns']) {
    const response = await request(path, { headers: { origin } })
    assert.ok([404, 405].includes(response.status))
    const body = await response.text()
    assert.ok(!body.includes(reader))
    assert.ok(!body.includes(subscriber(reader).token))
  }
})

test('confirmation explains the web step in both versions and works without images', async t => {
  const { subscribe, inbox, tick, request, subscriber } = fixture(t)
  await subscribe(reader)
  await tick()
  const mail = inbox(reader)[0]
  const token = actionToken(mail, '/confirm')
  assert.match(mail.subject, /bestätige deine Anmeldung/)
  for (const body of [mail.htmlContent, mail.textContent]) {
    assert.ok(body.includes('HILTI Passat Driver'))
    assert.ok(body.includes('Zur Bestätigung'))
    assert.ok(body.includes('Anmeldung bestätigen'))
    assert.ok(body.includes('7 Tage'))
    assert.ok(body.includes('Aus der Entwicklung'))
  }
  assert.ok(mail.htmlContent.includes('href="' + base + '/confirm#' + token + '"'))
  assert.ok(mail.htmlContent.indexOf('Zur Bestätigung') < mail.htmlContent.indexOf('Aus der Entwicklung'))
  assert.doesNotMatch(mail.htmlContent, /<script|<form/i)
  for (const [, src] of mail.htmlContent.matchAll(/<img[^>]*src="([^"]+)"/gi)) {
    assert.equal(new URL(src).origin, origin)
    assert.ok(!src.includes(token))
  }
  const response = await request('/confirm')
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  const page = await response.text()
  assert.match(page, /Schritt 2 von 2/)
  assert.match(page, /persönliche Teil deines Links fehlt/)
  assert.ok(page.includes('method="post"'))
  assert.equal(subscriber(reader).confirmed_at, null)
  await tick()
  assert.equal(inbox(reader).length, 1)
})

test('confirmation is explicit and repeat submissions never cause a second welcome', async t => {
  const { subscribe, request, inbox, act, subscriber, tick } = fixture(t)
  assert.ok((await subscribe(reader)).ok)
  await tick()
  assert.equal(inbox(reader).length, 1)
  const token = actionToken(inbox(reader)[0], '/confirm')
  await request('/confirm?token=' + token)
  assert.equal(subscriber(reader).confirmed_at, null)
  await Promise.all([act('/confirm', token), act('/confirm', token)])
  await Promise.all([tick(), tick()])
  await act('/confirm', token)
  await subscribe(reader.toUpperCase())
  await tick()
  assert.ok(subscriber(reader).confirmed_at)
  assert.ok(subscriber(reader).welcomed_at)
  assert.equal(inbox(reader).length, 2)
  assert.match(inbox(reader)[1].subject, /Willkommen/)
  const studio = inbox('support@andreasboehler.com')
  assert.equal(studio.length, 1)
  assert.ok(studio[0].textContent.includes(reader))
})

test('a scheduler resuming after another finished cannot send a stale welcome twice', async t => {
  const { env, subscribe, inbox, act, tick } = fixture(t)
  await subscribe(reader)
  await tick()
  await act('/confirm', actionToken(inbox(reader)[0], '/confirm'))
  const prepare = env.DB.prepare
  let overlapped = false
  t.mock.method(env.DB, 'prepare', sql => {
    const stmt = prepare(sql)
    const first = stmt.first
    stmt.first = async column => {
      const row = first(column)
      if (!overlapped && row?.confirmed_at && !row.welcomed_at) {
        overlapped = true
        await tick()
      }
      return row
    }
    return stmt
  })
  await tick()
  assert.ok(overlapped)
  assert.equal(inbox(reader).length, 2)
})

test('campaigns only reach confirmed readers and unsubscribing removes delivery records', async t => {
  const { db, subscribe, request, inbox, act, subscriber, tick } = fixture(t)
  await subscribe(reader)
  await subscribe(pending)
  await tick()
  assert.equal(inbox('support@andreasboehler.com').length, 0)
  await act('/confirm', actionToken(inbox(reader)[0], '/confirm'))
  await tick()
  const campaign = db.prepare(`INSERT INTO campaigns(subject,body,scheduled_at)
    VALUES (?, 'Neu im Spiel', unixepoch() + ?)`)
  campaign.run('Jetzt', 0)
  campaign.run('Später', 3600)
  await tick()
  await tick()
  assert.equal(inbox(reader).length, 3)
  assert.equal(inbox(reader)[2].subject, 'Jetzt')
  assert.equal(inbox(pending).length, 1)
  assert.equal(subscriber(pending).confirmed_at, null)
  const token = actionToken(inbox(reader)[2], '/unsubscribe')
  const rows = () => db.prepare('SELECT count(*) AS n FROM deliveries').get().n
  assert.equal(rows(), 1)
  await request('/unsubscribe')
  assert.ok(subscriber(reader))
  await act('/unsubscribe', token)
  assert.equal(subscriber(reader), undefined)
  assert.equal(rows(), 0)
  db.exec('UPDATE campaigns SET scheduled_at=unixepoch()')
  await tick()
  assert.equal(inbox(reader).length, 3)
  assert.equal(inbox(pending).length, 1)
})

test('expired signup links cannot confirm and are removed by the scheduler', async t => {
  const { db, subscribe, inbox, act, subscriber, tick } = fixture(t)
  await subscribe(reader)
  await tick()
  const token = actionToken(inbox(reader)[0], '/confirm')
  db.exec('UPDATE subscribers SET sent_at=unixepoch()-604801')
  await act('/confirm', token)
  assert.equal(subscriber(reader).confirmed_at, null)
  await tick()
  assert.equal(subscriber(reader), undefined)
  assert.equal(inbox(reader).length, 1)
})

test('mail stays queued without credentials and stops at the daily quota', async t => {
  const { db, env, sent, subscribe, subscriber, tick } = fixture(t)
  delete env.BREVO_API_KEY
  await subscribe(reader)
  await tick()
  assert.equal(sent.length, 0)
  assert.equal(subscriber(reader).sent_at, null)
  env.BREVO_API_KEY = 'test-key'
  db.exec("INSERT INTO quota VALUES (date('now'), 270)")
  await tick()
  assert.equal(sent.length, 0)
  db.exec('UPDATE quota SET used=269')
  await tick()
  assert.equal(sent.length, 1)
  assert.ok(subscriber(reader).sent_at)
})

test('sender can change without altering reply-to or support notifications', async t=>{
  const {db,sent,subscribe,tick,act}=fixture(t)
  db.prepare('UPDATE sender SET name=?,email=?').run('Team A 5','hello@example.test')
  await subscribe(reader)
  await tick()
  await act('/confirm',actionToken(sent[0],'/confirm'))
  await tick()
  assert.equal(sent.length,3)
  for(const mail of sent){
    assert.deepEqual(mail.sender,{name:'Team A 5',email:'hello@example.test'})
    assert.equal(mail.replyTo.email,'support@andreasboehler.com')
  }
  assert.equal(sent[2].to[0].email,'support@andreasboehler.com')
})

test('SMTP delivery requires TLS and keeps separate sender and reply-to',async()=>{
  const sender={name:'Spiele',email:'studio@example.test'}
  const mail={subject:'Neuigkeiten',htmlContent:'<b>Hallo</b>',textContent:'Hallo'}
  let called=0
  await sendBySmtp({sender,BREVO_SMTP_USER:'test',BREVO_SMTP_KEY:'fake'},reader,mail,{
    LogLevel:{NONE:4},
    WorkerMailer:{async send(config,message){
      called++
      assert.equal(config.port,465)
      assert.equal(config.secure,true)
      assert.equal(config.logLevel,4)
      assert.equal(config.host,'smtp-relay.brevo.com')
      assert.equal(message.from,sender)
      assert.equal(message.reply,'support@andreasboehler.com')
      assert.equal(message.text,mail.textContent)
      assert.equal(message.html,mail.htmlContent)
      assert.equal(message.to,reader)
    }}
  })
  assert.equal(called,1)
})
