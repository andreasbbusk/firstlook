import { createServer as createHttpServer, type Server } from 'node:http'
import { type AddressInfo, connect } from 'node:net'
import { expect, type Locator, test } from '@playwright/test'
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

test('shows what the page did per track, in order', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const log = page.getByRole('group', { name: 'Timeline' })
  await expect(log).toContainText('Shift “Save” 18 px down', { timeout: 10_000 })

  await expect(log).not.toContainText('getElementById')

  const text = (await log.textContent())!
  const order = ['Fetch', 'HTML', '“Ada”', '“First”', '“Late banner”', 'Shift'].map((part) =>
    text.indexOf(part),
  )
  expect(order).not.toContain(-1)
  expect(order).toEqual(order.toSorted((a, b) => a - b))
})

test('shows what waits for a request', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: 'Fetch /api/user' }).click({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Delay /api/user' }).click()
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await page.mouse.move(0, 0)
  await expect(answer).toContainText('“Ada”, “3 new messages” and 1 more wait for /api/user', {
    timeout: 10_000,
  })
  await expect(page.getByText('delayed', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Load normally' }).click()
  await expect(page.getByText('delayed', { exact: true })).toBeHidden()
})

test('explains why the main content came late, and points it out', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText('LCP waited for your JavaScript', { timeout: 10_000 })
  await expect(answer).toContainText('“onboarding-step”')

  await page.getByRole('button', { name: 'LCP “Step 1' }).click()
  await expect(answer).toContainText(/Server\d+ ms\s*JavaScript\d+ ms/)
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await expect(still.locator('h1')).toHaveCSS('outline-style', 'solid')

  await page.getByRole('button', { name: 'Copy for agent' }).click()
  const report = await page.evaluate(() => navigator.clipboard.readText())
  expect(report).toContain('/onboarding')
  expect(report).toContain('`h1`')
  expect(report).toMatch(/LCP is Server \d+ ms; JavaScript \d+ ms/)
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
  await page.goto(`http://localhost:${port}`)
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
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const log = page.getByRole('group', { name: 'Timeline' })
  for (const row of ['Transition “Transition”', 'Keyframes “Keyframes”', 'WAAPI “Script”']) {
    await expect(log).toContainText(`${row} 1.0 s`, { timeout: 10_000 })
  }
  // Measured from what the script did on each frame, so it can miss one.
  await expect(log).toContainText(/rAF “Frames” (1\.0 s|9\d\d ms)/)
  await log.getByRole('button', { name: '“Keyframes”' }).click()
  const details = page.getByRole('complementary')
  for (const fact of ['Nameshow', 'Duration1.0 s', 'Easinglinear', 'opacity0 → 1']) {
    await expect(details).toContainText(fact)
  }

  const speed = page.getByRole('button', { name: /^Playback speed/ })
  await speed.click()
  await speed.click()
  await expect(speed).toHaveText('1×')
  const repeat = details.getByRole('button', { name: 'Loop' })
  await expect(repeat).toBeInViewport({ ratio: 1 })
  await repeat.click()
  const slider = page.getByRole('slider', { name: 'Moment' })
  const time = async () => Number(await slider.inputValue())
  await expect.poll(time).toBeGreaterThan(1200)
  // It starts over by itself, and stops where someone stops it.
  await expect.poll(time).toBeLessThan(700)
  await details.getByRole('button', { name: 'Pause' }).click()
  const stopped = await time()
  await page.waitForTimeout(200)
  expect(await time()).toBe(stopped)
  await expect(repeat).toBeVisible()
})

test('shows one track, a few of them, or one element', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  const rows = page.getByRole('group', { name: 'Timeline' }).getByRole('listitem')
  await expect(rows.filter({ hasText: '“The end”' })).toBeVisible({ timeout: 10_000 })
  const all = await rows.count()
  const show = page.getByRole('group', { name: 'Show' })
  await show.getByRole('button', { name: 'Animation' }).click()
  await expect(rows).toHaveCount(4)
  await expect(answer).toContainText('Everything uses 1.0 s linear.')
  await show.getByRole('button', { name: 'Paint' }).click({ modifiers: ['Shift'] })
  await expect(rows).toHaveCount(all)
  await page.keyboard.press('l')
  await expect(rows).toHaveCount(0)
  await expect(answer).toContainText('No layout shifts.')
  await page.keyboard.press('Escape')
  await expect(rows).toHaveCount(all)

  await page.getByRole('button', { name: 'Inspect an element' }).click()
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await still.locator('#keyframes').click()
  await expect(rows.filter({ hasText: 'WAAPI' })).toHaveCount(0)
  // Only one thing happened to it, so that is open already.
  await expect(answer).toContainText('Nameshow')
  await page.keyboard.press('Escape')
  await expect(answer).not.toContainText('Nameshow')
  await page.keyboard.press('Escape')
  await expect(rows).toHaveCount(all)
})

test('keeps the open row and the zoom when the page is recorded again', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const row = page.getByRole('button', { name: 'Keyframes “Keyframes”' })
  await row.click({ timeout: 10_000 })
  const slider = page.getByRole('slider', { name: 'Moment' })
  await expect(slider).toHaveAttribute('min', '0')
  await page.keyboard.press('z')
  await expect(slider).not.toHaveAttribute('min', '0')
  const zoomed = await slider.getAttribute('min')

  await page.keyboard.press('r')
  await expect(row).toBeDisabled()
  const details = page.getByRole('complementary')
  await expect(details).toContainText('Nameshow')
  await expect(row).toBeEnabled({ timeout: 10_000 })
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  await expect(details).toContainText('Nameshow')
  await expect(slider).toHaveAttribute('min', zoomed!)

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(slider).toHaveAttribute('min', '0')
  await page.getByRole('group', { name: 'Timeline' }).hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -200)
  await page.keyboard.up('Control')
  await expect.poll(async () => Number(await slider.getAttribute('min'))).toBeGreaterThan(0)
})

test('goes through the rows with the arrow keys, and plays the open one', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/moving')
  await page.getByLabel('Page to look at').press('Enter')
  const list = page.getByRole('group', { name: 'Timeline' })
  await expect(list).toContainText('“The end”', { timeout: 10_000 })
  await page.getByLabel('Page to look at').blur()
  await page.keyboard.press('a')
  await page.keyboard.press('ArrowDown')
  const open = list.locator('[aria-pressed="true"]')
  const first = await open.textContent()
  await page.keyboard.press('ArrowDown')
  await expect(open).not.toHaveText(first!)
  await page.keyboard.press('ArrowUp')
  await expect(open).toHaveText(first!)
  await page.keyboard.press('Space')
  await expect(page.getByRole('complementary').getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('finishes a page that never rests, and still replays all of it', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/restless')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: '“The end”' })).toBeEnabled({ timeout: 10_000 })
  const log = page.getByRole('group', { name: 'Timeline' })
  await expect(log.getByRole('button', { name: 'Fetch /api/user' })).toHaveCount(3)
  expect(await log.getByRole('listitem').count()).toBeLessThan(12)

  const slider = page.getByRole('slider', { name: 'Moment' })
  const clock = page.frameLocator('main iframe[title="A moment of your page"]').locator('#clock')
  await slider.fill('900')
  await expect.poll(async () => Number(await clock.textContent())).toBeGreaterThan(10)
  await slider.fill('300')
  await expect.poll(async () => Number(await clock.textContent())).toBeLessThan(8)
})

test('colours what JavaScript added, once it is there', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: 'LCP “Step 1' })).toBeEnabled({ timeout: 10_000 })
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Paint' }).click()
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  const tints = still.locator('.firstlook-tint')
  await expect(tints).toHaveCount(1)
  // The server sent the shell, so that keeps its own colours.
  await page.getByRole('slider', { name: 'Moment' }).fill('400')
  await expect(still.locator('header')).toBeVisible()
  await expect(tints).toHaveCount(0)
})

test('knows a slow server from slow JavaScript', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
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
  const live = page.frameLocator('iframe[title="Your page"]')
  await live.locator('body').evaluate((body) => (body.dataset.same = 'yes'))
  await page.getByRole('button', { name: 'Full page' }).click()
  await expect(page.getByRole('complementary')).toBeHidden()
  await expect.poll(() => live.locator('body').evaluate(() => innerWidth)).toBe(1280)
  await expect.poll(() => live.locator('body').evaluate(() => innerHeight)).toBeLessThan(700)
  await expect(live.locator('body')).toHaveAttribute('data-same', 'yes')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toBeVisible()
})

test('steps through what changed with the arrow keys', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled({
    timeout: 10_000,
  })
  const still = page.frameLocator('main iframe[title="A moment of your page"]')
  await page.keyboard.press('ArrowLeft')
  await expect(still.locator('body')).toContainText('Late banner')
  await page.keyboard.press('ArrowLeft')
  await expect(still.locator('body')).toContainText('Second')
  await expect(still.locator('body')).not.toContainText('Late banner')
  await page.keyboard.press('ArrowRight')
  await expect(still.locator('body')).toContainText('Late banner')
})

test('keeps the keyboard where it was when a button goes away', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: 'Back to live' }).press('Enter')
  await expect(play).toBeFocused()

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
  await address.fill('https://example.com/account')
  await address.press('Enter')
  expect(await address.evaluate((input: HTMLInputElement) => input.validationMessage)).toContain(
    'Only apps on this machine',
  )
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
  // In a field F is a letter, and with Alt an arrow belongs to the browser.
  await address.press('f')
  await address.blur()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByRole('button', { name: 'Full page' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(page.getByRole('button', { name: 'Back to live' })).toBeHidden()
})

test('records the same page again when the browser reloads', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/onboarding')
  await page.getByLabel('Page to look at').press('Enter')
  await page.getByRole('button', { name: 'Full page' }).click()
  await expect(page.getByRole('button', { name: 'Full page' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.reload()
  await expect(page.getByLabel('Page to look at')).toHaveValue('/onboarding')
  await expect(page.getByRole('button', { name: 'Full page' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const live = page.frameLocator('iframe[title="Your page"]')
  await expect(live.getByRole('heading', { name: 'Step 1' })).toBeVisible()
})

test('blames a request that made another one wait, and says what jumped', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByLabel('Page to look at').fill('/queue')
  await page.getByLabel('Page to look at').press('Enter')
  const answer = page.getByRole('complementary', { name: 'Explanation' })
  await expect(answer).toContainText('right after /api/list answered', { timeout: 10_000 })
  await expect(answer).toContainText('“Loading” moved 64 px down')
  await page
    .getByRole('group', { name: 'Show' })
    .getByRole('button', { name: 'Layout shift' })
    .click()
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
})

test('stays still while the page loads again', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  // A page with something to check, because that button must not come and go.
  await page.getByLabel('Page to look at').fill('/queue')
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: /^Delay/ })).toBeEnabled({ timeout: 10_000 })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  await expect(play).toBeEnabled({ timeout: 10_000 })
  const boxes = () =>
    page
      .locator('main > *, [aria-label="Player"], [aria-label="Player"] button')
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
  await page.getByRole('button', { name: 'Full page' }).hover()
  await expect(tooltip).toHaveText('Give the page the whole windowF')
  // Into the user's page, which this document can't see.
  await page.mouse.move(300, 200)
  await expect(tooltip).toBeHidden()
})

test('closes a panel when someone clicks in the page', async ({ page }) => {
  await page.goto(`http://localhost:${port}`)
  await page.getByRole('button', { name: 'Visit as you' }).click()
  const panel = page.getByRole('dialog', { name: 'Who visits?' })
  await expect(panel).toBeVisible()
  await page.mouse.click(100, 200)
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

test('works with a backend on another port', async ({ page, context }) => {
  const own = await context.newPage()
  await own.goto(`http://localhost:${targetPort}/login`)
  await own.getByRole('button', { name: 'Log in' }).click()
  await expect(own.getByRole('heading', { name: 'Hello Ada' })).toBeVisible()

  const writes: string[] = []
  demoApi.on('request', ({ method = '', url = '' }) => {
    if (method !== 'GET') writes.push(url)
  })
  await page.goto(`http://localhost:${port}`)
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
  await page.goto(`http://localhost:${port}`)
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
  await evil.evaluate(
    (url) => fetch(url, { mode: 'no-cors' }),
    `http://localhost:${port}/record?path=/onboarding`,
  )
  await expect(page.getByLabel('Page to look at')).toHaveValue('/account')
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

test('records again when an agent asks for it, with the same row open', async ({
  page,
  request,
}) => {
  const record = `http://localhost:${port}/record`
  expect((await request.get(record)).status()).toBe(409)

  await page.goto(`http://localhost:${port}`)
  const lcp = page.getByRole('button', { name: 'LCP “Demo' })
  await expect(lcp).toBeEnabled({ timeout: 10_000 })
  await lcp.click()
  const again = await (await request.get(record)).text()
  expect(again).toContain('# How / loads')
  expect(again).toContain('The user has this open: LCP “Demo”')
  await expect(lcp).toHaveAttribute('aria-pressed', 'true')

  const other = await (await request.get(`${record}?path=/onboarding`)).text()
  expect(other).toContain('# How /onboarding loads')
  // It came long after the rest, and is in the report all the same.
  expect(other).toContain('LCP “Step 1')
  await expect(page.getByLabel('Page to look at')).toHaveValue('/onboarding')

  await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true }))
  const hidden = await request.get(record)
  expect(hidden.status()).toBe(409)
  expect(await hidden.text()).toContain('hidden')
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
  await expect(page.getByRole('button', { name: 'LCP “Awake”' })).toBeVisible({ timeout: 10_000 })
  for (const server of [own, app]) {
    server.close()
    server.closeAllConnections()
  }
})

test('switches to another app, from the list or by its address', async ({ page, request }) => {
  const other = createHttpServer((_, response) =>
    response.setHeader('content-type', 'text/html').end('<!doctype html><h1>Other app</h1>'),
  )
  const otherPort = await listen(other)
  await page.goto(`http://localhost:${port}`)
  const demoHeading = page.getByRole('button', { name: 'LCP “Demo”' })
  await expect(demoHeading).toBeEnabled({ timeout: 10_000 })

  await page.getByRole('button', { name: `localhost:${targetPort}` }).click()
  const picker = page.getByRole('dialog', { name: 'Which app?' })
  // Both run in this process, so they have the name of this folder.
  await expect(picker.getByRole('button', { name: `${targetPort}` })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(picker.getByRole('button', { name: `${port}` })).toHaveCount(0)
  await picker.getByRole('button', { name: `${otherPort}` }).click()
  await expect(picker).toBeHidden()
  await expect(page.getByRole('button', { name: 'LCP “Other app”' })).toBeEnabled({
    timeout: 10_000,
  })

  // The server remembers it.
  await page.reload()
  await expect(page.getByRole('button', { name: 'LCP “Other app”' })).toBeEnabled({
    timeout: 10_000,
  })
  await page.getByLabel('Page to look at').fill(`localhost:${targetPort}/onboarding`)
  await page.getByLabel('Page to look at').press('Enter')
  await expect(page.getByRole('button', { name: 'LCP “Step 1' })).toBeEnabled({ timeout: 10_000 })

  await page.getByRole('button', { name: `localhost:${targetPort}` }).click()
  await expect(picker.getByLabel('Port')).toBeFocused()
  await picker.getByLabel('Port').fill(`${port}`)
  await picker.getByLabel('Port').press('Enter')
  await expect(picker).toBeVisible()
  // Another website can open this address too, but it can't choose the app.
  const open = await request.get(`http://localhost:${port}/__firstlook/open?port=${otherPort}`)
  expect(open.status()).toBe(403)
  await page.getByRole('button', { name: 'Reload page' }).click()
  await expect(page.getByRole('button', { name: 'LCP “Step 1' })).toBeEnabled({ timeout: 10_000 })
  other.close()
  other.closeAllConnections()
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
  await page.goto(`http://localhost:${port}`)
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
