const GAME = 'https://andreasboehlerstudio.github.io/hilti-passat-driver/'
const SUPPORT = 'support@andreasboehler.com'

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function emailLink(value) {
  const url = new URL(value)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new TypeError('Ungültiger Link für die E-Mail.')
  }
  return url.href
}

function message({ subject, heading, body, action, href = GAME, unsubscribe }) {
  const title = escapeHtml(heading)
  const paragraphs = body.split(/\n{2,}/).map(text =>
    `<p style="margin:0 0 18px;font:16px/25px Arial,sans-serif;color:#283241;">${escapeHtml(text).replaceAll('\n', '<br>')}</p>`
  ).join('')
  const linkStyle = 'color:#455164;text-decoration:underline;'
  const htmlContent = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f2f4f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f4f7;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;table-layout:fixed;background:#ffffff;border-top:4px solid #c90923;">
        <tr><td style="padding:26px 6% 12px;overflow-wrap:anywhere;word-break:break-word;">
          <a href="${GAME}" style="font:italic 900 16px/22px Arial,sans-serif;letter-spacing:.4px;text-decoration:none;color:#172131;">HILTI PASSAT DRIVER</a>
          <h1 style="margin:22px 0 16px;font:bold 26px/32px Arial,sans-serif;color:#121d2e;">${title}</h1>
          ${paragraphs}
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 16px;">
            <tr><td bgcolor="#be0921" style="border-radius:5px;text-align:center;">
              <a href="${escapeHtml(href)}" style="display:block;padding:13px 20px;font:bold 16px/22px Arial,sans-serif;color:#ffffff;text-decoration:none;">${escapeHtml(action)}</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:20px 6% 26px;border-top:1px solid #e3e7ed;color:#455164;font:14px/22px Arial,sans-serif;overflow-wrap:anywhere;">
          ${unsubscribe ? `<p style="margin:0 0 14px;"><a href="${escapeHtml(unsubscribe)}" style="${linkStyle}">Newsletter abbestellen</a></p>` : ''}
          <a href="https://andreasboehler.com/" style="display:inline-block;background:#fff;padding:6px 8px 6px 0;margin:0 0 7px;text-decoration:none;color:#141923;"><img src="${GAME}studio-mail.png" width="196" alt="Andreas Boehler Studio" style="border:0;display:block;width:196px;max-width:100%;height:auto"></a><br>
          <a href="mailto:${SUPPORT}" style="${linkStyle}">${SUPPORT}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

  const textContent = [
    heading, body, `${action}\n${href}`,
    unsubscribe ? `Newsletter abbestellen\n${unsubscribe}` : `HILTI Passat Driver\n${GAME}`,
    `Andreas Boehler Studio\n${SUPPORT}`,
  ].join('\n\n')
  return { subject, htmlContent, textContent }
}

// The CTA opens the confirmation page. Only the reader's second, explicit
// action on that page activates the subscription, even if a mail preview opens it.
export function confirmation(confirmUrl) {
  const href = emailLink(confirmUrl)
  const subject = 'Bitte bestätige deine Anmeldung für HILTI Passat Driver'
  const heading = 'Die linke Spur ruft.'
  const lead = 'Im Newsletter zu HILTI Passat Driver zeigen wir dir neue Fahrzeuge, Strecken und die ersten Prototypen aus dem Andreas Boehler Studio.'
  const action = 'Zur Bestätigung'
  const instruction = 'Tippe auf der nächsten Seite auf „Anmeldung bestätigen“. Dein Link gilt 7 Tage.'
  const notice = 'Nicht von dir angefordert? Ignoriere diese Mail. Ohne Bestätigung bekommst du keine weiteren Nachrichten. Du kannst dich jederzeit abmelden.'
  const stories = [
    { image: 'previews/04.webp', title: 'Tempo 300 im Regen', text: 'Wie wir Gischt und spiegelnden Asphalt auf dein Handy bringen, ohne dass die Fahrt ruckelt.' },
    { image: 'cities/15.webp', title: 'Barcelona im Rückspiegel', text: 'Begleite uns vom ersten 3D-Modell der Sagrada Família bis zur Testfahrt auf der neuen Etappe.' },
  ]
  const textContent = [
    'HILTI PASSAT DRIVER  /  NEWSLETTER', heading, lead, action, href, instruction,
    'Aus der Entwicklung', ...stories.map(s => s.title + '\n' + s.text),
    notice, 'Andreas Boehler Studio\n' + SUPPORT,
  ].join('\n\n')
  const rows = stories.map(s => `
    <tr>
      <td width="33%" valign="top" style="padding:0 0 20px;">
        <img src="${GAME}${s.image}" alt="" width="168" style="border:0;display:block;width:100%;height:auto;border-radius:4px;">
      </td>
      <td valign="top" style="padding:0 0 20px 4%;font:15px/21px Arial,sans-serif;color:#414752;">
        <h3 style="margin:0 0 5px;color:#171a20;font:bold 17px/21px Arial,sans-serif;">${s.title}</h3>
        ${s.text}
      </td>
    </tr>`).join('')
  const htmlContent = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>${subject}</title>
  <style>
    @media only screen and (max-width:480px) {
      .outer {padding:0!important}
      .headline {font-size:29px!important;line-height:34px!important}
      .stories td {font-size:14px!important;line-height:20px!important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#e9ecf0;-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;overflow:hidden;mso-hide:all;">Bestätige deine E-Mail-Adresse und wirf einen Blick hinter die Kulissen des Spiels.</div>
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#e9ecf0">
    <tr><td class="outer" align="center" style="padding:24px 10px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:600px;table-layout:fixed;text-align:left;background:#fff;">
        <tr><td bgcolor="#151619" style="border-bottom:4px solid #d2051e;">
          <img width="600" src="${GAME}newsletter-passat.jpg" alt="HILTI Passat Driver" style="display:block;width:100%;height:auto;max-width:600px;border:0;color:#fff;font:bold italic 22px/42px Arial,sans-serif;">
        </td></tr>
        <tr><td align="center" style="padding:27px 6% 23px;">
          <p style="margin:0 0 8px;font:bold 12px/16px Arial,sans-serif;letter-spacing:1.6px;color:#bf0923;">NEWSLETTER &nbsp;/&nbsp; SCHRITT 1 VON 2</p>
          <h1 class="headline" style="margin:0 0 10px;font:italic 900 36px/42px Arial,sans-serif;letter-spacing:-1px;color:#14171c;">${heading}</h1>
          <p style="margin:0 0 20px;font:16px/24px Arial,sans-serif;color:#353b45;">${lead}</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:344px;">
            <tr><td align="center" bgcolor="#cc0621" style="border-radius:5px;mso-padding-alt:16px 24px;">
              <a href="${escapeHtml(href)}" style="display:block;padding:16px 10px;font:bold 18px/22px Arial,sans-serif;text-decoration:none;color:#fff;">${action}&nbsp; &#8594;</a>
            </td></tr>
          </table>
          <p style="margin:13px 0 0;color:#373e48;font:15px/22px Arial,sans-serif;">${instruction.replace('„Anmeldung bestätigen“.', '<strong style="white-space:nowrap;">„Anmeldung bestätigen“.</strong><br>')}</p>
        </td></tr>
        <tr><td style="padding:0 6% 4px;">
          <h2 style="margin:0 0 18px;padding-top:22px;border-top:1px solid #dfe2e7;font:italic 900 22px/26px Arial,sans-serif;color:#14171c;">Aus der Entwicklung</h2>
          <table role="presentation" class="stories" width="100%" border="0" cellspacing="0" cellpadding="0" style="table-layout:fixed;">${rows}</table>
        </td></tr>
        <tr><td bgcolor="#f5f6f8" style="padding:22px 6% 26px;color:#525b66;font:13px/19px Arial,sans-serif;">
          <p style="margin:0 0 13px;">${notice}</p>
          <p style="margin:0 0 20px;">Falls der Button nicht funktioniert, kopiere diesen persönlichen Link vollständig in deinen Browser.<br>
            <span style="display:block;word-break:break-all;overflow-wrap:anywhere;">${escapeHtml(href)}</span>
          </p>
          <img width="140" src="${GAME}studio-mail.png" alt="Andreas Boehler Studio" style="display:block;border:0;width:140px;max-width:100%;height:auto;margin-bottom:8px;">
          <a style="color:#434c59;text-decoration:underline;" href="mailto:${SUPPORT}">${SUPPORT}</a>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`
  return { subject, htmlContent, textContent }
}

export function welcome(unsubscribeUrl) {
  return message({
    subject: 'Willkommen bei HILTI Passat Driver',
    heading: 'Willkommen auf der linken Spur!',
    body: 'Deine Anmeldung ist bestätigt. Ab jetzt bekommst du Neuigkeiten zu HILTI Passat Driver per E-Mail.\n\nFür deinen nächsten Highscore zählt nur die linke Spur. Ab 180 km/h sammelst du dort Punkte.\n\nLeuchtet das blaue Fernlichtsymbol, drück die Leertaste oder tippe auf die Fahrbahn. Jeder erfolgreiche Einsatz der Lichthupe erhöht deinen Multiplikator bis auf ×8.',
    action: 'Jetzt spielen',
    unsubscribe: emailLink(unsubscribeUrl),
  })
}

export function announcement({ subject, body }, unsubscribeUrl) {
  const headline = subject.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim()
  const text = body.replace(/\r\n?/g, '\n').trim()
  if (!headline || !text) throw new TypeError('Betreff und Nachricht dürfen nicht leer sein.')
  return message({
    subject: headline,
    heading: headline,
    body: text,
    action: 'Zum Spiel',
    unsubscribe: emailLink(unsubscribeUrl),
  })
}
