'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

// A garden with a grown plant, and as many boons waiting as asked for. Four screen pixels make one of the picture.
function open(boons = 1) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 5 }), g = h.game, menu = h.elements.get('perkMenu');
  g.resetRogueRun('CARDS', { classId: 'mech' }); g.rogueRun.next = 1e9; Object.assign(g, { runActive: true, floatKrek: [], bossEvent: null, runEncounters: [], IW: 240, IH: 135 }); g.stageLayout();
  Object.assign(g.P, { y: g.surfaceY(g.P.x), st: 'free', grounded: true }); g.gardenPlots = [plot({ id: 1, x: g.P.x })]; g.updateRise();
  for (let i = 0; i < boons; i++) g.grantRogueLevel(); g.updateRise();
  const card = i => Object.assign(menu.children[i], { click() { this.listeners.click.forEach(f => f()); } }), tell = (type, e) => menu.listeners[type].forEach(f => f({ type, pointerType: 'touch', clientX: 9, clientY: 9, ...e }));
  // A finger comes down on a card or beside them, and goes up again. A click follows on whatever lies there by then.
  const down = (pointerId, on) => { h.emit('pointerdown', { pointerType: 'touch', pointerId }); if (on) tell('pointerdown', { pointerId, target: { closest: () => on } }); };
  const up = (pointerId, on) => { h.emit('pointerup', { pointerType: 'touch', pointerId }); if (on) tell('pointerup', { pointerId, target: on }); };
  const click = () => { let through = true; tell('click', { detail: 1, stopPropagation() { through = false; } }); if (through && g.rogueRun.choice) card(0).click(); };
  const words = () => { g.beginGuideLabels(); g.drawRunHud(); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text; };
  return { h, g, menu, card, tell, down, up, click, words, waiting: () => g.rogueRun.owed + (g.rogueRun.choice ? 1 : 0), at: (left, top, width, height) => { menu.getBoundingClientRect = () => ({ left, top, width, height }); } };
}

test('a tap takes the card it began on and only that one, also while the other thumb steers', () => {
  const t = open(3), { g, h } = t; h.advance(400); assert.equal(t.waiting(), 3);
  h.pointer('pointerdown', 300, 300, 1); const want = g.rogueRun.choice[1].id, before = g.rogueRun.perks[want] || 0, mine = t.card(1);
  t.down(2, mine); assert.equal(t.waiting(), 3); t.up(2, mine); assert.equal(g.rogueRun.perks[want], before + 1); assert.equal(t.waiting(), 2);
  t.click(); assert.equal(t.waiting(), 2, 'the click that follows would have taken the next card in the same place');
  h.advance(100); t.down(2, t.card(0)); t.up(2, t.card(0)); t.click(); assert.equal(t.waiting(), 2, 'and so would a double tap');
  h.advance(400); t.down(2, t.card(0)); t.up(2, t.card(0)); assert.equal(t.waiting(), 1);
});

test('a finger that is down when the next cards come takes none of them', () => {
  // As with friends, where the host's answer to a first tap can come in the middle of a second one.
  const t = open(2), { g, h } = t; h.advance(400); const card = t.card(0), same = g.rogueRun.choice[0]; t.down(2, card);
  h.key('keydown', '2'); assert.equal(t.waiting(), 1); g.rogueRun.choice[0] = same; t.up(2, card); assert.equal(t.waiting(), 1, 'though the same boon is among them');
});

test('a tap meant for the garden takes no card that appears under it', () => {
  const t = open(0), { g, h } = t; Object.assign(h.window, { PointerEvent: class {} }); h.elements.get('stage').dispatchEvent = () => {};
  t.down(1); h.advance(60); g.grantRogueLevel(); g.updateRise(); t.up(1); t.click(); assert.equal(t.waiting(), 1);
  h.advance(150); t.down(1, t.card(0)); t.up(1, t.card(0)); t.click(); assert.equal(t.waiting(), 1, 'nor one a moment after');
  h.advance(400); const card = t.card(0); t.down(1, card); t.tell('pointermove', { pointerId: 1, clientX: 40 }); t.up(1, card); t.click(); assert.equal(t.waiting(), 1, 'a drag steers');
  // After a guardian they appear later than they were dealt.
  g.fell = { at: g.tSec }; g.updateRise(); h.advance(2500); g.tSec += 2.5; g.updateRise(); t.down(1, card); t.up(1, card); assert.equal(t.waiting(), 1);
  h.advance(1500); t.click(); assert.equal(t.waiting(), 0, 'a mouse picks as ever');
});

test('in a narrow column long texts make the cards wider until they fit a low screen, and the next offer starts anew', () => {
  const t = open(0), { g, h, menu } = t; let text = 60000; h.window.innerHeight = 393;
  Object.defineProperties(menu, { offsetWidth: { get: () => parseFloat(menu.style.width) || 103 }, offsetHeight: { get: () => menu.style.display === 'none' ? 0 : text / menu.offsetWidth } });
  g.grantRogueLevel(); assert.equal(menu.style.width, '163px'); h.window.innerHeight = 340; g.resize(); assert.equal(menu.style.width, '193px', 'also when the phone turns');
  g.chooseRoguePerk(g.rogueRun.choice[0].id); text = 30000; g.grantRogueLevel(); assert.equal(menu.style.width, '');
  text = 1e9; g.resize(); assert.ok(menu.offsetWidth <= 313);
});

test('the guide goes on talking while cards are open, unless they hang over the top of the picture', () => {
  const t = open(1), { g } = t; g.gardenRaidT = 13; const quiet = [], free = (t.at(200, 400, 500, 130), t.words()); assert.equal(free.length, 1, 'cards at the bottom');
  t.at(200, 8, 500, 130); assert.deepEqual(t.words(), quiet, 'cards over the top');
  t.at(964, 8, 150, 520); assert.equal(g.boonCards(), null); assert.deepEqual(t.words(), free, 'cards in the bar beside the picture');
  t.at(900, 8, 150, 520); assert.ok(g.boonCards().left < 240, 'a wider column reaches into it');
});

// The last pest of a wave is gone. The clock to the next one has run out long ago and starts anew.
const endWave = (g, n) => { Object.assign(g, { gardenWave: n, gardenRaidActive: true, gardenRaidT: 0 }); Object.assign(g.rogueRun, { raidTotal: 5, raidRemaining: 0 }); g.updateGardenFun(1); };

test('after a wave the gifts go first: new cards wait for the chase, or until eight seconds before the next wave', () => {
  const t = open(0), { g, h, menu } = t, shown = () => { g.updateRise(); assert.equal(menu.style.visibility, g.openChoice() ? '' : 'hidden'); return !!g.openChoice(); };
  endWave(g, 1); assert.ok(g.rogueRun.choice); assert.equal(shown(), false); h.key('keydown', '1'); assert.equal(t.waiting(), 1, 'cards nobody sees cannot be picked');
  g.gardenRaidT = 7.9; assert.equal(shown(), true); g.gardenRaidT = 12; assert.equal(shown(), true, 'they never go away again'); g.rogueRun.firefly = {}; assert.equal(shown(), true, 'not even for a chase');
  h.key('keydown', '1'); assert.equal(t.waiting(), 0); g.runLoot = []; g.grantRogueLevel(); assert.equal(shown(), false, 'but a new one waits for its end'); g.rogueRun.firefly = null; assert.equal(shown(), true);
  // Whoever still reads one from before keeps it, and only the next one waits.
  g.rogueRun.fireflyClaims = 0; endWave(g, 2); assert.equal(shown(), true); h.key('keydown', '1'); assert.ok(g.rogueRun.choice); assert.equal(menu.style.visibility, 'hidden', 'not even for one picture'); assert.equal(shown(), false);
  // Nothing presses while no plant has grown, because the pause stands still until then, and nothing after the last wave.
  g.gardenPlots[0].growth = .05; assert.equal(shown(), true); while (t.waiting()) { h.key('keydown', '1'); shown(); } g.gardenPlots[0].growth = 1;
  g.runLoot = []; g.rogueRun.rewardWaves = 0; endWave(g, 3); assert.equal(g.runLoot.filter(q => q.choiceGroup).length, 3); assert.equal(shown(), true);
  // Whoever starts again after a single choice has not seen the first one of the new run.
  const again = open(1), q = again.g; assert.ok(q.openChoice()); q.resetRogueRun('AGAIN', { classId: 'mech' }); q.updateRise(); q.rogueRun.next = 1e9; q.gardenPlots = [plot({ id: 1, x: q.P.x })];
  endWave(q, 1); assert.equal(q.rogueRun.choiceRound, 1); assert.equal(q.openChoice(), null);
});

test('a boon that comes with the last pest of a wave, or for the wave itself, lets the gifts go first, too', () => {
  for (const [last, scared] of [[true], [false], [true, true]]) {
    const t = open(0), { g, menu } = t, shown = () => { assert.equal(menu.style.visibility, g.openChoice() ? '' : 'hidden', 'not even for one picture'); return !!g.openChoice(); };
    const pests = [1, 2].map(() => Object.assign(g.makeKrek(1, false, 0), { raid: true, hp: 1 })), falls = k => { g.rogueRun.next = last ? 1 : 1e9; if (scared) g.scarePest(k, 0); else g.damagePest(k, 9, k.x); g.floatKrek = g.floatKrek.filter(q => q.hp > 0); };
    Object.assign(g, { gardenWave: 1, gardenRaidActive: true, gardenRaidT: 0, gardenRaidSpawn: 9, floatKrek: pests.slice() }); Object.assign(g.rogueRun, { raidTotal: 5, raidRemaining: 0 });
    falls(pests[0]); assert.equal(shown(), last, 'one in the middle of a wave shows at once'); g.updateGardenFun(1 / 60); assert.ok(g.gardenRaidActive); while (t.waiting()) g.chooseRoguePerk(g.rogueRun.choice[0].id);
    falls(pests[1]); assert.equal(!!g.rogueRun.choice, last); assert.equal(shown(), false); if (!last) g.rogueRun.next = 1;
    g.updateRise(); g.updateGardenFun(1 / 60); assert.ok(!g.gardenRaidActive); assert.equal(g.runLoot.filter(q => q.choiceGroup).length, 3); assert.equal(shown(), false); g.updateRise(); assert.equal(shown(), false);
    g.chooseRoguePerk(g.rogueRun.choice[0].id); assert.ok(g.rogueRun.choice, 'one for the wave and one for experience');
  }
});

test('a boon shows at once while more pests are still to come, and always in Last Seed, which has no gifts', () => {
  const { g } = open(0), { game: seed } = loadGame({ __randomSeed: 7 }); seed.resetRogueRun('SEED', { classId: 'mech', mode: 'last-seed' }); seed.plantGardenSeed(seed.P.x); seed.gardenPlots[0].growth = 1;
  Object.assign(g, { gardenWave: 1, gardenRaidActive: true, floatKrek: [Object.assign(g.makeKrek(1, false, 0), { raid: true })] }); Object.assign(g.rogueRun, { raidTotal: 5, raidRemaining: 1 }); while (!seed.floatKrek.length) seed.updateLastSeed(.2);
  for (const q of [g, seed]) { q.rogueRun.next = 1; q.damagePest(q.floatKrek[0], 1e6, q.floatKrek[0].x); assert.equal(q.floatKrek.length, 0); assert.ok(q.rogueRun.choice); assert.ok(q.openChoice()); }
});

test('each friend waits only for their own gifts', () => {
  const { ids, host, guest, sync } = pair(3); for (const g of [host, guest]) g.rogueRun.next = 1e9;
  host.gardenPlots = [plot({ id: 1, x: host.P.x })]; endWave(host, 1); sync();
  for (const g of [host, guest]) { assert.ok(g.rogueRun.choice); assert.equal(g.openChoice(), null); }
  host.runLoot = host.runLoot.filter(q => q.owner !== ids[0]); assert.ok(host.runLoot.some(q => q.choiceGroup)); sync(); assert.ok(host.openChoice()); assert.equal(guest.openChoice(), null);
  // One chase a wave is for all. After it nobody waits, though a friend's gifts still hang.
  const team = pair(3), gift = () => team.host.runLoot.find(q => q.owner === team.ids[0] && q.choiceGroup); team.host.rogueRun.next = 1e9; team.host.gardenPlots = [plot({ id: 1, x: team.host.P.x })]; endWave(team.host, 1);
  gift().choiceArmed = true; team.host.P.rewardJump = true; assert.ok(team.host.claimRunItem(gift(), team.host.coop.members[team.ids[0]])); team.sync(); assert.ok(team.guest.rogueRun.firefly); for (const g of [team.host, team.guest]) assert.equal(g.openChoice(), null);
  team.host.rogueRun.firefly = null; team.sync(); assert.ok(team.guest.runLoot.some(q => q.owner === team.ids[1] && q.choiceGroup)); for (const g of [team.host, team.guest]) assert.ok(g.openChoice());
});

test('the mark on the gifts shows while cards are open, too', () => {
  const t = open(1), { g } = t, pips = () => { const rows = {}, fill = g.ctx.fillRect; g.ctx.fillRect = (x, y, w, h) => { if (w === 2 && h === 2 && g.ctx.fillStyle === '#43504d') rows[y] = (rows[y] || 0) + 1; }; g.beginGuideLabels(); g.drawRunHud(); g.flushGuideLabels(); g.ctx.fillRect = fill; return Object.values(rows).filter(n => n === 3).length; };
  g.camX = Math.round(g.P.x) - 120; g.camY = Math.round(g.P.y) - 90; assert.equal(pips(), 0);
  endWave(g, 1); assert.ok(g.openChoice());
  for (const top of [8, 400]) { t.at(200, top, 500, 130); assert.equal(pips(), 1, 'three pips over one gift'); }
});

test('the health of a guardian stays in sight under cards at the top of a low screen, and above cards at the bottom', () => {
  const t = open(1), { g, h } = t; h.window.innerHeight = 540;
  t.at(200, 8, 500, 130); assert.equal(g.bossBarY(), g.IH - 14); t.at(200, 400, 500, 130); assert.ok(g.bossBarY() < 100 && g.bossBarY() > 80, `${g.bossBarY()}`);
});
