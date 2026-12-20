'use strict';

// A deterministic saved-record UI fixture, not a recorded or simulated campaign win.
// The observer and fixture badge exist only in this local server's intercepted HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { chromium, webkit } = require('playwright');

const root = path.resolve(process.env.RUN_FINISH_REVIEW_DIST || path.join(__dirname, '../dist'));
const output = path.resolve(process.env.RUN_FINISH_BROWSER_OUTPUT || 'run-finish-browser-review');
const requestedEngines = process.env.RUN_FINISH_BROWSER_ENGINES ?? process.env.BROWSER_ENGINES ?? 'chromium,webkit';
const viewports = [
  { name: 'phone', size: { width: 390, height: 844 }, dpr: 3 },
  { name: 'compact', size: { width: 320, height: 568 }, dpr: 1 },
  { name: 'landscape', size: { width: 844, height: 390 }, dpr: 3 },
  { name: 'desktop', size: { width: 1280, height: 900 }, dpr: 1 },
];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const results = [];
let current = null, server, build;

function fixtureObserver() {
  var state = { retries: 0, menus: 0, body: null };
  function drawFixtureScene(canvas, bouquet, record, groundLimit) {
    var context = canvas.getContext('2d'), original = context.drawImage;
    var sprite = record && window.MaxNativeArt.playerImage(record.skinId, 'main');
    context.drawImage = function () {
      var args = Array.prototype.slice.call(arguments);
      if (sprite && args[0] === sprite && args.length === 9) {
        var r = canvas.getBoundingClientRect(), m = context.getTransform(), sx = r.width / canvas.width, sy = r.height / canvas.height;
        state.body = {
          source: { width: args[3], height: args[4] }, native: { x: args[5], y: args[6], width: args[7], height: args[8] },
          transform: { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f },
          box: { x: r.left + args[5] * sx, y: r.top + args[6] * sy, right: r.left + (args[5] + args[7]) * sx, bottom: r.top + (args[6] + args[8]) * sy, width: args[7] * sx, height: args[8] * sy }
        };
      }
      return original.apply(context, args);
    };
    try { drawResultScene(canvas, bouquet, record, groundLimit); }
    finally { context.drawImage = original; }
  }
  var label = document.createElement('div');
  label.textContent = 'SAVED RUN FIXTURE · UI CHECK';
  label.setAttribute('data-run-finish-fixture', 'true');
  label.style.cssText = 'position:fixed;z-index:1000;left:6px;top:4px;padding:2px 4px;background:#101713;color:#c6d2ba;font:9px/1.4 monospace;pointer-events:none';
  document.body.appendChild(label);
  window.__runFinishReview = {
    state: function () { return { retries: state.retries, menus: state.menus, active: runActive, fixtureOnly: true }; },
    body: function () { return state.body; },
    ready: function () { return resultAssetsReady(); },
    show: async function (kind) {
      var legacy = kind === 'legacy', won = kind === 'victory';
      var input = {
        id: 'run-finish-ui-fixture-' + kind, name: 'Deterministic saved-run fixture',
        mode: 'garden', classId: kind === 'polge' ? 'polge' : legacy ? 'mech' : 'runner', skinId: kind === 'polge' ? 'polge' : legacy ? 'tide' : 'moss-pink',
        world: legacy ? 4 : won ? 20 : 7, wave: legacy ? 0 : 2, seconds: legacy ? 45 : won ? 1225.4 : 125.4, won: won,
        plants: [
          { id: 1, kind: 0, seed: 17, growth: 1.5, stalk: false },
          { id: 2, kind: 4, seed: 37, growth: 2.1, stalk: false },
          { id: 3, kind: 7, seed: 59, growth: 1.8, stalk: true },
          { id: 4, kind: 2, seed: 83, growth: .65, stalk: false }
        ]
      };
      if (!legacy) input.runInfo = {
        difficulty: 'hard', level: 16, skills: { secondary: 'snap', special: 'quake' },
        boons: { needle: 2, fletching: 1, tailwind: 2, crosswind: 1, updraft: 1, growth: 2, water: 1, regen: 1, tender: 2, spread: 1, shield: 1, bark: 2, mulch: 1, magnet: 1, luck: 1, slow: 1, cadence: 2, dash: 1, stride: 2, spring: 2, dew: 1, bounty: 1, bramble: 1, evergreen: 1 },
        traits: { feathers: 3, embers: 2, dew: 4 }
      };
      if (window.MaxNativeArt && window.MaxNativeArt.ready) await window.MaxNativeArt.ready(input.skinId);
      var saved = window.MaxRunRecords.save(input);
      if (!saved.persisted) throw Error('Saved-record fixture did not persist');
      // The visible build must come from the record, never the mutable live selection.
      if (input.runInfo) { input.runInfo.skills.special = 'base'; input.runInfo.boons.needle = 3; input.runInfo.traits.feathers = 99; }
      window.MaxRunResults.show({
        recordId: saved.record.id, drawPlant: drawResultPlant, drawScene: drawFixtureScene,
        onRetry: function () { state.retries++; }, onMenu: function () { state.menus++; }
      });
      return { id: saved.record.id, fixture: kind, record: saved.record, active: runActive };
    }
  };
}

function interceptedIndex(source) {
  let inserted = false;
  const html = source.toString().replace('src="game-menu.js"', 'src="game-menu-review.js"').replace(/(<script>)([\s\S]*?)(<\/script>)/, (match, open, code, close) => {
    if (!/\}\)\(\);\s*$/.test(code)) throw Error('The built game observer insertion point changed');
    inserted = true;
    return open + code.replace(/\}\)\(\);\s*$/, '(' + fixtureObserver.toString() + ')();\n})();') + close;
  });
  assert.ok(inserted, 'the local fixture observer was inserted into the real built game');
  return html;
}

function startServer() {
  server = http.createServer((req, res) => {
    try {
      const requested = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(root, '.' + (requested.endsWith('/') ? requested + 'index.html' : requested));
      if (!file.startsWith(root + path.sep)) throw Error('Outside build');
      const source = fs.readFileSync(file);
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(file === path.join(root, 'index.html') ? interceptedIndex(source) : source);
    } catch (error) { res.writeHead(404); res.end(String(error.message)); }
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
}

async function measure(page) {
  return page.evaluate(() => {
    var box = function (node) { var r = node.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
    var panel = document.querySelector('#runResults'), disclosure = panel.querySelector('.run-results-build'), content = panel.querySelector('.run-results-build-content'), collection = panel.querySelector('.run-results-collection');
    var targets = ['.run-results-inspect', '.run-results-retry', '.run-results-records'].map(function (selector) {
      var node = panel.querySelector(selector), r = box(node), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { selector: selector, box: r, reachable: hit === node || node.contains(hit), hidden: !node.getClientRects().length };
    });
    return {
      viewport: { width: innerWidth, height: innerHeight }, portrait: document.querySelector('.run-results-scene').height > document.querySelector('.run-results-scene').width,
      panel: box(panel), identity: box(panel.querySelector('.run-results-identity')), footer: box(panel.querySelector('.run-results-footer')), actor: window.__runFinishReview.body(),
      horizontalOverflow: panel.scrollWidth > panel.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1,
      collection: { hidden: collection.hidden, box: box(collection), clientWidth: collection.clientWidth, scrollWidth: collection.scrollWidth, clientHeight: collection.clientHeight, scrollHeight: collection.scrollHeight, scrollTop: collection.scrollTop },
      build: { open: disclosure.open, visible: !!disclosure.getClientRects().length, clientWidth: content.clientWidth, scrollWidth: content.scrollWidth, position: getComputedStyle(content).position, overflowY: getComputedStyle(content).overflowY },
      identityText: panel.querySelector('.run-results-identity').textContent,
      frontBuildDetails: !!panel.querySelector('.run-results-header .run-results-build, .run-results-header .run-results-identity'),
      pixelLabels: Array.from(panel.querySelectorAll('.run-results-identity, .run-results-build summary, .run-results-build-content h2, .run-results-build-content p, .run-results-build-content li'), function (node) {
        var canvas = node.querySelector('.pixel-label'), copy = node.querySelector('.pixel-copy');
        return { text: copy && copy.textContent, ready: node.classList.contains('pixel-ready'), copyClipped: copy && getComputedStyle(copy).clipPath === 'inset(50%)', width: canvas && canvas.width, height: canvas && canvas.height, scaleX: canvas && parseFloat(canvas.style.width) * devicePixelRatio / canvas.width, scaleY: canvas && parseFloat(canvas.style.height) * devicePixelRatio / canvas.height, rendering: canvas && getComputedStyle(canvas).imageRendering };
      }),
      equipped: Array.from(panel.querySelectorAll('.run-results-equipped li'), function (node) { return node.textContent; }),
      boons: Array.from(panel.querySelectorAll('.run-results-boons li'), function (node) { return node.textContent; }),
      targets: targets
    };
  });
}

function fitsViewport(box, viewport, message) {
  assert.ok(box.width > 0 && box.height > 0 && box.x >= -.5 && box.y >= -.5 && box.right <= viewport.width + .5 && box.bottom <= viewport.height + .5, message + ': ' + JSON.stringify({ box, viewport }));
}

function nativeBodyVisible(layout, message) {
  assert.ok(layout.actor, message + ': the actual native player image was drawn');
  assert.equal(layout.actor.native.width, layout.actor.source.width);
  assert.equal(layout.actor.native.height, layout.actor.source.height);
  assert.ok(Object.values(layout.actor.native).every(Number.isInteger), message + ': native player destinations stay on integer pixels');
  assert.deepEqual(layout.actor.transform, { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, message + ': artwork is not rescaled within the native canvas');
  fitsViewport(layout.actor.box, layout.viewport, message + ': complete player frame');
  if (layout.portrait) assert.ok(layout.actor.box.bottom <= layout.footer.y + .5, message + ': the portrait footer cannot cover the player ' + JSON.stringify({ actor: layout.actor.box, footer: layout.footer }));
}

async function checkCase(browser, base, engine, test) {
  const page = await browser.newPage({ viewport: test.size, deviceScaleFactor: test.dpr, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__runFinishReview && !!window.MaxRunResults);
    const fixture = await page.evaluate(() => window.__runFinishReview.show('progress'));
    assert.equal(fixture.active, false, 'saved-record UI fixture never starts or joins a campaign');
    await page.waitForFunction(() => window.__runFinishReview.ready() && document.querySelector('#runResultsTitle').classList.contains('pixel-ready'));
    assert.equal(await page.locator('[data-run-finish-fixture]').textContent(), 'SAVED RUN FIXTURE · UI CHECK');
    const closed = await measure(page);
    assert.equal(closed.identityText, 'Rattus norvegicus · Hard · Garden 7 · 2:05');
    assert.deepEqual(closed.equipped, ['Secondary · Snapkick', 'Special · Earthshaker']);
    assert.ok(closed.boons.includes('Heavy boots ×2') && !closed.boons.includes('Heavy boots ×3'), 'the result retains captured ranks after the live object changes');
    assert.equal(await page.locator('#runResultsTitle .pixel-copy').textContent(), 'GAME OVER');
    assert.equal(closed.horizontalOverflow, false, 'closed result has no horizontal overflow');
    assert.equal(closed.collection.hidden, true, 'details stay inside the existing plant inspector');
    assert.equal(closed.build.visible, false, 'there is no extra front-screen build control');
    assert.equal(closed.frontBuildDetails, false);
    nativeBodyVisible(closed, 'saved record');
    for (const target of closed.targets) { assert.equal(target.hidden, false); fitsViewport(target.box, closed.viewport, target.selector); assert.ok(target.reachable, target.selector + ' receives input'); }
    await page.screenshot({ path: path.join(output, engine + '-' + test.name + '-saved-run.png') });

    const toggle = page.locator('.run-results-build>summary');
    await page.getByRole('button', { name: 'View every plant', exact: true }).tap();
    await page.waitForFunction(() => !document.querySelector('.run-results-collection').hidden);
    fitsViewport((await measure(page)).identity, closed.viewport, 'identity fits inside inspector');
    await toggle.tap();
    await page.waitForFunction(() => document.querySelector('.run-results-build').open && document.querySelector('.run-results-build summary .pixel-copy').textContent === 'BUILD -');
    const opened = await measure(page);
    assert.equal(opened.horizontalOverflow, false);
    assert.ok(opened.build.scrollWidth <= opened.build.clientWidth + 1, 'build has no horizontal overflow');
    fitsViewport(opened.collection.box, opened.viewport, 'existing inspector fits');
    assert.equal(opened.build.position, 'static', 'no additional floating card');
    assert.equal(opened.build.overflowY, 'visible', 'no nested build scroller');
    for (const label of opened.pixelLabels) {
      assert.equal(label.ready, true, label.text + ' uses the native font');
      assert.equal(label.copyClipped, true, label.text + ' has no visible system-font duplicate');
      assert.equal(label.rendering, 'pixelated');
      assert.ok(Number.isInteger(label.scaleX) && label.scaleX === label.scaleY && label.scaleX >= 1, label.text + ' uses square integer physical pixels');
    }
    assert.equal(opened.pixelLabels.find(label => label.text === 'BUILD -').height, 7, 'one native line for the disclosure');
    assert.ok(opened.collection.scrollHeight > opened.collection.clientHeight, 'the existing inspector contains long builds');
    await page.screenshot({ path: path.join(output, engine + '-' + test.name + '-build.png') });
    await page.locator('.run-results-collection').hover();
    await page.mouse.wheel(0, 1000);
    await page.waitForFunction(() => document.querySelector('.run-results-collection').scrollTop > 0);
    const scrolled = await measure(page);
    assert.ok(scrolled.collection.scrollTop > 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.run-results-build').evaluate(node => node.open), false);
    assert.equal(await toggle.evaluate(node => node === document.activeElement), true, 'Escape restores focus to disclosure');
    assert.equal(await page.evaluate(() => window.MaxRunResults.isOpen()), true, 'Escape closes build before leaving the result');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.run-results-build').open);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.run-results-collection').evaluate(node => node.hidden), true);

    await page.getByRole('button', { name: 'Play again', exact: true }).tap();
    assert.deepEqual(await page.evaluate(() => window.__runFinishReview.state()), { retries: 1, menus: 0, active: false, fixtureOnly: true });
    assert.equal(await page.evaluate(() => window.MaxRunResults.isOpen()), false);

    await page.evaluate(() => window.__runFinishReview.show('legacy'));
    assert.equal(await page.locator('.run-results-identity').textContent(), 'Max · Garden 4 · 0:45');
    assert.equal(await page.locator('.run-results-build').evaluate(node => node.hidden), true, 'legacy records never infer build, kit, difficulty or level');
    assert.equal(await page.locator('.run-results-build-content').textContent(), '');
    const legacy = await measure(page); nativeBodyVisible(legacy, 'legacy record');
    await page.evaluate(() => window.__runFinishReview.show('victory'));
    await page.waitForFunction(() => document.querySelector('#runResultsTitle').classList.contains('pixel-ready'));
    assert.equal(await page.locator('#runResultsTitle .pixel-copy').textContent(), 'CROWN DEFEATED');
    assert.equal(await page.locator('.run-results-identity').textContent(), 'Rattus norvegicus · Hard · Garden 20 · 20:25');
    const victory = await measure(page);
    assert.equal(victory.collection.hidden, true, 'winning result retains the same minimal front screen');
    nativeBodyVisible(victory, 'winning record');
    assert.equal(victory.horizontalOverflow, false);
    await page.screenshot({ path: path.join(output, engine + '-' + test.name + '-victory-fixture.png') });
    await page.evaluate(() => window.__runFinishReview.show('polge'));
    await page.getByRole('button', { name: 'View every plant', exact: true }).tap();
    const polgeGlyph = await page.locator('.run-results-identity .pixel-label').evaluate(canvas => {
      var pixels = canvas.getContext('2d').getImageData(6, 0, 5, 7).data;
      return Array.from({ length: 7 }, (_, y) => Array.from({ length: 5 }, (_, x) => pixels[(y * 5 + x) * 4 + 3] ? '1' : '0').join(''));
    });
    assert.deepEqual(polgeGlyph, ['01110', '11001', '11011', '10101', '11011', '10011', '01110'], 'Pølge retains the same native Ø glyph as the game');
    assert.deepEqual(errors, [], 'no browser exceptions');
    results.push({ engine, viewport: test.name, size: test.size, dpr: test.dpr, fixture: 'deterministic-saved-record-ui-only', capturedRecord: fixture.record, closed, opened, scrolled, victory, legacyLayout: legacy, nativeDisclosure: { touch: true, keyboard: true, escape: true }, retry: true, legacy: true, errors });
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ fixtureOnly: true, build, results }, null, 2) + '\n');
  } catch (error) {
    try { await page.screenshot({ path: path.join(output, engine + '-' + test.name + '-failure.png') }); } catch (_) {}
    throw error;
  } finally { await page.close(); }
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const engines = requestedEngines.split(',').map(name => name.trim());
  assert.ok(engines.length > 0 && engines.every(name => ['chromium', 'webkit'].includes(name)), 'Empty or unknown run finish browser engine');
  assert.equal(new Set(engines).size, engines.length, 'Duplicate run finish browser engine');
  build = Object.fromEntries(['index.html', 'run-results.js', 'run-results.css', 'build-paths.js', 'max-classes.js'].map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
  await startServer();
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const engine of engines) {
    current = { engine, viewport: null };
    const executable = process.env.RUN_FINISH_BROWSER_EXECUTABLE || process.env.BROWSER_EXECUTABLE;
    const launch = engine === 'chromium' && executable ? { executablePath: executable, args: ['--no-sandbox', '--disable-dev-shm-usage'] } : {};
    const browser = await ({ chromium, webkit }[engine]).launch({ headless: true, ...launch });
    try {
      for (const test of viewports) { current = { engine, viewport: test.name }; await checkCase(browser, base, engine, test); }
    } finally { await browser.close(); }
  }
  assert.equal(results.length, engines.length * viewports.length, 'all declared engines and viewports completed');
  console.log('RUN_FINISH_BROWSER_OK', JSON.stringify({ fixtureOnly: true, cases: results.length, output }));
}

run().catch(error => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ fixtureOnly: true, current, build, completed: results.map(result => ({ engine: result.engine, viewport: result.viewport })), error: String(error.stack || error) }, null, 2) + '\n');
  console.error(error); process.exitCode = 1;
}).finally(() => { if (server && server.listening) server.close(); });
