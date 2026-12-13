"""Run python3 tests/offline.py with Chromium and Playwright. No Firebase project needed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WIDTHS = (320, 360, 375, 390, 412, 768, 1024, 1366, 1440, 1920)
PUBLIC = ('index.html', 'sensi.html', 'transmitir.html', 'live-player.js', 'live-admin.js',
          'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'version.json')


class LocalOnly(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    # Test the static shell in isolation. No remote SDK requests or user data.
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page = context.new_page()
    page.goto(base + 'boot.html')
    page.evaluate("""async () => {
        await caches.open('ap-app-v12');
        await caches.open('unrelated');
        await navigator.serviceWorker.register('./sw.js');
        await navigator.serviceWorker.ready;
    }""")
    page.wait_for_function('!!navigator.serviceWorker.controller', timeout=7000)

    def visit(path, title):
        response = page.goto(base + path, wait_until='domcontentloaded', timeout=12000)
        assert response.ok and page.title().startswith(title), (path, page.title())

    visit('index.html', 'ANALISTA PRO |')
    visit('transmitir.html?camp=demo', 'ANALISTA PRO Live')
    visit('sensi.html?v=12.20.1', 'SENSI LAB')
    # Record document widths for the same viewport sizes on every run.
    sizes = {}
    for width in WIDTHS:
        page.set_viewport_size({'width': width, 'height': 844})
        sizes[width] = page.evaluate('document.documentElement.scrollWidth')
    print(base, 'widths', sizes, flush=True)
    assert all(w == d for w, d in sizes.items()), sizes
    assert page.evaluate("""async () => {
        for (const path of ['version.json?test=1', 'manifest.webmanifest', 'live-player.js?v=12.20.1']) {
            if (!(await fetch(path)).ok) return false;
        }
        return true;
    }""")
    visit('?camp=demo', 'ANALISTA PRO |')
    visit('transmitir.html', 'ANALISTA PRO Live')
    visit('sensi.html', 'SENSI LAB')
    keys = page.evaluate("""async () => {
        const out = {};
        for (const name of await caches.keys()) {
            out[name] = (await (await caches.open(name)).keys()).map(req => req.url);
        }
        return out;
    }""")
    assert 'unrelated' in keys and 'ap-app-v12' not in keys, keys
    urls = [u for v in keys.values() for u in v]
    assert all(u.startswith(base) and '?' not in u and 'version.json' not in u for u in urls), urls
    assert all(base + f in urls for f in ['index.html', 'transmitir.html', 'sensi.html']), urls
    context.set_offline(True)
    visit('', 'ANALISTA PRO |')
    visit('index.html?camp=offline', 'ANALISTA PRO |')
    assert page.evaluate('location.search') == '?camp=offline'
    visit('transmitir.html?camp=offline', 'ANALISTA PRO Live')
    visit('sensi.html?v=12.20.1', 'SENSI LAB')
    assert page.evaluate("""async () => {
        if (!(await fetch('live-player.js?v=12.20.1')).ok) return false;
        try { return !(await fetch('version.json')).ok; } catch { return true; }
    }""")
    context.close()
    print('PASS online/offline routes, cache isolation, metadata and mobile widths')


def main():
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        site = Path(tmp)
        for subdir in ('', 'ANALISTA-PRO.github.io'):
            target = site / subdir
            target.mkdir(exist_ok=True)
            for name in PUBLIC:
                if (ROOT / name).is_file():
                    shutil.copy(ROOT / name, target / name)
            shutil.copytree(ROOT / 'imagens-app', target / 'imagens-app')
            (target / 'boot.html').write_text('<title>Local test</title>')
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(LocalOnly, directory=tmp))
        Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(
            executable_path=shutil.which('chromium'),
            args=['--disable-background-networking', '--no-proxy-server',
                  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
        try:
            base = f'http://127.0.0.1:{server.server_port}/'
            verify(browser, base + 'ANALISTA-PRO.github.io/')
            verify(browser, base)
            manifest = json.loads((ROOT / 'manifest.webmanifest').read_text())
            assert manifest['scope'] == manifest['start_url'] == './'
            assert all((ROOT / icon['src']).is_file() for icon in manifest['icons'])
        finally:
            browser.close()
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
