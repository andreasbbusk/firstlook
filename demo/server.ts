import http from 'node:http'
import { text } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import { gzipSync } from 'node:zlib'

/** Its data comes from `demoApi`, a server of its own on another port. */
const dashboard = `<!doctype html>
<html lang="en">
  <head><title>Dashboard</title></head>
  <body>
    <h1>Dashboard</h1>
    <p id="me">Loading you</p>
    <p id="orders">Loading orders</p>
    <button>Save</button>
    <script>
      const api = 'http://localhost:' + (new URLSearchParams(location.search).get('api') ?? 4501)
      const show = (id) => (text) => { document.getElementById(id).textContent = text }
      fetch(new Request(api + '/me', { credentials: 'include' })).then((r) => r.text()).then(show('me'), show('me'))
      const orders = new XMLHttpRequest()
      orders.open('GET', api + '/old-orders')
      orders.withCredentials = true
      orders.onload = () => show('orders')(orders.responseText)
      orders.send()
      document.querySelector('button').onclick = ({ target }) => {
        navigator.sendBeacon(api + '/save')
        fetch(api + '/save', { method: 'POST', body: 'x' }).then((r) => { target.textContent = r.status })
      }
    </script>
  </body>
</html>`

/** The shell is in the HTML, but the tool needs session storage, so only the browser can add it. */
const onboarding = `<!doctype html>
<html lang="en">
  <head><title>Onboarding</title></head>
  <body>
    <header>Welcome</header>
    <main id="tool"></main>
    <script>
      setTimeout(() => {
        const step = sessionStorage.getItem('onboarding-step') ?? '1'
        const heading = document.createElement('h1')
        heading.textContent = 'Step ' + step + ': tell us about your home'
        document.getElementById('tool').append(heading)
      }, 800)
    </script>
  </body>
</html>`

/** The messages wait for a list they don't need, and then push the text below them away. */
const queue = `<!doctype html>
<html lang="en">
  <head>
    <title>Queue</title>
    <style>body { margin: 0; padding: 24px }</style>
  </head>
  <body>
    <div id="messages"></div>
    <p>Loading</p>
    <script>
      const get = (url) => fetch(url).then((r) => r.json())
      get('/api/list').then(() => get('/api/messages?user=Ada')).then((count) => {
        const heading = document.createElement('h1')
        heading.textContent = 'You have ' + count + ' new messages today'
        document.getElementById('messages').append(heading)
      })
    </script>
  </body>
</html>`

/** One second of each way a page can move, all starting 300 ms after it loads. */
const moving = `<!doctype html>
<html lang="en">
  <head>
    <title>Moving</title>
    <style>
      p { opacity: 0 }
      #transition { transition: opacity 1s linear }
      .in #transition { opacity: 1 }
      .in #keyframes { animation: show 1s linear forwards }
      @keyframes show { to { opacity: 1 } }
    </style>
  </head>
  <body>
    <h1>Moving</h1>
    <p id="transition">Transition</p>
    <p id="keyframes">Keyframes</p>
    <p id="script">Script</p>
    <p id="frames">Frames</p>
    <script>
      setTimeout(() => {
        document.body.className = 'in'
        document.getElementById('script').animate({ opacity: [0, 1] }, { duration: 1000, fill: 'forwards' })
        const start = performance.now()
        requestAnimationFrame(function step(now) {
          const done = Math.min(1, Math.max(0, now - start) / 1000)
          document.getElementById('frames').style.opacity = done
          if (done < 1) requestAnimationFrame(step)
        })
      }, 300)
      setTimeout(() => document.body.appendChild(document.createElement('div')).append('The end'), 1500)
    </script>
  </body>
</html>`

/** A clock and a request that both go on forever, and one thing that really loads. */
const restless = `<!doctype html>
<html lang="en">
  <head><title>Restless</title></head>
  <body>
    <h1>Restless</h1>
    <p id="clock">0</p>
    <script>
      let count = 0
      setInterval(() => { document.getElementById('clock').textContent = ++count }, 50)
      setInterval(() => fetch('/api/user').then((r) => r.json()), 300)
      setTimeout(() => document.body.appendChild(document.createElement('div')).append('The end'), 1000)
    </script>
  </body>
</html>`

/** Reads and changes that all travel as POST, so only what they say tells them apart. */
const posting = `<!doctype html>
<html lang="en">
  <head><title>Posting</title></head>
  <body>
    <h1>Posting</h1>
    <p id="user">Loading user</p>
    <p id="savings">Loading savings</p>
    <p id="saved">Loading saved</p>
    <script>
      const post = (address, body, id) =>
        fetch(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
          .then((r) => r.ok ? r.text() : 'Blocked')
          .then((text) => { document.getElementById(id).textContent = text })
      post('/graphql', { query: 'query GetUser { user { name } }' }, 'user')
      post('/graphql', { query: 'mutation Save { save }' }, 'saved')
      post('/api/savings', { amount: 1 }, 'savings')
    </script>
  </body>
</html>`

/** Like many logins, each one works once: using it gives a new one. */
let renewals = 0

/** A page without a framework: a request that needs another one first, a slow one, and a late banner that moves the layout. */
export const demo = http.createServer(async (request, response) => {
  if (request.url === '/api/user') {
    await wait(80)
    return response.setHeader('content-type', 'application/json').end('{"name":"Ada"}')
  }
  if (request.url === '/api/messages?user=Ada') {
    await wait(60)
    return response.setHeader('content-type', 'application/json').end('3')
  }
  if (request.url === '/api/list') {
    await wait(600)
    return response.setHeader('content-type', 'application/json').end('["First","Second"]')
  }
  if (request.url === '/moving') {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(moving)
  }
  if (request.url === '/elsewhere') {
    return response.writeHead(302, { location: 'http://127.0.0.1:1/login?to=secret' }).end()
  }
  if (request.url === '/compressed') {
    return response
      .writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' })
      .end(gzipSync('<!doctype html><h1>Compressed</h1>'))
  }
  if (request.url === '/streaming') {
    response.setHeader('content-type', 'text/html; charset=utf-8')
    response.write(
      '<!doctype html><title>Streaming</title><h1>Shop</h1><div id="slot">Loading</div>',
    )
    await wait(600)
    // As React does it: the late part comes hidden, and a script puts it in its place.
    return response.end(
      '<div hidden id="late"><p>Everything we sell, from the server</p></div><script>slot.replaceChildren(...late.childNodes)</script>',
    )
  }
  if (request.url === '/restless') {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(restless)
  }
  if (request.url === '/posting') {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(posting)
  }
  if (request.url === '/graphql' || request.url === '/api/savings') {
    return response.end(`Answer to ${await text(request)}`)
  }
  if (request.url === '/renewing') {
    const login = /\brenew=(-?\d+)/.exec(request.headers.cookie ?? '')?.[1]
    if (login === String(renewals)) renewals++
    else if (login) renewals = -1
    const title = renewals < 0 ? 'Logged out' : `Renewed ${renewals} times`
    return response
      .setHeader('content-type', 'text/html; charset=utf-8')

      .setHeader('set-cookie', `renew=${renewals}; HttpOnly; SameSite=Lax; Path=/`)
      .end(`<!doctype html><h1>${title}</h1>`)
  }
  if (request.url === '/login') {
    // Any POST will do: this only shows how firstlook uses a login from the app's own tab.
    if (request.method === 'POST') {
      return response
        .writeHead(303, {
          location: '/account',
          'set-cookie': ['session=ada; HttpOnly; SameSite=Lax; Path=/', 'theme=dark; Path=/'],
        })
        .end()
    }
    return response
      .setHeader('content-type', 'text/html; charset=utf-8')
      .end('<!doctype html><h1>Log in</h1><form method="post"><button>Log in</button></form>')
  }
  if (request.url === '/account') {
    if (!request.headers.cookie?.includes('session=ada')) {
      return response.writeHead(303, { location: '/login' }).end()
    }
    return response
      .setHeader('content-type', 'text/html; charset=utf-8')
      .end(
        '<!doctype html><h1>Hello Ada</h1><p id="theme"></p><script>document.getElementById("theme").textContent = document.cookie</script>',
      )
  }
  if (request.url?.startsWith('/dashboard')) {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(dashboard)
  }
  if (request.url === '/queue') {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(queue)
  }
  if (request.url === '/onboarding') {
    return response.setHeader('content-type', 'text/html; charset=utf-8').end(onboarding)
  }
  if (request.url !== '/') return response.writeHead(404).end()
  response.setHeader('content-type', 'text/html; charset=utf-8')
  response.setHeader('x-frame-options', 'DENY')
  response.end(`<!doctype html>
<html lang="en">
  <head><title>Demo</title></head>
  <body>
    <h1>Demo</h1>
    <p id="user">Loading user</p>
    <p id="messages"></p>
    <ul id="list"><li>Loading list</li></ul>
    <button onclick="fetch('/api/save', { method: 'POST' }).then((r) => (this.textContent = r.status))">Save</button>
    <script>
      const user = document.getElementById('user')
      const list = document.getElementById('list')
      fetch('/api/user').then((r) => r.json()).then(({ name }) => {
        user.textContent = name
        fetch('/api/messages?user=' + name).then((r) => r.json()).then((count) => {
          document.getElementById('messages').textContent = count + ' new messages'
        })
      })
      fetch('/api/list').then((r) => r.json()).then((items) => {
        list.replaceChildren(...items.map((text) => Object.assign(document.createElement('li'), { textContent: text })))
      })
      setTimeout(() => {
        const banner = Object.assign(document.createElement('div'), { id: 'banner', textContent: 'Late banner' })
        banner.style.height = '120px'
        document.body.prepend(banner)
      }, 900)
    </script>
  </body>
</html>`)
})

/** A separate backend, which only answers pages on `localhost` and wants a login. */
export const demoApi = http.createServer(async (request, response) => {
  const { origin = '', cookie = '' } = request.headers
  if (/^http:\/\/localhost:\d+$/.test(origin) && request.url !== '/private') {
    response.setHeader('access-control-allow-origin', origin)
    response.setHeader('access-control-allow-credentials', 'true')
  }
  const isLoggedIn = cookie.includes('session=ada')
  if (request.url === '/old-orders') {
    return response.writeHead(302, { location: '/orders' }).end()
  }
  await wait(100)
  if (request.url === '/orders') return response.end(isLoggedIn ? '3 orders' : 'No orders')
  if (request.url === '/me') return response.end(isLoggedIn ? 'Hello Ada' : 'Hello stranger')
  response.end('Something else')
})

if (import.meta.main) {
  demoApi.listen(4501, '127.0.0.1')
  demo.listen(4500, '127.0.0.1', () => console.log('Demo app on http://localhost:4500'))
}
