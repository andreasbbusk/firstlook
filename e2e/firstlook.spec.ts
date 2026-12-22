import { createServer as createHttpServer, type Server } from 'node:http'
import { type AddressInfo, connect } from 'node:net'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { demo, demoApi } from '../demo/server.ts'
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
let apiPort: number
let firstlook: Server

test.beforeAll(async () => {
  targetPort = await listen(demo)
  apiPort = await listen(demoApi)
  port = await freePort()
  firstlook = createServer({
    targetPort,
    assets: new URL('../dist/', import.meta.url),
    uiOrigin: `http://localhost:${port}`,
  })
  await listen(firstlook, port)
})

test.afterAll(() => {
  for (const server of [firstlook, demo, demoApi]) {
    server.close()
    server.closeAllConnections()
  }
})

/** The page has the room until someone asks for the findings, and then for the rows. */
const openRows = async (page: Page) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: /^Show findings/ }).click({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Everything, in order' }).click()
}

const chooseView = (page: Page, name: string) =>
  page.getByRole('group', { name: 'View' }).locator('label', { hasText: name })

test('shows what the page did, in order', async ({ page }) => {
  await openRows(page)
  const log = page.getByRole('region', { name: 'What happened' })
  await expect(page.getByRole('complementary').getByText('Pick a request')).toBeVisible({
    timeout: 10_000,
  })
  await expect(log).toContainText('Shift “Save” 18 px down')

  await expect(log).not.toContainText('getElementById')

  const text = (await log.textContent())!
  const order = ['HTML', '“Ada”', '“First”', '“Late banner”'].map((part) => text.indexOf(part))
  expect(order).not.toContain(-1)
  expect(order).toEqual(order.toSorted((a, b) => a - b))
})

test('shows what waits for a request', async ({ page }) => {
  await openRows(page)
  await page.getByRole('button', { name: 'Fetch /api/user' }).click({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Delay /api/user' }).click()
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await page.mouse.move(0, 0)
  await expect(answer).toContainText('“Ada”, “3 new messages” and 1 more wait for /api/user', {
    timeout: 10_000,
  })
  await expect(page.getByText('Delayed', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Load normally' }).click()
  await expect(page.getByText('Delayed', { exact: true })).toBeHidden()
})

test('explains why the main content came late, and points it out', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText('LCP waited for your JavaScript', { timeout: 10_000 })
  await expect(answer).toContainText('“onboarding-step”')

  await page.getByRole('button', { name: 'LCP “Step 1' }).click()
  await expect(answer).toContainText('In the DOM')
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

test('shows every kind of movement where it was', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const slider = page.getByRole('slider', { name: 'Moment' })
  await expect(page.getByRole('button', { name: '“The end”' })).toBeEnabled({ timeout: 10_000 })
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  const opacities = () =>
    still.locator('p').evaluateAll((all) => all.map((p) => Number(getComputedStyle(p).opacity)))

  await slider.fill('250')
  await expect.poll(opacities).toEqual([0, 0, 0, 0])
  await slider.fill('1450')
  await expect.poll(opacities).toEqual([1, 1, 1, 1])
  // Going back must work as well as going forward.
  await slider.fill('800')
  await expect.poll(async () => Math.max(...(await opacities()))).toBeLessThan(0.7)
  for (const opacity of await opacities()) expect(opacity).toBeGreaterThan(0.3)
})

test('lists what moves next to the requests, and repeats one part of it', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const log = page.getByRole('region', { name: 'What happened' })
  for (const row of ['Transition “Transition”', 'Keyframes “Keyframes”', 'WAAPI “Script”']) {
    await expect(log).toContainText(`${row} 1.0 s`, { timeout: 10_000 })
  }
  // Measured from what the script did on each frame, so it can miss one.
  await expect(log).toContainText(/rAF “Frames” (1\.0 s|9\d\d ms)/)
  await log.getByRole('button', { name: '“Keyframes”' }).click()
  for (const fact of ['Nameshow', 'Duration1.0 s', 'Easinglinear', 'opacity0 → 1']) {
    await expect(log).toContainText(fact)
  }

  const speed = page.getByRole('button', { name: /^Playback speed/ })
  await speed.click()
  await speed.click()
  await expect(speed).toHaveText('1×')
  const repeat = log.getByRole('button', { name: 'Loop' })
  await expect(repeat).toBeInViewport({ ratio: 1 })
  await repeat.click()
  const slider = page.getByRole('slider', { name: 'Moment' })
  const time = async () => Number(await slider.inputValue())
  await expect.poll(time).toBeGreaterThan(1200)
  // It starts over by itself, and stops where someone stops it.
  await expect.poll(time).toBeLessThan(700)
  await log.getByRole('button', { name: 'Pause' }).click()
  const stopped = await time()
  await page.waitForTimeout(200)
  expect(await time()).toBe(stopped)
  await expect(repeat).toBeVisible()
})

test('gives the page the room, and opens the findings one level at a time', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  const tracks = page.getByRole('navigation', { name: 'Tracks' })
  const rows = page.getByRole('region', { name: 'What happened' }).getByRole('listitem')
  const show = page.getByRole('button', { name: /^Show findings/ })
  await expect(show).toBeVisible({ timeout: 10_000 })
  await expect(answer).toBeHidden()

  await show.click()
  await expect(rows).toHaveCount(0)
  await tracks.getByRole('button', { name: 'Animation 4' }).click()
  await expect(tracks).toBeHidden()
  await expect(rows).toHaveCount(4)
  await rows.filter({ hasText: 'Keyframes' }).getByRole('button').first().click()
  await expect(rows.filter({ hasText: 'Nameshow' })).toBeVisible()

  const open = rows.locator('[aria-expanded="true"]')
  await expect(open).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(open).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(tracks).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(answer).toBeHidden()
})

test('shows one track, a few of them, or one element', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  const rows = page.getByRole('region', { name: 'What happened' }).getByRole('listitem')
  await expect(rows.filter({ hasText: '“The end”' })).toBeVisible({ timeout: 10_000 })
  await page.getByLabel('Page to look at').blur()
  await page.keyboard.press('a')
  await expect(rows).toHaveCount(4)
  await expect(answer).toContainText('Everything uses 1.0 s linear.')
  // What is filtered out is gone from the timeline too.
  await expect(page.locator('[aria-label="Player"] .bg-shown:not(button *)')).toHaveCount(0)
  await page.keyboard.press('l')
  await expect(rows).toHaveCount(0)
  await expect(answer).toContainText('No layout shifts.')

  await page.keyboard.press('e')
  const lines = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem')
  const show = page.getByRole('group', { name: 'Show' })
  await show.getByRole('button', { name: 'Animation' }).click()
  await expect(lines).toHaveCount(4)
  await show.getByRole('button', { name: 'Paint' }).click({ modifiers: ['Shift'] })
  await expect.poll(() => lines.count()).toBeGreaterThan(4)
  await page.keyboard.press('e')

  await page.getByRole('button', { name: 'Inspect an element' }).click()
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await still.locator('#keyframes').click()
  await expect(rows.filter({ hasText: 'Keyframes “Keyframes”' })).toBeVisible()
  await expect(rows.filter({ hasText: 'WAAPI' })).toHaveCount(0)

  await page.keyboard.press('e')
  const line = page
    .getByRole('list', { name: 'Timeline' })
    .getByRole('button', { name: 'Keyframes “Keyframes”' })
  await expect(line).toHaveCount(1)
  await line.click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Nameshow')
})

test('goes through the rows with the arrow keys, and plays the open one', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const list = page.getByRole('region', { name: 'What happened' })
  await expect(list).toContainText('“The end”', { timeout: 10_000 })
  await page.getByLabel('Page to look at').blur()
  await page.keyboard.press('a')
  await page.keyboard.press('ArrowDown')
  const open = list.locator('[aria-expanded="true"]')
  const first = await open.textContent()
  await page.keyboard.press('ArrowDown')
  await expect(open).not.toHaveText(first!)
  await page.keyboard.press('ArrowUp')
  await expect(open).toHaveText(first!)
  await page.keyboard.press('Space')
  await expect(list.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('finishes a page that never rests, and still replays all of it', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/restless')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: '“The end”' })).toBeEnabled({ timeout: 10_000 })
  const log = page.getByRole('region', { name: 'What happened' })
  await expect(log.getByRole('button', { name: 'Fetch /api/user' })).toHaveCount(3)
  expect(await log.getByRole('listitem').count()).toBeLessThan(12)

  const slider = page.getByRole('slider', { name: 'Moment' })
  const clock = page.frameLocator('main iframe[title="A moment of your page"]').locator('#clock')
  await slider.fill('900')
  await expect.poll(async () => Number(await clock.textContent())).toBeGreaterThan(10)
  await slider.fill('300')
  await expect.poll(async () => Number(await clock.textContent())).toBeLessThan(8)
})

test('knows a slow server from slow JavaScript', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/streaming')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('complementary')).toContainText(
    'It sent “Everything we sell, from the server” later than the rest.',
    { timeout: 10_000 },
  )
})

test('gives the page the whole window without loading it again', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
  await page.keyboard.press('f')
  await expect(page.getByRole('complementary')).toBeVisible()
  const live = page.frameLocator('iframe[title="Your page"]')
  await live.locator('body').evaluate((body) => (body.dataset.same = 'yes'))
  await chooseView(page, 'Full page').click()
  await expect(page.getByRole('complementary')).toBeHidden()
  await expect.poll(() => live.locator('body').evaluate(() => innerWidth)).toBe(1280)
  await expect.poll(() => live.locator('body').evaluate(() => innerHeight)).toBeLessThan(700)
  await expect(live.locator('body')).toHaveAttribute('data-same', 'yes')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toBeVisible()
})

test('shows every picture and opens one, then steps to the next', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
  await page.keyboard.press('3')
  const pictures = page.getByRole('region', { name: 'Pictures' })
  await expect(pictures.getByRole('button').first()).toContainText('A blank screen')
  await pictures.getByRole('button', { name: '“First”' }).click()
  await expect(pictures).toBeHidden()
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await expect(still.locator('body')).toContainText('Second')
  await expect(still.locator('body')).not.toContainText('Late banner')
  await page.keyboard.press('ArrowRight')
  await expect(still.locator('body')).toContainText('Late banner')
})

test('keeps the keyboard where it was when a button goes away', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  await page.keyboard.press('e')
  await page.getByRole('button', { name: 'Previous picture' }).press('Enter')
  const next = page.getByRole('button', { name: 'Next picture' })
  await next.press('Enter')
  await expect(page.getByRole('button', { name: 'Back to live' })).toBeHidden()
  await expect(next).toBeFocused()
  await page.getByRole('button', { name: 'Previous picture' }).press('Enter')
  await page.getByRole('button', { name: 'Back to live' }).press('Enter')
  await expect(play).toBeFocused()

  await page.keyboard.press('e')
  await page.keyboard.press('n')
  await page.getByRole('button', { name: 'Fetch /api/user' }).press('Enter')
  await page.getByRole('button', { name: 'Delay /api/user' }).press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Load normally' })).toBeFocused()
})

test('leaves alone what is not meant for it', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
  const address = page.getByLabel('Page to look at')
  await address.fill('localhost:1/account')
  await address.press('Enter')
  expect(await address.evaluate((input: HTMLInputElement) => input.validationMessage)).toContain(
    `localhost:${targetPort}`,
  )
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
  // In a field 3 is a number, and with Alt an arrow belongs to the browser.
  await address.press('3')
  await address.blur()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByRole('radio', { name: 'Overview' })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Back to live' })).toBeHidden()
})

test('records the same page again when the browser reloads', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  await chooseView(page, 'Full page').click()
  await expect(page.getByRole('radio', { name: 'Full page' })).toBeChecked()
  await page.reload()
  await expect(page.getByLabel('Page to look at')).toHaveValue('/onboarding')
  await expect(page.getByRole('radio', { name: 'Full page' })).toBeChecked()
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.getByRole('heading', { name: 'Step 1' })).toBeVisible()
})

test('blames a request that made another one wait, and says what jumped', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/queue')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText('right after /api/list answered', { timeout: 10_000 })
  await expect(answer).toContainText('“You have 3 new messages today” probably pushed it')
})

test('has the same gap on every side of what lies in a bar', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const box = async (locator: Locator) => (await locator.boundingBox())!
  const bar = await box(page.locator('header form').locator('..'))
  const visitor = await box(page.getByRole('button', { name: 'Visit as you' }))
  const right = bar.x + bar.width - visitor.x - visitor.width
  const below = bar.y + bar.height - visitor.y - visitor.height
  expect([visitor.y - bar.y, below]).toEqual([right, right])

  const views = page.getByRole('group', { name: 'View' })
  const track = await box(views)
  const thumb = await box(views.locator('> span'))
  expect([thumb.y - track.y, track.height - thumb.height]).toEqual([
    thumb.x - track.x,
    2 * (thumb.x - track.x),
  ])
})

test('stays still while the page loads again', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  // A page with something to check, because that button must not come and go.
  await page.getByLabel('Page to look at').fill('/queue')
  await page.getByLabel('Page to look at').press('Enter')
  await page.keyboard.press('f')
  await expect(page.getByRole('button', { name: /^Delay/ })).toBeEnabled({ timeout: 10_000 })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  const boxes = () =>
    page
      .locator(
        'main > *, main nav > *, [aria-label="Player"], [aria-label="Player"] button:not([aria-expanded])',
      )
      .evaluateAll((all) =>
        all.map((one) => {
          const { x, y, width, height } = one.getBoundingClientRect()
          return [x, y, width, height].map(Math.round).join(' ')
        }),
      )
  const before = await boxes()
  await page.getByRole('button', { name: 'Reload page' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  expect(await boxes()).toEqual(before)
  await expect(play).toBeEnabled({ timeout: 10_000 })
  await expect(page.getByRole('status')).toBeHidden()
  expect((await boxes()).slice(0, 2)).toEqual(before.slice(0, 2))
})

test('loads a page twice only the first time, and out of sight', async ({ page }) => {
  const loads: string[] = []
  demo.on('request', ({ url, headers }) => {
    if (url === '/onboarding') loads.push(headers['sec-fetch-dest'] as string)
  })
  await page.goto(`http://localhost:${port}`)
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  const open = async (path: string) => {
    await page.getByLabel('Page to look at').fill(path)
    await page.getByLabel('Page to look at').press('Enter')
  }
  await open('/onboarding')
  await expect(page.getByRole('status')).toContainText('Getting your dev server ready')
  await expect(play).toBeEnabled({ timeout: 10_000 })
  expect(loads).toHaveLength(2)
  await open('/')
  await expect(play).toBeEnabled({ timeout: 10_000 })
  await open('/onboarding')
  await expect(play).toBeEnabled({ timeout: 10_000 })
  expect(loads).toHaveLength(3)
})

test('explains a control and its key, without getting in the way of either', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  const tooltip = page.getByRole('tooltip')
  await play.hover()
  await expect(tooltip).toHaveText('Watch the page loadSpace')
  await page.keyboard.press('Space')
  await expect(tooltip).toBeHidden()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await chooseView(page, 'Pictures').hover()
  await expect(tooltip).toHaveText('Pictures: every moment side by side3')
  // Into the user's page, which this document can't see.
  await page.mouse.move(300, 400)
  await expect(tooltip).toBeHidden()
})

test('closes a panel when someone clicks in the page', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: 'Visit as you' }).click()
  const panel = page.getByRole('dialog', { name: 'Who visits?' })
  await expect(panel).toBeVisible()
  await page.mouse.click(100, 400)
  await expect(panel).toBeHidden()
})

test('uses the login from the app’s own tab, and can visit as a stranger', async ({
  page,
  context,
}) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/login`)
  await own.getByRole('button', { name: 'Log in' }).click()
  await expect(own.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()

  await openRows(page)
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

test('works with a backend on another port', async ({ page, context }) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/login`)
  await own.getByRole('button', { name: 'Log in' }).click()
  await expect(own.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()

  const writes: string[] = []
  demoApi.on('request', ({ method = '', url = '' }) => {
    if (method !== 'GET') writes.push(url)
  })
  await openRows(page)
  await page.getByLabel('Page to look at').fill(`/dashboard?api=${apiPort}`)
  await page.getByLabel('Page to look at').press('Enter')
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.locator('#me')).toHaveText('Hello Ada')
  await expect(live.locator('#orders')).toHaveText('3 orders')

  const me = `localhost:${apiPort}/me`
  await page.getByRole('button', { name: `Fetch ${me}` }).click({ timeout: 10_000 })
  await page.getByRole('button', { name: `Delay ${me}` }).click()
  await expect(page.getByRole('complementary')).toContainText(`waits for ${me}`, {
    timeout: 10_000,
  })
  await expect(page.getByRole('complementary')).toContainText('“Hello Ada”')

  // The pointer is still over the list, which shows a moment instead of the live page.
  await page.mouse.move(0, 0)
  await live.getByRole('button', { name: 'Save' }).click()
  await expect(live.getByRole('button', { name: '403' })).toBeVisible()
  expect(writes).toEqual([])

  // The page may not read what the backend keeps from it, nor send its login unasked.
  const read = (url: string) =>
    live.locator('body').evaluate(
      (_, address) =>
        fetch(address).then(
          (r) => r.text(),
          () => 'refused',
        ),
      url,
    )
  let asked = 0
  demoApi.on('request', ({ url }) => {
    if (url === '/private') asked++
  })
  expect(await read(`http://localhost:${apiPort}/private`)).toBe('refused')
  expect(asked).toBe(1)
  expect(await read(`http://localhost:${apiPort}/me`)).toBe('Hello stranger')
  expect(await read('http://localhost:1/')).toBe('refused')
  // Apps often know themselves by their full address.
  expect(await read(`http://localhost:${targetPort}/api/user`)).toContain('Ada')
})

test('lets reads through and blocks changes, unless the user says otherwise', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/posting')
  await page.getByLabel('Page to look at').press('Enter')
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.locator('#user')).toContainText('Answer to')
  await expect(live.locator('#saved')).toHaveText('Blocked')
  await expect(live.locator('#savings')).toHaveText('Blocked')

  const query = page.getByRole('button', { name: 'Fetch /graphql (GetUser)' })
  await expect(query).toBeEnabled({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Fetch /api/savings blocked' }).click()
  await page.getByRole('button', { name: 'Let /api/savings through' }).click()
  await expect(live.locator('#savings')).toContainText('Answer to')
  await expect(live.locator('#saved')).toHaveText('Blocked')

  await expect(query).toBeEnabled({ timeout: 10_000 })
  await query.click()
  await page.getByRole('button', { name: 'Delay /graphql (GetUser)' }).click()
  await expect(page.getByRole('complementary')).toContainText('waits for /graphql (GetUser)', {
    timeout: 10_000,
  })
})

test('keeps the user logged in when the app renews the login', async ({ page, context }) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/renewing`)
  await own.reload()
  await expect(own.getByRole('heading')).toHaveText('Renewed 1 times')
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/renewing')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
  await expect(page.frameLocator('iframe[title="Your page"]').getByRole('heading')).toHaveText(
    'Renewed 3 times',
  )
  await own.reload()
  await expect(own.getByRole('heading')).toHaveText('Renewed 4 times')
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
  let writes = 0
  demo.on('request', ({ method }) => {
    if (method === 'POST') writes++
  })
  await evil.evaluate(
    (url) => fetch(url, { method: 'POST', mode: 'no-cors', body: '{"query":"{ a }"}' }),
    `${copy}/graphql`,
  )
  expect(writes).toBe(0)
  const viaBackend = `${copy}/__firstlook/to/localhost:${apiPort}/me`
  expect((await page.request.get(viaBackend)).status()).toBe(403)
  for (const address of [viaBackend, `${copy}/account`, `http://localhost:${port}/report.json`]) {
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

test('keeps running when it is asked for nonsense', async ({ request }) => {
  const ask = (host: string, path: string) =>
    new Promise<string>((resolve, reject) => {
      const socket = connect(port, '127.0.0.1', () =>
        socket.write(`GET ${path} HTTP/1.1\r\nhost: ${host}\r\nconnection: close\r\n\r\n`),
      )
      socket.once('data', (answer) => resolve(answer.toString().split('\r\n')[0]!))
      socket.on('error', reject)
    })
  expect(await ask(`localhost:${port}`, '//')).toContain('403')
  expect(await ask(`a.localhost:${port}`, '//')).toContain('403')
  expect(await ask('localhost:99999999', '/')).toContain('403')
  expect(await ask(`localhost:${port}`, '/__firstlook/open?path=http://[')).toContain('403')
  expect((await request.get(`http://localhost:${port}/`)).status()).toBe(200)
})

test('waits for an app that is not running yet', async ({ page }) => {
  const appPort = await freePort()
  const ownPort = await freePort()
  const own = createServer({
    targetPort: appPort,
    assets: new URL('../dist/', import.meta.url),
    uiOrigin: `http://localhost:${ownPort}`,
  })
  await listen(own, ownPort)
  await page.goto(`http://localhost:${ownPort}`)
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText(`Start it on localhost:${appPort}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled()

  const app = createHttpServer((_, response) =>
    response.setHeader('content-type', 'text/html').end('<!doctype html><h1>Awake</h1>'),
  )
  await listen(app, appPort)
  await expect(page.getByRole('button', { name: /^Show findings/ })).toBeVisible({
    timeout: 10_000,
  })
  await expect(answer).toBeHidden()
  for (const server of [own, app]) {
    server.close()
    server.closeAllConnections()
  }
})

test('says why a page can’t be recorded', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  for (const [path, reason] of [
    ['/elsewhere', 'Your app sent you to 127.0.0.1:1.'],
    ['/nowhere', 'Your app answered with 404.'],
    ['/api/user', 'This isn’t a page.'],
  ] as const) {
    await page.getByLabel('Page to look at').fill(path)
    await page.getByLabel('Page to look at').press('Enter')
    await expect(answer).toContainText(reason)
  }
  await expect(answer).not.toContainText('secret')
})

test('records a page that the app always compresses', async ({ page }) => {
  await openRows(page)
  await page.getByLabel('Page to look at').fill('/compressed')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: 'LCP “Compressed”' })).toBeEnabled({
    timeout: 10_000,
  })
})

test('a copy cannot change data in the app', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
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
