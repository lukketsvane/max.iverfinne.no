const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const root = join(__dirname, '..');
const snapshot = value => JSON.parse(JSON.stringify(value));

test('the complete result scene draws a native saved-class sprite and restores live state',async()=>{
 const h=require('./game-harness.cjs').loadGame(),g=h.game,draws=[],skins=[];
 const {CLASS_SKINS}=await import('../player-loadout.mjs'),expected=[];
 const native={width:256,height:256};h.window.MaxNativeArt={playerImage(skin,atlas){skins.push([skin,atlas]);return native;}};
 const context=new Proxy({drawImage(...args){draws.push(args);}}, {get(target,key){if(key in target)return target[key];if(key==='createLinearGradient')return()=>({addColorStop(){}});return()=>{};}});
 const before=[g.ctx,g.IW,g.IH,g.ANCHOR,g.camX,g.camY,JSON.stringify(g.P)];
 const cases=Object.entries(CLASS_SKINS).map(([classId,skin])=>[classId,undefined,skin]).concat([['runner','moss-pink','moss-pink'],['runner','moss','moss-pink'],['moss','moss','moss-pink'],['runner','missing-costume','moss-pink'],['mech','moss-pink','tide']]);
 for(const mode of ['garden','last-seed','high-tide','night-relay'])for(const [classId,skinId,skin] of cases){
  expected.push([skin,'main']);
  g.drawResultScene({width:150,height:324,getContext(){return context;}},null,{mode,classId,skinId});
  assert.deepEqual([g.ctx,g.IW,g.IH,g.ANCHOR,g.camX,g.camY,JSON.stringify(g.P)],before);
 }
 assert.deepEqual(skins,expected);
 assert.equal(draws.filter(a=>a[0]===native).length,expected.length);
 assert.ok(draws.filter(a=>a[0]===native).every(a=>a[1]===0&&a[2]===0&&a[3]===a[7]&&a[4]===a[8]),'idle frame stays at native pixel size');
});

test('the saved character stays above a native ground limit without scaling artwork or changing live state', () => {
 const h=require('./game-harness.cjs').loadGame(),g=h.game,draws=[],native={width:256,height:256};
 h.window.MaxNativeArt={playerImage(){return native;}};
 const context=new Proxy({drawImage(...args){draws.push(args);}}, {get(target,key){if(key in target)return target[key];if(key==='createLinearGradient')return()=>({addColorStop(){}});return()=>{};}});
 const canvas={width:128,height:240,getContext(){return context;}},record={mode:'garden',classId:'runner',skinId:'moss-pink'};
 const before=[g.ctx,g.IW,g.IH,g.ANCHOR,g.camX,g.camY,JSON.stringify(g.P)];
 g.drawResultScene(canvas,null,record);const original=draws.filter(a=>a[0]===native).at(-1);
 g.drawResultScene(canvas,null,record,80.9);const bounded=draws.filter(a=>a[0]===native).at(-1);
 assert.ok(bounded[6]+bounded[8]<=81,'the complete native frame ends just above the supplied floor');
 assert.ok(bounded[6]>=0&&bounded[5]>=0&&bounded[5]+bounded[7]<=canvas.width);
 assert.equal(bounded[3],bounded[7]);assert.equal(bounded[4],bounded[8]);
 assert.ok(bounded.slice(5).every(Number.isInteger),'native destinations stay on integer pixels');
 assert.ok(bounded[6]<original[6],'the footer limit lifts rather than crops or shrinks the body');
 g.drawResultScene(canvas,null,record,999);
 assert.deepEqual(draws.filter(a=>a[0]===native).at(-1),original,'a larger limit preserves the established scene');
 canvas.width=240;canvas.height=128;g.drawResultScene(canvas,null,record);const landscape=draws.filter(a=>a[0]===native).at(-1);
 g.drawResultScene(canvas,null,record,40);
 assert.deepEqual(draws.filter(a=>a[0]===native).at(-1),landscape,'landscape keeps its original native ground and framing');
 assert.deepEqual([g.ctx,g.IW,g.IH,g.ANCHOR,g.camX,g.camY,JSON.stringify(g.P)],before);
});

const plants = (length = 53, variant = 0) => Array.from({ length }, (_, i) => ({ id: i + 1, kind: (i + variant) % 9, seed: i * 10 + variant / 3, growth: .05 + i / 16 + variant, stalk: i % 7 === variant }));

function session(storage = {}) {
  const dom = new JSDOM('<!doctype html><body><button id="garden">Your garden</button>', { url: 'https://max.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, rendered = [], canvasOps = [];
  const ctx = new Proxy({}, { get(_t, key) { return (...args) => { if (key === 'drawImage') canvasOps.push(args); }; }, set() { return true; } });
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  Object.entries(storage).forEach(([key, value]) => w.localStorage.setItem(key, value));
  for (const file of ['assets/results-native/code/max-bouquet.js', 'run-results.js']) w.eval(readFileSync(join(root, file), 'utf8'));
  return { dom, w, rendered, canvasOps, options: { drawPlant(_c, p) { rendered.push(snapshot(p)); }, drawScene() {} },
    storage() { return Object.fromEntries(Array.from({ length: w.localStorage.length }, (_, i) => { const key = w.localStorage.key(i); return [key, w.localStorage.getItem(key)]; })); },
    button(label) { return w.document.querySelector(`[aria-label="${label}"]`); }, close() { dom.window.close(); } };
}

function functionSource(name, file = 'index.html') {
  const src = readFileSync(join(root, file), 'utf8');
  const start = src.indexOf('function ' + name + '('), end = src.indexOf('\nfunction ', start + 1);
  return src.slice(start, end);
}

function installBuildCatalogue(w) {
  for (const file of ['build-paths.js', 'max-classes.js']) w.eval(readFileSync(join(root, file), 'utf8'));
}

test('results redraw converts the visible footer to a native ground limit and leaves archive callbacks unrestricted', () => {
  const s=session(),w=s.w,calls=[];
  try {
    w.MaxRunResults.show({...s.options,plants:plants(2),drawScene(...args){calls.push(args);}});
    const scene=w.document.querySelector('.run-results-scene'),footer=w.document.querySelector('.run-results-footer');
    scene.width=100;scene.height=160;scene.getBoundingClientRect=()=>({top:20,height:640});footer.getBoundingClientRect=()=>({top:500,height:180});
    w.MaxRunResults.redraw();
    assert.equal(calls.at(-1)[3],114,'a 480 CSS pixel offset maps to 120 native pixels, retaining six for clearance');
    s.button('Garden records').click();assert.equal(calls.at(-1)[3],undefined,'a hidden footer does not move the archived scene');
  }finally{s.close();}
});

test('saved run identity and accepted build survive later choices, mutation, retry and reload', () => {
  const s = session(); let reloaded;
  try {
    installBuildCatalogue(s.w);
    const info = { difficulty: 'hard', level: 12, skills: { secondary: 'shock', special: 'steam' }, boons: { robot: 1, growth: 2, spring: 1 }, traits: { feathers: 3, dew: 2, embers: 1 } };
    const saved = s.w.MaxRunRecords.save({ classId: 'mech', plants: plants(2), world: 7, wave: 2, seconds: 91.53, runInfo: info }).record;
    const captured = snapshot(saved.runInfo);
    info.difficulty = 'easy'; info.skills.special = 'base'; info.boons.growth = 5; info.traits.feathers = 99;
    saved.runInfo.skills.special = 'base'; saved.runInfo.boons.growth = 5;
    s.w.MaxRunRecords.save({ id: saved.id, plants: [], runInfo: info });
    assert.deepEqual(snapshot(s.w.MaxRunRecords.get(saved.id).runInfo), captured, 'a completed record keeps the build of that run');
    reloaded = session(s.storage()); installBuildCatalogue(reloaded.w);
    reloaded.w.MaxRunResults.show({ ...reloaded.options, recordId: saved.id, onRetry() {} });
    assert.equal(reloaded.w.document.querySelector('.run-results-identity').textContent, 'Max · Hard · Garden 7 · 1:31');
    assert.deepEqual([...reloaded.w.document.querySelectorAll('.run-results-equipped li')].map(n => n.textContent), ['Secondary · Shock pulse', 'Special · Steam vent']);
    assert.deepEqual([...reloaded.w.document.querySelectorAll('.run-results-boons li')].map(n => n.textContent), ['Quick roots ×2', 'Spring step']);
    const build = reloaded.w.document.querySelector('.run-results-build-content').textContent;
    assert.match(build, /Level 12 · Wave 2/); assert.match(build, /Feathers ×3 · Embers ×1 · Dew ×2/);
    assert.ok(!build.includes('Companion'), 'the free starter robot is not shown as a chosen boon');
    assert.deepEqual(snapshot(reloaded.w.MaxRunRecords.get(saved.id).plants), plants(2));
    reloaded.button('Play again').click();
    assert.deepEqual(snapshot(reloaded.w.MaxRunRecords.get(saved.id).runInfo), captured);
  } finally { s.close(); reloaded?.close(); }
});

test('finish summary uses the actual outcome and build; its disclosure closes before leaving results', () => {
  const s = session(), w = s.w; let menus = 0;
  try {
    installBuildCatalogue(w);
    const info = { difficulty: 'medium', level: 18, skills: { secondary: 'snap', special: 'quake' }, boons: { needle: 2, fletching: 1, crosswind: 1 }, traits: {} };
    w.MaxRunResults.show({ ...s.options, mode: 'garden', classId: 'runner', world: 20, wave: 3, seconds: 234, plants: plants(3), won: false, runInfo: info, onMenu() { menus++; } });
    assert.equal(w.document.querySelector('#runResultsTitle .pixel-copy').textContent, 'GAME OVER', 'reaching Garden 20 alone is not a win');
    assert.match(w.document.querySelector('.run-results-identity').textContent, /^Rattus norvegicus · Medium · Garden 20 · 3:54$/);
    const boons = [...w.document.querySelectorAll('.run-results-boons li')];
    assert.equal(boons[0].textContent, 'Crowd crush'); assert.ok(boons[0].classList.contains('run-results-signature'));
    const collection = w.document.querySelector('.run-results-collection');
    const header = w.document.querySelector('.run-results-header');
    assert.equal(collection.hidden, true, 'the default finish keeps the bouquet and existing actions');
    assert.equal(header.querySelector('.run-results-identity, .run-results-build'), null, 'build details add no front-screen UI');
    s.button('View every plant').click();
    assert.equal(collection.hidden, false);
    const disclosure = collection.querySelector('.run-results-build'); disclosure.open = true;
    assert.ok(disclosure.querySelector('summary .pixel-label'), 'the disclosure uses the existing native font');
    assert.ok([...disclosure.querySelectorAll('h2, p, li')].every(node => node.querySelector('.pixel-label')), 'every new build label uses the native pixel font');
    disclosure.querySelector('summary').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(disclosure.open, false); assert.equal(w.MaxRunResults.isOpen(), true); assert.equal(menus, 0);
    assert.equal(w.document.activeElement, disclosure.querySelector('summary'));
    w.MaxRunResults.show({ ...s.options, classId: 'runner', world: 20, plants: plants(3), won: true, runInfo: info });
    assert.equal(w.document.querySelector('#runResultsTitle .pixel-copy').textContent, 'CROWN DEFEATED');
    w.MaxRunResults.show({ ...s.options, classId: 'runner', world: 4, plants: plants(3), won: true });
    assert.equal(w.document.querySelector('#runResultsTitle .pixel-copy').textContent, 'GARDEN GROWN', 'an older win is not assigned a Crown victory');
    assert.ok(!w.document.body.textContent.match(/points|personal bests|\bscore\b/i));
  } finally { s.close(); }
});

test('legacy records never invent a difficulty, level, equipped kit or build', () => {
  const old = { id: 'old-run', number: 1, classId: 'mech', world: 4, seconds: 45, plants: plants(1), won: false };
  const s = session({ 'max-finished-gardens-v1': JSON.stringify({ version: 1, runs: [old] }) });
  try {
    installBuildCatalogue(s.w);
    s.w.MaxRunResults.show({ ...s.options, recordId: old.id });
    assert.equal(s.w.document.querySelector('.run-results-identity').textContent, 'Max · Garden 4 · 0:45');
    assert.equal(s.w.document.querySelector('.run-results-build').hidden, true);
    assert.equal(s.w.document.querySelector('.run-results-build-content').textContent, '');
    assert.deepEqual(snapshot(s.w.MaxRunRecords.get(old.id)), old);
    s.w.MaxRunResults.show({ ...s.options, classId: 'mech', world: 2, seconds: 25, plants: [], runInfo: { difficulty: 'hard' } });
    assert.equal(s.w.document.querySelector('.run-results-identity').textContent, 'Max · Hard · Garden 2 · 0:25');
    assert.equal(s.w.document.querySelector('.run-results-build').hidden, true, 'a difficulty alone does not invent a build');
  } finally { s.close(); }
});

test('run metadata admits bounded canonical local build values without importing another class or forged names', () => {
  const s = session(), w = s.w;
  try {
    installBuildCatalogue(w);
    const record = w.MaxRunRecords.save({ classId: 'mech', plants: [], runInfo: { difficulty: 'made-up', level: Infinity, skills: { secondary: 'miasma', special: 'steam' }, boons: { growth: 999, robot: 2, needle: 2, pretend: 3, water: Infinity, shield: '4' }, traits: { feathers: 999999, embers: -2, dew: '7' } } }).record;
    assert.deepEqual(snapshot(record.runInfo), { skills: { special: 'steam' }, boons: { growth: 5, robot: 2 }, traits: { feathers: 99 } });
    w.MaxRunResults.show({ ...s.options, recordId: record.id });
    assert.deepEqual([...w.document.querySelectorAll('.run-results-equipped li')].map(n => n.textContent), ['Secondary · Fan', 'Special · Steam vent']);
    assert.deepEqual([...w.document.querySelectorAll('.run-results-boons li')].map(n => n.textContent), ['Quick roots ×5', 'Companion']);
    assert.ok(!w.document.querySelector('.run-results-identity').textContent.includes('Medium'));
    assert.ok(!w.document.querySelector('.run-results-build-content').textContent.match(/Heavy boots|pretend|Level/));
  } finally { s.close(); }
});

test('missing catalogues preserve captured metadata without displaying raw skill or boon IDs', () => {
  const s = session(), w = s.w;
  try {
    const record = w.MaxRunRecords.save({ classId: 'mech', world: 2, wave: 1, seconds: 18, plants: [], runInfo: { difficulty: 'hard', level: 3, skills: { special: 'steam' }, boons: { growth: 2, unknown: 1 }, traits: { feathers: 2 } } }).record;
    w.MaxRunResults.show({ ...s.options, recordId: record.id });
    assert.equal(w.document.querySelector('.run-results-identity').textContent, 'Hard · Garden 2 · 0:18');
    const text = w.document.querySelector('.run-results-build-content').textContent;
    assert.match(text, /Level 3 · Wave 1/); assert.match(text, /Feathers ×2/);
    assert.ok(!text.match(/steam|growth|unknown|No boons chosen/));
    assert.deepEqual(snapshot(w.MaxRunRecords.get(record.id).runInfo), snapshot(record.runInfo));
    installBuildCatalogue(w); w.MaxRunResults.show({ ...s.options, recordId: record.id });
    assert.match(w.document.querySelector('.run-results-build-content').textContent, /Steam vent/);
    assert.equal(w.document.querySelector('.run-results-boons li').textContent, 'Quick roots ×2');
  } finally { s.close(); }
});

test('all 53 real plant IDs and attained forms remain accessible across bouquets, with isolated snapshot and retry once', () => {
  const s = session(), { w } = s, actual = plants();
  const original = snapshot(actual); let retries = 0;
  try {
    w.MaxRunResults.show({ ...s.options, plants: actual, onRetry() { retries++; } });
    actual[0].growth = 500; actual[1].stalk = !actual[1].stalk;
    const next = s.button('Next bouquet');
    assert.equal(w.document.querySelectorAll('.run-results-plant').length, 24);
    next.click(); assert.equal(w.document.querySelectorAll('.run-results-plant').length, 24);
    next.click(); assert.equal(w.document.querySelectorAll('.run-results-plant').length, 5); assert.equal(next.disabled, true);
    const seen = new Map(s.rendered.map(p => [p.id, p]));
    assert.deepEqual([...seen.values()].sort((a, b) => a.id - b.id), original);
    assert.ok(s.canvasOps.every(args => args.length !== 9 || (args[3] === args[7] && args[4] === args[8])), 'native pixels remain unscaled within the bouquet');
    s.button('View every plant').click(); assert.equal(w.document.querySelector('.run-results-collection').hidden, false);
    assert.deepEqual([...w.document.querySelectorAll('[data-plant-id]')].map(n => Number(n.dataset.plantId)), [49, 50, 51, 52, 53]);
    s.button('Back to garden').click();
    const again = s.button('Play again'); again.click(); again.click(); assert.equal(retries, 1);
    w.MaxRunResults.show({ ...s.options, plants: [] });
    assert.equal(w.document.querySelector('.run-results-pages').hidden, true);
    assert.equal(w.document.querySelectorAll('.run-results-plant').length, 0);
    assert.equal(w.document.querySelector('.run-results-empty').hidden, false);
  } finally { s.close(); }
});

test('every finished garden persists complete species, seed, growth and stalk data through retry and reload', () => {
  const s = session(); let reloaded;
  try {
    const one = s.w.MaxRunRecords.save({ classId: 'runner', skinId: 'moss-pink', plants: plants(53), world: 4, seconds: 91.53, ownerId: 'player-a', name: 'An actual name' });
    const two = s.w.MaxRunRecords.save({ classId: 'runner', skinId: 'moss', plants: plants(5, 2), world: 2, seconds: 29.1 });
    assert.equal(one.persisted, true); assert.notDeepEqual(one.record.plants, two.record.plants);
    assert.match(one.record.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    s.w.MaxRunResults.show({ ...s.options, recordId: one.record.id, onRetry() {} }); s.button('Play again').click();
    one.record.plants[0].seed = -1;
    assert.equal(s.w.MaxRunRecords.get(one.record.id).plants[0].seed, 0);
    reloaded = session(s.storage()); const w = reloaded.w;
    assert.equal(w.MaxRunRecords.getAll().length, 2);
    const scenes = [];
    w.MaxRunResults.showRecords({ ...reloaded.options, drawScene(_canvas, _bouquet, run) { scenes.push(snapshot(run)); } });
    const cards = w.document.querySelectorAll('.run-results-entry'); assert.equal(cards.length, 2);
    cards[1].querySelector('button').click();
    assert.equal(scenes.at(-1).skinId, 'moss-pink');
    reloaded.button('Next bouquet').click(); reloaded.button('Next bouquet').click();
    assert.deepEqual([...new Map(reloaded.rendered.filter(p => p.seed % 10 === 0).map(p => [p.id, p])).values()].sort((a,b) => a.id-b.id), plants(53));
    assert.deepEqual(snapshot(w.MaxRunRecords.get(two.record.id).plants), plants(5, 2));
    assert.equal(w.MaxRunRecords.get(one.record.id).ownerId, 'player-a');
    assert.equal(w.MaxRunRecords.get(one.record.id).seconds, 91.53);
    assert.equal(w.MaxRunRecords.get(one.record.id).skinId, 'moss-pink');
    assert.equal(w.MaxRunRecords.get(two.record.id).skinId, 'moss');
    assert.ok(!w.document.body.textContent.match(/points|personal bests|IVER|RUNKEMANNEN|IDA/));
  } finally { s.close(); reloaded?.close(); }
});

test('a run that went on after it was closed here replaces its record and keeps its number', () => {
  const s = session(), records = s.w.MaxRunRecords;
  try {
    const run = { classId: 'mech', plants: plants(2), world: 4, wave: 1, seconds: 129 }, first = records.save(run).record; records.save({ classId: 'mech', seconds: 5 });
    records.save({ ...run, id: first.id, plants: plants(5), world: 20, wave: 3, won: true, seconds: 940 }); records.save({ ...run, id: first.id });
    const all = snapshot(records.getAll()), last = all.find(r => r.id === first.id); assert.equal(all.length, 2);
    assert.deepEqual([last.number, last.world, last.won, last.seconds, last.plants.length], [first.number, 20, true, 940, 5]);
  } finally { s.close(); }
});

test('all game modes save the captured outfit without changing their actual plants or statistics', () => {
  for (const mode of ['garden', 'last-seed', 'high-tide', 'night-relay']) {
    const s = session(), w = s.w;
    try {
      installBuildCatalogue(w); w.coop = null;
      w.rogueRun = { mode, classId: 'runner', skinId: 'moss-pink', difficulty: 'hard', level: 7, skills: { secondary: 'snap', special: 'quake' }, perks: { needle: 2 }, traits: { feathers: 3 }, garden: plants(2), survival: { bosses: 3, elapsed: 83, plantTime: 71, best: 320, stage: 2, passes: 6, resets: 1, energy: 57, reason: 'Captured reason' } };
      w.rogueMeta = {}; w.gardenPlots = []; w.gardenWave = 3; w.gardenScore = 99; w.runElapsed = 301.12;
      w.gardenStats = { harvested: 1 }; w.recordGardenPlant = () => {}; w.worldLevel = () => 4;
      w.highTideMode = () => mode === 'high-tide'; w.nightRelayMode = () => mode === 'night-relay'; w.HIGH_TIDE = { height: 480 };
      w.eval(readFileSync(join(root, 'ascent-presentation.inc.js'), 'utf8'));
      w.ascentPresentation = {}; w.ascentFrame = {}; w.ascentLive = {};
      w.eval(functionSource('finalizeHighTide', 'high-tide.inc.js'));
      w.eval(functionSource('finalizeNightRelay', 'night-relay.inc.js'));
      w.eval(functionSource('emptyTraits', 'run-director.inc.js')); w.eval(functionSource('cleanTraits', 'run-director.inc.js')); w.eval(functionSource('runResultInfo'));
      w.eval(functionSource('finalizeRogueRun'));
      w.finalizeRogueRun(false);
      assert.equal(w.ascentPresentation, null); assert.equal(w.ascentFrame, null); assert.equal(w.ascentLive, null);
      const record = w.MaxRunRecords.getAll()[0];
      assert.equal(record.skinId, 'moss-pink'); assert.equal(record.classId, 'runner');
      assert.deepEqual(snapshot(record.plants), mode === 'night-relay' ? [] : plants(2));
      assert.equal(record.seconds, mode === 'high-tide' || mode === 'night-relay' ? 83 : 301.12);
      if (mode === 'night-relay') { assert.equal(record.passes, 6); assert.equal(record.light, 57); }
      if (mode === 'high-tide') { assert.equal(record.ascent, 320); assert.equal(record.plantSeconds, 71); }
      if (mode === 'garden' || mode === 'last-seed') assert.deepEqual(snapshot(record.runInfo), { difficulty: 'hard', level: 7, skills: { secondary: 'snap', special: 'quake' }, boons: { needle: 2 }, traits: { feathers: 3 } });
    } finally { s.close(); }
  }
});

test('a storage quota failure retains every old and new run and reports unsaved records', () => {
  const s = session();
  try {
    const old = s.w.MaxRunRecords.save({ plants: plants(53) }).record;
    const stored = s.w.localStorage.getItem(s.w.MaxRunRecords.storageKey);
    s.w.Storage.prototype.setItem = () => { throw new Error('Quota exceeded'); };
    const latest = s.w.MaxRunRecords.save({ plants: plants(71, 1) });
    assert.equal(latest.persisted, false);
    assert.equal(s.w.localStorage.getItem(s.w.MaxRunRecords.storageKey), stored);
    assert.equal(s.w.MaxRunRecords.get(old.id).plants.length, 53);
    assert.equal(s.w.MaxRunRecords.get(latest.record.id).plants.length, 71);
    s.w.MaxRunResults.showRecords(s.options);
    assert.equal(s.w.document.querySelector('.run-results-storage').hidden, false);
    assert.match(s.w.document.querySelector('.run-results-storage').textContent, /not been saved/);
  } finally { s.close(); }
});

const settle = () => new Promise(resolve => setImmediate(resolve));

test('publishing is opt-in, uses the captured owner and exact snapshot, and rejects wrong-owner and guest affordances', async () => {
  const s = session(), w = s.w; let submits = 0, submitted;
  try {
    const record = w.MaxRunRecords.save({ ownerId: 'owner', plants: plants(53), world: 3 }).record;
    w.MaxGardenLeaderboard = { configured: true, identity: () => ({ id: 'owner' }), async submit(run) { submits++; submitted = snapshot(run); return { ...run, published: true }; } };
    w.MaxRunResults.show({ ...s.options, recordId: record.id });
    assert.equal(submits, 0); assert.equal(s.button('Add bouquet').parentNode.hidden, false);
    s.button('Add bouquet').click(); await settle();
    assert.equal(submits, 1); assert.deepEqual(submitted.plants, snapshot(record.plants));
    assert.equal(w.document.querySelector('.run-results-publish-status').hidden, true);
    assert.equal(w.document.querySelector('.run-results-publish-status').textContent, '');
    assert.equal(s.button('Add bouquet').disabled, true);
    s.button('Add bouquet').click(); await settle();
    assert.equal(submits, 1, 'the completed action stays disabled without redundant status text');
    w.MaxGardenLeaderboard.identity = () => ({ id: 'somebody-else' });
    w.MaxRunResults.show({ ...s.options, recordId: record.id });
    assert.equal(s.button('Add bouquet').parentNode.hidden, true);
    const guest = w.MaxRunRecords.save({ plants: plants(3) }).record;
    w.MaxRunResults.show({ ...s.options, recordId: guest.id });
    assert.equal(s.button('Add bouquet').parentNode.hidden, true);
  } finally { s.close(); }
});
