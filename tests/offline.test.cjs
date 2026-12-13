const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const root = 'https://example.invalid/ANALISTA-PRO.github.io/';

function worker() {
  const events = {}, data = new Map(), removed = [];
  const cache = {
    async addAll(urls) {
      for (const url of urls) {
        assert.ok(url.startsWith(root));
        assert.ok(fs.existsSync(url.slice(root.length)));
        data.set(url, 'original');
      }
    },
    async put(key, body) { data.set(key, body); }
  };
  const context = {
    URL, self: {
      location: {href: root + 'sw.js'}, clients: {claim() {}}, skipWaiting() {},
      addEventListener(type, handler) { events[type] = handler; }
    },
    caches: {
      open: async () => cache,
      keys: async () => ['ap-app-v12', 'other-cache'],
      delete: key => removed.push(key),
      match: async key => data.get(key)
    },
    fetch: async req => ({
      ok: true, type: 'basic', headers: new Headers({'content-type': 'text/html'}),
      clone: () => req.url
    })
  };
  vm.runInNewContext(fs.readFileSync('sw.js', 'utf8'), context);
  async function fire(type, path = '', opts = {}) {
    const tasks = [];
    let response;
    events[type]({
      request: {url: new URL(path, root).href, method: 'GET', mode: 'navigate', ...opts},
      waitUntil(p) { tasks.push(p); }, respondWith(p) { response = p; }
    });
    const result = await response;
    await Promise.all(tasks);
    return result;
  }
  return {context, data, removed, fire};
}

test('Manifesto e ícones válidos no subdiretório do GitHub Pages', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest'));
  assert.equal(new URL(manifest.start_url, root).href, root);
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    const png = fs.readFileSync(icon.src);
    assert.equal(icon.sizes, png.readUInt32BE(16) + 'x' + png.readUInt32BE(20));
  }
});
test('Cache da página inicial ignora outras páginas e dados dinâmicos', async () => {
  const {data, fire, removed} = worker();
  await fire('install');
  await fire('activate');
  assert.deepEqual(removed, ['ap-app-v12']);
  for (const path of ['transmitir.html', 'sensi.html', '404.html', '../','https://other.invalid/']) {
    assert.equal(await fire('fetch', path), undefined);
  }
  for (const path of ['version.json','other.json','https://firestore.googleapis.com/v1/test']) {
    assert.equal(await fire('fetch', path, {mode:'cors'}), undefined);
  }
  assert.equal(data.get(root + 'index.html'), 'original');
});
test('Links com dados privados não sobrescrevem a página disponível offline', async () => {
  const {context, data, fire} = worker();
  await fire('fetch', './');
  await fire('fetch', '?camp=pc-teste');
  assert.deepEqual([...data], [[root + 'index.html', root]]);
  context.fetch = async () => { throw Error('offline'); };
  assert.equal(await fire('fetch','index.html'), root);
  assert.equal(await fire('fetch','transmitir.html'), undefined);
});
