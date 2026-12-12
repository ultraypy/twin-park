import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { testBinding, validateBinding } from '../src/telemetry.ts'

const binding = { url: 'demo://power', path: 'data.value', label: '功率', unit: 'kW', interval: 10 }

test('accepts only local paths, HTTP(S) and known demos, with bounded polling', () => {
  for (const url of ['/api/sensors/{id}', 'https://example.org/data?id={id}', 'demo://flow']) {
    assert.equal(validateBinding({ ...binding, url, interval: 0 }), null)
  }
  for (const url of [
    '//example.org',
    '/\\example.org',
    'file:///local',
    'https://user:pass@example.org',
    'demo://unknown',
  ]) {
    assert.ok(validateBinding({ ...binding, url }))
  }
  for (const interval of [1, -5, NaN, 3601, '5']) assert.ok(validateBinding({ ...binding, interval }))
  assert.ok(validateBinding({ ...binding, max: Infinity }))
  assert.ok(validateBinding({ ...binding, path: 'data..value' }))
})

test('sample and remote readings use the same path mapping', async () => {
  for (const url of ['demo://power', 'demo://temperature', 'demo://flow']) {
    const value = await testBinding({ ...binding, url }, 'a')
    assert.ok(Number.isFinite(Number(value)))
  }
  await assert.rejects(testBinding({ ...binding, path: 'data' }, 'a'), /布尔值/)
  await assert.rejects(testBinding({ ...binding, path: 'data.constructor.name' }, 'a'), /未找到/)
})

test('fetches JSON for each model, encodes IDs and reports HTTP and parsing errors', async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/status') return res.end('false')
    if (req.url === '/broken') return res.end('<html>error</html>')
    if (req.url === '/sensor/a%2Fb?name=a%2Fb' && req.method === 'GET') {
      return res.end(JSON.stringify({ data: [{ value: 0 }] }))
    }
    res.writeHead(404).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const read = (url, path = '', signal) => testBinding({ ...binding, url: base + url, path }, 'a/b', signal)
  assert.equal(await read('/sensor/{id}?name={id}', 'data.0.value'), '0')
  assert.equal(await read('/status'), 'false')
  await assert.rejects(read('/broken'), /JSON/)
  await assert.rejects(read('/missing'), /404/)
  const controller = new AbortController()
  const pending = read('/status', '', controller.signal)
  controller.abort()
  await assert.rejects(pending, /取消/)
})
