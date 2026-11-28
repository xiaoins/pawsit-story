import { chromium } from 'playwright-core'
import fs from 'node:fs/promises'

const url = process.argv[2] || 'http://localhost:5173/'
const outDir = process.argv[3] || 'verify'

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 })
await page.waitForTimeout(1200)

const cdp = await context.newCDPSession(page)
await fs.mkdir(outDir, { recursive: true })

const fractions = [0, 0.08, 0.16, 0.2, 0.24, 0.32, 0.4, 0.5, 0.58, 0.7, 0.8, 0.9, 0.97]
for (const f of fractions) {
  await page.evaluate((frac) => {
    const max = document.documentElement.scrollHeight - innerHeight
    window.scrollTo(0, Math.round(max * frac))
  }, f)
  await page.waitForTimeout(950)
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  await fs.writeFile(`${outDir}/p-${String(f).replace('.', '_')}.png`, Buffer.from(data, 'base64'))
}

console.log('errors', errors.length)
console.log(errors.slice(0, 12).join('\n'))
await browser.close()