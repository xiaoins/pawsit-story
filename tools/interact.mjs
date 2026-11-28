import { chromium } from 'playwright-core'
import fs from 'node:fs/promises'

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

await page.click('#enter-app')
await page.waitForTimeout(2600)
const y = await page.evaluate(() => window.scrollY)
const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
console.log('enter-app scrolled to end:', Math.abs(y - max) < 4, '(', Math.round(y), '/', max, ')')

await page.waitForTimeout(900)
const endOn = await page.evaluate(() => document.querySelector('#end').classList.contains('on'))
console.log('end interactable:', endOn)

await page.click('.end .btn[data-role="owner"]')
await page.waitForTimeout(300)
const toast = await page.evaluate(() => {
  const t = document.querySelector('#toast')
  return { on: t.classList.contains('on'), text: t.textContent }
})
console.log('toast:', JSON.stringify(toast))

const cdp = await context.newCDPSession(page)
const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
await fs.mkdir('verify', { recursive: true })
await fs.writeFile('verify/end-toast.png', Buffer.from(data, 'base64'))

console.log('errors', errors.length, errors.slice(0, 6).join(' | '))
await browser.close()