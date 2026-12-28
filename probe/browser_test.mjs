import fs from 'node:fs'
import { chromium } from 'playwright'

// Runs on the pinned Ubuntu 24.04 runner so Playwright has an explicit target image.

const url = 'https://www.seerstrade.com/'
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-blink-features=AutomationControlled']
})
const context = await browser.newContext({
  locale: 'en-US',
  timezoneId: 'America/New_York',
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  viewport: { width: 1440, height: 900 }
})
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
})
const page = await context.newPage()
const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
let title = await page.title()
const started = Date.now()
while (/just a moment/i.test(title) && Date.now() - started < 45000) {
  await page.waitForTimeout(1500)
  title = await page.title()
}
const cookies = await context.cookies(url)
const body = (await page.locator('body').innerText()).slice(0, 1000)
const html = (await page.content()).slice(0, 1000)
const result = {
  status: response?.status(),
  title,
  challenge_elapsed_ms: Date.now() - started,
  cookies: cookies.map(({ name, domain, path, expires, httpOnly, secure, sameSite, value }) => ({
    name, domain, path, expires, httpOnly, secure, sameSite, value_length: value.length
  })),
  body,
  html
}
fs.writeFileSync(new URL('./browser-result.json', import.meta.url), JSON.stringify(result, null, 2) + '\n')
await browser.close()
console.log(JSON.stringify(result, null, 2))
