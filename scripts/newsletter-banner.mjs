// Render the game's title lockup with the menu scene into a single email-safe header.
// Run from project root with node scripts/newsletter-banner.mjs.
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
try {
  const page=await browser.newPage({viewport:{width:600,height:244},deviceScaleFactor:2})
  const data=async (file,type)=>'data:'+type+';base64,'+(await readFile(file)).toString('base64')
  const font=await data('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-900-italic.woff2','font/woff2')
  const logo=await data('public/hilti.svg','image/svg+xml')
  const scene=await data('public/menu.webp','image/webp')
  await page.setContent(`<!doctype html><meta charset="utf-8">
    <style>
      @font-face{font-family:Game;src:url("${font}")}
      body{margin:0;height:100vh;background:#141618 url("${scene}") center 65%/cover no-repeat;color:#fff}
      main{position:absolute;left:34px;top:44px;transform:rotate(-4deg);font:68px/.82 Game;letter-spacing:-.6px}
      img{display:block;width:143px;margin:0 0 7px 10px;transform:skewX(-11deg)}
      span{display:block;margin-left:-9px;font-size:65px;letter-spacing:1px}
    </style>
    <main><img alt="HILTI" src="${logo}">PASSAT<span>DRIVER</span></main>`)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:'public/newsletter-passat.jpg',type:'jpeg',quality:88})
} finally { await browser.close() }
