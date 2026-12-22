import http from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'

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

if (import.meta.main) {
  demo.listen(4500, '127.0.0.1', () => console.log('Demo app on http://localhost:4500'))
}
