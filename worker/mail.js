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

export function confirmation(confirmUrl) {
  return message({
    subject: 'HILTI Passat Driver – bitte bestätige deine Anmeldung',
    heading: 'Möchtest du den Newsletter erhalten?',
    body: 'Für diese E-Mail-Adresse wurde der Newsletter zu HILTI Passat Driver angefordert. Bestätige deine Anmeldung, wenn du Neuigkeiten zum Spiel per E-Mail erhalten möchtest. Der Link ist 7 Tage gültig.\n\nFalls du dich nicht angemeldet hast, kannst du diese Nachricht ignorieren. Ohne deine Bestätigung bekommst du keine weiteren E-Mails.',
    action: 'Anmeldung bestätigen',
    href: emailLink(confirmUrl),
  })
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
