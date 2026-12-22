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
let firstlook: Server

test.beforeAll(async () => {
  const targetPort = await listen(demo)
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
  await expect(log).toContainText('Pick a request', { timeout: 10_000 })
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
  const log = page.getByRole('region', { name: 'What happened' })
  await expect(log).toContainText(
    'When /api/user is 1.0 s late, so are “Ada”, “3 new messages” and /api/messages?user=Ada.',
    { timeout: 10_000 },
  )

  await page.getByRole('button', { name: 'Load normally' }).click()
  await expect(log).toContainText('Pick a request')
  await expect(log).not.toContainText('later')
})

test('explains why the main content came late, and points it out', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  const log = page.getByRole('region', { name: 'What happened' })
  await expect(log).toContainText('it waited for your JavaScript', { timeout: 10_000 })
  await expect(log).toContainText('“onboarding-step”')

  await log.getByText('Main content: “Step 1').hover()
  await expect(page.frameLocator('iframe').locator('h1')).toHaveCSS('outline-style', 'solid')

  await page.getByRole('button', { name: 'Copy report' }).click()
  const report = await page.evaluate(() => navigator.clipboard.readText())
  expect(report).toContain('/onboarding')
  expect(report).toContain('`h1`')
})

test('only opens pages in the app', async ({ request }) => {
  const open = (path: string) =>
    request.get(`http://127.0.0.1:${port}/__firstlook/open?path=${encodeURIComponent(path)}`, {
      headers: { host: `a.localhost:${port}` },
      maxRedirects: 0,
    })
  expect((await open('/a?b=c')).headers().location).toBe('/a?b=c')
  for (const path of ['//evil.example', '/\\evil.example', 'https://evil.example']) {
    expect((await open(path)).status()).toBe(403)
  }
})

test('a copy cannot change data in the app', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByText('Pick a request')).toBeVisible({ timeout: 10_000 })
  const copy = page.frameLocator('iframe')
  await copy.getByRole('button', { name: 'Save' }).click()
  await expect(copy.getByRole('button', { name: '403' })).toBeVisible()
})

test('refuses hosts that only pretend to be local', async ({ request }) => {
  const response = await request.get(`http://127.0.0.1:${port}/`, {
    headers: { host: 'evil.example' },
  })
  expect(response.status()).toBe(403)
})
