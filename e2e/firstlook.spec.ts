import { createServer as createHttpServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { demo } from '../demo/server.ts'
import { createServer } from '../src/server/server.ts'

const listen = (server: Server, port = 0) =>
  new Promise<number>((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)),
  )

const freePort = async () => {
  const probe = createHttpServer()
  const port = await listen(probe)
  await new Promise((resolve) => probe.close(resolve))
  return port
}

let port: number
let targetPort: number
let firstlook: Server

test.beforeAll(async () => {
  targetPort = await listen(demo)
  port = await freePort()
  firstlook = createServer({
    targetPort,
    assets: new URL('../dist/', import.meta.url),
    uiOrigin: `http://localhost:${port}`,
  })
  await listen(firstlook, port)
})

test.afterAll(() => {
  for (const server of [firstlook, demo]) {
    server.close()
    server.closeAllConnections()
  }
})

test('shows what the page did, in order', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const log = page.getByRole('region', { name: 'What happened' })
  await expect(page.getByRole('complementary').getByText('Pick a request')).toBeVisible({
    timeout: 10_000,
  })
  await expect(log).toContainText('“Save” moved down 18 px')

  await expect(log).not.toContainText('getElementById')

  const text = await log.innerText()
  const order = ['The whole page', '“Ada”', '“First”', '“Late banner”'].map((part) =>
    text.indexOf(part),
  )
  expect(order).not.toContain(-1)
  expect(order).toEqual(order.toSorted((a, b) => a - b))
})

test('shows what waits for a request', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: '/api/user took' }).click({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Hold /api/user back' }).click()
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await page.mouse.move(0, 0)
  await expect(answer).toContainText('When /api/user is 1.0 s late, so are', { timeout: 10_000 })
  await expect(answer).toContainText('“Ada”, “3 new messages”')
  await expect(page.getByText('Held back', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Load normally' }).click()
  await expect(page.getByText('Held back', { exact: true })).toBeHidden()
})

test('explains why the main content came late, and points it out', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText('it waited for your JavaScript', { timeout: 10_000 })
  await expect(answer).toContainText('“onboarding-step”')

  await page.getByRole('button', { name: 'Main content: “Step 1' }).hover()
  await expect(answer).toContainText('Largest Contentful Paint')
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await expect(still.locator('h1')).toHaveCSS('outline-style', 'solid')

  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByRole('button', { name: 'Copy text' }).click()
  const report = await page.evaluate(() => navigator.clipboard.readText())
  expect(report).toContain('/onboarding')
  expect(report).toContain('`h1`')
  const published = await page.request.get(`http://localhost:${port}/report.md`)
  expect(await published.text()).toBe(report)
})

test('shows the page as it was at a moment', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const slider = page.getByRole('slider', { name: 'Moment' })
  await expect(slider).toBeEnabled({ timeout: 10_000 })
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await slider.fill('400')
  await expect(still.locator('body')).toContainText('Loading list')
  await expect(still.locator('body')).toContainText('3 new messages')
  await expect(still.locator('body')).not.toContainText('Late banner')
  await slider.fill('950')
  await expect(still.locator('body')).toContainText('Late banner')
  await expect(still.locator('body')).toContainText('Second')
})

test('uses the login from the app’s own tab, and can visit as a stranger', async ({
  page,
  context,
}) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/login`)
  await own.getByRole('button', { name: 'Log in' }).click()
  await expect(own.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()

  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/account')
  await page.getByLabel('Page to look at').press('Enter')
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()
  // The page's own code sees its normal cookie, but never the one it may not read.
  await expect(live.locator('#theme')).toHaveText('theme=dark')

  await page.getByRole('button', { name: 'Visit as you' }).click()
  await page.getByRole('radio', { name: 'A stranger' }).check()
  await expect(live.getByRole('heading', { name: 'Log in' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('complementary').getByText('Your app opened /login instead of /account.'),
  ).toBeVisible({
    timeout: 10_000,
  })
})

test('starts with the storage the user brings, on every load', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  await page.getByRole('button', { name: 'Visit as you' }).click()
  await page.getByText('Still logged out').click()
  await page.getByLabel('Paste it here').fill('{"local":{},"session":{"onboarding-step":"3"}}')
  await page.getByRole('button', { name: 'Load with this storage' }).click()
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.getByRole('heading', { name: 'Step 3' })).toBeVisible()
  await page.getByRole('radio', { name: 'A stranger' }).check()
  await expect(live.getByRole('heading', { name: 'Step 1' })).toBeVisible()
})

test('never lends the login to another website', async ({ page, context }) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/login`)
  await own.getByRole('button', { name: 'Log in' }).click()
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/account')
  await page.getByLabel('Page to look at').press('Enter')
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()

  const seen: (string | undefined)[] = []
  demo.on('request', ({ url, headers }) => {
    if (url?.includes('from-evil')) seen.push(headers.cookie)
  })
  const copy = `http://a.localhost:${port}`
  // Another address on this machine, because Chrome keeps public websites from it altogether.
  const evilServer = createHttpServer((_, response) =>
    response.setHeader('content-type', 'text/html')
      .end(`<img src="${copy}/image?from-evil"><iframe src="${copy}/frame?from-evil"></iframe>
      <iframe src="http://localhost:${port}/__firstlook/open?path=/account&visitor=me"></iframe>`),
  )
  const evil = await context.newPage()
  await evil.goto(`http://127.0.0.1:${await listen(evilServer)}/`)
  await expect.poll(() => seen.length).toBe(2)
  expect(seen).toEqual([undefined, undefined])
  for (const frame of evil.frames().slice(1)) expect(frame.url()).toContain('chrome-error')
  evilServer.close()
  for (const address of [`${copy}/account`, `http://localhost:${port}/report.json`]) {
    const read = evil.evaluate((url) => fetch(url, { credentials: 'include' }), address)
    await expect(read).rejects.toThrow('Failed to fetch')
  }
})

test('only opens pages in the app', async ({ request }) => {
  const open = (path: string) =>
    request.get(`http://localhost:${port}/__firstlook/open?path=${encodeURIComponent(path)}`, {
      maxRedirects: 0,
    })
  expect((await open('/a?b=c')).headers().location).toBe(`http://a.localhost:${port}/a?b=c`)
  for (const path of ['//evil.example', '/\\evil.example', 'https://evil.example']) {
    expect((await open(path)).status()).toBe(403)
  }
})

test('a copy cannot change data in the app', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play' })).toBeEnabled({ timeout: 10_000 })
  const copy = page.frameLocator('iframe[title="Your page"]')
  await copy.getByRole('button', { name: 'Save' }).click()
  await expect(copy.getByRole('button', { name: '403' })).toBeVisible()
})

test('refuses hosts that only pretend to be local', async ({ request }) => {
  const response = await request.get(`http://127.0.0.1:${port}/`, {
    headers: { host: 'evil.example' },
  })
  expect(response.status()).toBe(403)
})
