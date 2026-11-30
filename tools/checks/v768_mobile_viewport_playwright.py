#!/usr/bin/env python3
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
css = '\n'.join((root / rel).read_text(encoding='utf-8') for rel in [
    'public/styles/app.css',
    'public/styles/deferred-ui.css',
    'public/styles/library-core.css',
    'public/styles/library-page.css',
])
fragments = {
    'library': (root / 'public/fragments/library-shell.html').read_text(encoding='utf-8'),
    'app': (root / 'public/fragments/app-shell.html').read_text(encoding='utf-8'),
    'deferred': (root / 'public/fragments/deferred-ui.html').read_text(encoding='utf-8'),
}
viewports = [(360, 800), (390, 844)]
results = []

BASE_STYLE = '''
html,body{margin:0;min-height:100%;max-width:100%;}
body{min-height:100dvh;}
.fixture-stage{padding:8px;box-sizing:border-box;max-width:100vw;overflow:hidden;}
#fixture-library{display:grid;gap:8px;}
#fixture-reader{min-height:160px;}
#fixture-settings{padding:8px;}
'''

def load_mode(page, mode):
    page.set_content(f'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>{css}\n{BASE_STYLE}</style></head><body><div class="fixture-stage"><section id="fixture-library"></section><section id="fixture-reader"></section><section id="fixture-settings"></section></div></body></html>')
    page.evaluate('''({mode, fragments}) => {
      const parse = text => new DOMParser().parseFromString(text, 'text/html');
      const lib = parse(fragments.library);
      const app = parse(fragments.app);
      const deferred = parse(fragments.deferred);
      document.body.dataset.clientProfile = mode === 'reader' ? 'mobile' : 'library';
      if (mode === 'reader') document.body.classList.add('reader-mobile');
      if (mode === 'library') document.body.classList.add('library-shelf-mode');
      if (mode === 'library') {
        const target = document.getElementById('fixture-library');
        for (const selector of ['#library-view-tabs','#library-scope-tabs','#library-filter-popover','#library-active-filters']) {
          const node = lib.querySelector(selector);
          if (node) target.append(document.importNode(node, true));
        }
        const details = target.querySelector('#library-filter-popover');
        if (details) details.open = true;
        const clear = target.querySelector('#library-filter-clear'); if (clear) clear.disabled = false;
        const optionHost = target.querySelector('#library-filter-author-options');
        if (optionHost) optionHost.innerHTML = '<button class="library-filter-option" type="button"><span>긴 작가 필터 항목</span><span class="library-filter-option-count">12</span></button>';
        const active = target.querySelector('#library-active-filters');
        if (active) { active.hidden = false; active.innerHTML = '<button class="library-active-filter-chip" type="button">작가 · 홍길동 ×</button>'; }
        const more = target.querySelector('#library-author-load-more'); if (more) more.hidden = false;
      } else if (mode === 'reader') {
        const target = document.getElementById('fixture-reader');
        const toolbar = app.querySelector('#toolbar');
        if (toolbar) target.append(document.importNode(toolbar, true));
        const nav = app.querySelector('#nav-bar');
        if (nav) {
          const clone = document.importNode(nav, true);
          clone.classList.remove('is-hidden');
          clone.setAttribute('aria-hidden','false');
          target.append(clone);
        }
      } else if (mode === 'settings') {
        const bar = deferred.querySelector('#settings-pending-sync-bar');
        if (bar) {
          const clone = document.importNode(bar, true);
          clone.dataset.state = 'pending';
          const retry = clone.querySelector('#settings-pending-sync-retry');
          if (retry) { retry.hidden = false; retry.disabled = false; }
          const summary = clone.querySelector('#settings-pending-sync-summary');
          if (summary) summary.textContent = '3개 변경사항이 이 기기에 보관되어 있습니다 · 방금.';
          document.getElementById('fixture-settings').append(clone);
        }
      } else if (mode === 'device') {
        document.querySelector('.fixture-stage')?.remove();
        const overlay = deferred.querySelector('#device-management-overlay');
        const modal = deferred.querySelector('#device-management-modal');
        if (overlay) { const o=document.importNode(overlay,true); o.classList.add('open'); document.body.append(o); }
        if (modal) {
          const m=document.importNode(modal,true); m.classList.add('open');
          const row=m.querySelector('#sync-pending-preferences'); if(row) row.dataset.state='pending';
          const retry=m.querySelector('#sync-pending-retry'); if(retry){retry.hidden=false;retry.disabled=false;}
          const summary=m.querySelector('#sync-pending-preferences-summary'); if(summary) summary.textContent='3개 공유 설정 변경이 이 기기에 안전하게 보관되어 있습니다 · 방금. 네트워크가 복구되면 자동 재시도됩니다.';
          document.body.append(m);
        }
      }
    }''', {'mode': mode, 'fragments': fragments})

def rect(page, selector):
    return page.locator(selector).first.bounding_box()

def assert_in_viewport(box, width, height, name):
    assert box, f'{name}: missing box'
    assert box['x'] >= -0.5, f'{name}: left overflow {box}'
    assert box['x'] + box['width'] <= width + 0.5, f'{name}: right overflow {box} viewport={width}'
    assert box['y'] >= -0.5, f'{name}: top overflow {box}'
    assert box['y'] + box['height'] <= height + 0.5, f'{name}: bottom overflow {box} viewport={height}'

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    try:
        for width, height in viewports:
            context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
            page = context.new_page()

            load_mode(page, 'library')
            tab_heights = page.locator('.library-view-tab, .library-scope-tab').evaluate_all("els => els.map(e => e.getBoundingClientRect().height)")
            assert tab_heights and min(tab_heights) >= 44, f'library tab target below 44px: {tab_heights}'
            filter_heights = page.locator('.library-filter-panel-header button,.library-filter-option,.library-active-filter-chip,#library-tag-min-count,.library-density-select,.library-facet-load-more').evaluate_all("els => els.filter(e => !e.hidden && getComputedStyle(e).display !== 'none').map(e => ({id:e.id||e.className,h:e.getBoundingClientRect().height}))")
            assert filter_heights and min(x['h'] for x in filter_heights) >= 44, f'library filter target below 44px: {filter_heights}'
            panel = rect(page, '.library-filter-panel')
            assert_in_viewport(panel, width, height, 'library filter panel')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'library horizontal overflow'

            load_mode(page, 'reader')
            control_heights = page.locator('#prev-btn,#next-btn,#nav-info').evaluate_all("els => els.map(e => e.getBoundingClientRect().height)")
            assert control_heights and min(control_heights) >= 44, f'reader nav target below 44px: {control_heights}'
            toolbar_targets = page.locator('#toolbar .tbtn').evaluate_all("els => els.filter(e => getComputedStyle(e).display !== 'none').map(e => ({id:e.id,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,x:e.getBoundingClientRect().x,right:e.getBoundingClientRect().right}))")
            assert toolbar_targets and min(x['h'] for x in toolbar_targets) >= 44, f'reader top toolbar target below 44px: {toolbar_targets}'
            toolbar_box = rect(page, '#toolbar .toolbar-bar')
            assert toolbar_box and toolbar_box['width'] <= width + 0.5, f'reader toolbar wider than viewport: {toolbar_box}'
            assert max(x['right'] for x in toolbar_targets) <= width + 0.5, f'reader toolbar button overflow: {toolbar_targets}'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'reader horizontal overflow'

            load_mode(page, 'settings')
            retry = rect(page, '#settings-pending-sync-retry')
            assert retry and retry['height'] >= 44, f'settings retry target below 44px: {retry}'
            assert retry['width'] <= width + 0.5, f'settings retry overflow: {retry}'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'settings pending bar horizontal overflow'

            load_mode(page, 'device')
            modal = rect(page, '#device-management-modal')
            assert_in_viewport(modal, width, height, 'device modal')
            retry2 = rect(page, '#sync-pending-retry')
            assert retry2 and retry2['height'] >= 44, f'device retry target below 44px: {retry2}'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'device modal horizontal overflow'
            body_info = page.locator('.settings-submodal-body').evaluate('el => ({clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,overflow:getComputedStyle(el).overflowY})')
            assert body_info['overflow'] in ('auto','scroll'), f'device modal body must remain scrollable: {body_info}'

            results.append({
                'viewport': f'{width}x{height}',
                'libraryMinTarget': min(tab_heights),
                'libraryFilterMinTarget': min(x['h'] for x in filter_heights),
                'readerMinTarget': min(control_heights),
                'readerTopMinTarget': min(x['h'] for x in toolbar_targets),
                'settingsRetryHeight': retry['height'],
                'deviceRetryHeight': retry2['height'],
                'deviceModal': modal,
                'deviceBody': body_info,
            })
            context.close()
    finally:
        browser.close()

print(json.dumps({'pass':'v768-mobile-viewport-playwright-pass','browser':'/usr/bin/chromium','rendering':'offline-source-injection','viewports':results}, ensure_ascii=False))
