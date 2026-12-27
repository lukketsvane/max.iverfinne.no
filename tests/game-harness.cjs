const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = require('../scripts/game-source.cjs')();
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const stateNames = [
  'pondCache', 'POND_B', 'swans', 'dflies', 'tSec',
  'worldWeather', 'secretToday', 'secretClock', 'airLayout', 'airAge', 'airShow', 'airSheets', 'airSquares', 'airTreads', 'airLeaves', 'airTips', 'airGust', 'AIR_TIPS',
  'mycelSerial', 'wonders', 'secrets', 'stageWeather', 'runExpedition', 'seedCollected',
  'ascentPresentation', 'ascentFrame', 'ascentLive', 'worldCovered',
  'rattusSerial',
  'cairnSerial', 'cairnAttackSerial',
  'mechEventId', 'soloCrew',
  'yeet', 'YEET_SHEET',
  'classShots', 'classFighters', 'runActive', 'pad', 'padAx', 'heldL', 'heldRun', 'lampToggle',
  'sligoMeat', 'sligoPendingSwap',
  'parts', 'fallenPests', 'bloomBeds', 'risen', 'fell',
  'rogueRun', 'rogueMeta', 'gardenPlots', 'gardenSeeds', 'gardenStats',
  'gardenScore',
  'gardenWave', 'gardenRaidT', 'gardenRaidActive',
  'floatKrek',
  'task', 'heldDown', 'heldSpace', 'gardenPress', 'sheet2Ready', 'jumpBuf', 'climb', 'companion', 'IW', 'IH', 'ANCHOR', 'camX', 'camY', 'seedPickups', 'runElapsed', 'runWon', 'holdWater', 'P', 'last', 'menuPaused',
  'activeStageLayout', 'charge', 'coop', 'heldUp', 'heldR', 'dodgeBuf', 'bombs', 'feathers', 'bombCool', 'krekSpawnT',
  'runLoot', 'runEncounters', 'runHazards', 'booms', 'pickupNotice',
  'ctx',
  'bossEvent', 'guardianView', 'worldBanner', 'guideMap', 'guideLabelQueue', 'CHANCE',
  'WALK_V',
  'COMBAT_PROFILES', 'GARDEN_BOSSES', 'PEST_BIRDS',
  'waterRings', 'waterDrops', 'wetPrints', 'waders', 'waterSlots',
  'scorches', 'prints', 'floorsSeen',
];
const functionNames = [
  'listenHaptics', 'setRumble', 'rumble',
  'actorSkills', 'alternateSkill', 'classSkillFeedback', 'drawSkillPip', 'loadoutSkillSpec', 'loadoutSkillState', 'loadoutSkillAllowed', 'loadoutSkillWorld', 'useLoadoutSkill', 'updateOverstay', 'runTimeThreat', 'runRaidLimit', 'raidPressure', 'runRaidInterval', 'runPatrolInterval', 'raidBudget', 'pressureClock', 'makeRat', 'runDamageScale',
  'enemyUnlocked', 'waveEnemyKind', 'WAVES', 'waveKrek', 'summonBossGuard', 'nextRunEnemyKind', 'waveStyle', 'updateGardenFun', 'updateRunDirector', 'makeStageWeather', 'updateStageWeather', 'runPatrolLimit', 'openingRaidT',
  'secretEventFor', 'rollSecrets', 'updateSecrets', 'rollWonders', 'rollMeeting', 'updateWonders', 'updatePuzzle', 'updateMeeting', 'secretStarLive', 'grantWish', 'wonderLog',
  'baseSurfaceY', 'naturalPondNear', 'pondNear', 'pondInBucket', 'pondsInView', 'terrainY', 'nextPond', 'pondDeco', 'populatePond', 'updateSwans', 'spawnFlyers', 'updateFlyers',
  'mycelState', 'mycelPeek', 'mycelCaptureState', 'mycelRestoreState', 'mycelRebaseClocks', 'mycelRefreshClocks', 'mycelCaptureShot', 'mycelRestoreShot', 'mycelCapturePestEvents', 'mycelRestorePestEvents',
  'mycelBuild', 'mycelCleanBuild', 'mycelPrimaryInterval', 'mycelPlantPoint', 'mycelNetwork', 'mycelWetBody', 'mycelWetPoint', 'mycelCanAct', 'mycelPhasePolicy', 'mycelCloudPlacement',
  'mycelPrimary', 'mycelPrimaryWorld', 'mycelPrimaryContact', 'mycelCloud', 'mycelCloudWorld', 'mycelBloom', 'mycelBloomWorld', 'mycelBloomUseful', 'mycelDrift', 'mycelDriftWorld', 'mycelDriftCancelWorld',
  'mycelRestoreCast', 'mycelRestoreContext', 'mycelCastBySerial', 'mycelSetBurnCause', 'mycelBurnContext', 'mycelSlowFactor', 'mycelMotionIntent', 'mycelMovement', 'mycelLanding', 'mycelCancelMotion', 'mycelInterrupt', 'updateMycelCombat',
  'mycelLaunchPose', 'mycelPhysicsPose', 'mycelPhysicsScene', 'mycelProjectStep', 'mycelReplayMotion', 'mycelPhysics',
  'mycelObjectivePoints', 'encounterBlast', 'wonderBlast', 'digBlast', 'digSpots', 'expeditionBlast', 'guardianCoreHit', 'combatObjectives', 'combatRestore', 'combatDamage',
  'updateMycelControls', 'mycelPolicy', 'mycelInputAim', 'mycelMotionContext', 'combatPlotRestore',
  'coopMycelInput', 'coopMycelRequest', 'coopMycelProof', 'coopMycelCaptureProof', 'coopMycelCleanCorrection', 'coopMycelCorrect', 'coopMycelShot', 'coopMycelPest', 'coopMycelObserve', 'coopMycelValidate', 'coopMycelReceiveInput',
  'cairnRootedGround', 'cairnPrimary', 'cairnPrimaryWorld', 'cairnPrimaryInterval', 'cairnStone', 'cairnStoneWorld', 'cairnBrace', 'cairnBraceWorld', 'cairnReleaseBrace', 'cairnReleaseBraceWorld', 'cairnBreakwater', 'cairnBreakwaterWorld', 'cairnInterrupt', 'cairnProtection', 'cairnReducedBite', 'cairnStrike', 'cairnBeginAttack', 'cairnTagHazard', 'cairnContact', 'cairnConsumeAttack', 'cairnSourceFamily', 'updateCairnCombat', 'cairnPatchPoint', 'cairnSupportPoint', 'cairnSupportRoute', 'coopCairnSource', 'coopCairnSourceFamilies', 'coopCairnValidate',
  'cairnState', 'cairnPeek', 'cairnCaptureState', 'cairnRestoreState', 'cairnRebaseClocks', 'cairnRefreshClocks', 'cairnWetBody', 'cairnWetPoint', 'cairnCancelMotion', 'cairnPhasePolicy', 'cairnBraceActive', 'cairnShortenBrace', 'cairnRidgePlacement', 'cairnPestGround', 'cairnPestSlow', 'cairnPestStep', 'cairnPolicy', 'cairnMotionContext', 'cairnInputAim', 'useCairnBurrow', 'classProtection', 'plantProtection', 'bracedMember', 'rootAbsorb', 'highTideDamagePlant', 'predictRat',
  'rememberAscentFrame', 'beginAscentPresentation', 'prepareAscentPresentation', 'drawAscentPresentation', 'cancelAscentPresentation', 'ascentPresentationOffset', 'screenToWorld', 'resize',
  'rattusDirectionalAnchorAim',
  'rattusWetBody', 'rattusWetPoint',
  'wrestlerState', 'rattusCaptureWrestler', 'rattusRestoreWrestler', 'rattusPrimaryWorld', 'rattusLatchStartWorld', 'rattusLatchReleaseWorld', 'rattusDrivingStartWorld', 'rattusDrivingReleaseWorld', 'rattusDrivingCancelWorld', 'rattusStompWorld', 'rattusMotionIntent', 'rattusPhasePolicy', 'rattusMovement', 'rattusLanding', 'rattusCancelMotion', 'rattusKnockbackFactor', 'rattusAbsorbLastSeedDamage', 'updateRattusCombat', 'rattusSelectAnchor', 'rattusRefreshMotion', 'rattusRebaseMotion', 'rattusRebaseHold', 'rattusStompRadius', 'rattusLatch', 'rattusReleaseLatch', 'rattusDrivingStart', 'rattusDrivingRelease', 'rattusDrivingCancel', 'rattusStomp', 'rattusPolicy', 'rattusMotionContext', 'rattusInputActive', 'rattusWake', 'rattusInputAim', 'releaseClassSecondary', 'releaseClassUtility', 'clearRunInput',
  'coopRunnerCorrect', 'coopRunnerValidate', 'coopRunnerObserve', 'coopRunnerKind', 'coopRunnerCleanCorrection',
  'engineerState', 'mechFan', 'mechFanWorld', 'mechOverload', 'mechOverloadWorld', 'updateMechCombat', 'mechCircuitCare', 'mechCaptureEngineer', 'mechRestoreEngineer', 'mechApplyWet', 'mechWetFactor', 'mechUpdateWet', 'mechPrimaryContext', 'mechBombThreat', 'mechBombInterrupted', 'mechBombReward', 'mechWetBonus', 'mechPlanted', 'useClassUtility',
  'ensureCrew', 'updateCompanion', 'companionEnv', 'dispatchWorld', 'dispatchTargets', 'dispatchReady', 'mechDispatch', 'mechFanWater', 'waterGardenPlot', 'waterGardenPlotTick', 'launchBomb', 'explode', 'pestSlow', 'moveEnemyTo', 'updatePestDive', 'ratMove', 'updateHighTideBoss',
  'puff', 'stepDust', 'updateParts', 'drawParts', 'updateFeathers', 'drawFeathers', 'drawPlayer', 'columnFloor', 'bodyShadow', 'drawShadows', 'drawMarks', 'burnFloor',
  'drawPlatforms', 'buildSurfCache', 'stalkInReach', 'growGuideMap', 'guideWay', 'guideRoutes', 'guideFloor', 'guideArrow', 'updateWarp', 'levelGuideObjective', 'rewardGuideObjective', 'guideLines', 'drawGuideLabel', 'beginGuideLabels', 'flushGuideLabels', 'drawGuideStack', 'drawLevelGuide',
  'drawFarAir', 'drawNearAir', 'airColumn', 'findTips', 'drawDrips',
  'WATER_PAINT', 'waterFace', 'waterRow', 'wetFloor', 'updateWater', 'drawWater', 'mirrorWater',
  'floorUnder', 'groundInk', 'drawBlast', 'drawStrike', 'drawSmallArt', 'drawGlow', 'bakeArt', 'dropPest','updateFallenPests','burstKrek', 'exitStalk', 'makeStalk', 'stalkRise', 'updateRise', 'openChoice', 'boonCards', 'guardianFalls', 'drawBlooms', 'drawReturn', 'requestClimb', 'initBossEvent','listenFeet', 'listenFires', 'floorStuff', 'placeCue', 'effectVoice', 'shownGardeners', 'plantLean', 'drawGardenPlots', 'plantHeight', 'plantPush', 'sickColour', 'sickLevel', 'castLight', 'worldLights', 'drawWorldLight', 'lanternPos', 'lightsInView',
  'campaignAtmosphere', 'drawCampaignBackdrop', 'drawCampaignAtmosphere', 'cavernGarden', 'drawClimbSky',
  'updateYeet', 'drawYeet', 'yeetSync', 'yeetArt',
  'pollPads', 'configurePad',
  'drawCharge', 'drawBossBar', 'bossBarY',
  'SMALL_ART', 'drawGuardianNodes', 'drawSpindleSilk', 'drawTrialTargets', 'drawClassShots', 'drawHighTideWorld', 'drawNightRelay',
  'drawKrek', 'drawRoleEnemy', 'drawBirdPest', 'drawCrownForeground', 'gardenBossSpec', 'prepareNativeArt',
  'RELAY_LOCKS', 'relayProfile', 'relayBeam', 'updateNightRelay', 'nightRelayMode',
  'highTidePods', 'HIGH_TIDE_GATES', 'highTideRoutePoint', 'highTideTip', 'highTideBoons', 'highTideSpawnBoss', 'updateHighTideEnemies', 'highTideBossDefeated',
  'HIGH_TIDE', 'highTideMode', 'highTideProfile', 'highTidePlant', 'updateHighTide',
  'lastSeedMode', 'campaignDamageMode', 'gardenerHealthMode', 'seedVital', 'seedDown', 'seedActors', 'damageGardener', 'updateLastSeed', 'lastSeedEnemy', 'drawLastSeedHud', 'updateCampaignHealth', 'campaignEnemyContact',
  'classSkillCooldown', 'updateClassCombat', 'boxerDodge', 'fighterState', 'polgeClinch', 'polgeClinchWorld', 'polgeAvoidedWarning', 'polgeUtilityReady', 'polgePunch', 'polgeFlurryWorld', 'combatLineClear', 'classAttackCooldown', 'updateRunHazards', 'updateHazardContact', 'addRunHazard', 'polgeEnemyWarning', 'finishRatBite', 'updateRat', 'updateEnemyRole', 'updateStageBoss', 'dodgeSweep', 'useClassSecondary',
  'SLIGO_LIFE', 'sligoColony', 'sligoBody', 'sligoFeed', 'sligoHeight', 'sligoMass', 'spawnSligoMeat', 'updateSligoLife', 'requestSligoSwap',
  'chargeStart', 'chargeRelease', 'updateCharge', 'finalizeRogueRun', 'runResultInfo', 'setEffectsVolume',
  'beginCoop', 'coopInput', 'coopDodgeContact', 'coopState', 'coopCapture', 'coopPlain', 'coopDepart', 'coopAvatar', 'stopCoop',
  'chooseRoguePerk', 'redrawRogueChoice', 'offerRogueChoice', 'renderRogueChoice', 'grantRogueLevel', 'grantRogueXP', 'coopOffer', 'coopChoose', 'coopRedraw',
  'readInput', 'crouchGardenAction', 'requestClimb', 'ensureCompanion', 'spawnLooseSeeds', 'coopRoster', 'coopJoin', 'drawResultScene', 'endRogueRun', 'winRogueRun', 'resetRogueRun', 'updateRunCompetition',
  'updatePlayer', 'doJump', 'requestDodge', 'throwBomb', 'updateBombs', 'makeKrek', 'updateKrek', 'waterAt',
  'harvestGardenPlot', 'saveGarden',
  'frame', 'surfaceY', 'seedBucketSpawn', 'recordGardenPlant', 'enterLevel',
  'initRunStage', 'interactEncounter', 'updateEncounters', 'damagePest', 'scarePest', 'makeHollowCrown', 'makeStageBoss', 'levelCleared',
  'dropRaidReward', 'drawRunLoot', 'giftSpots', 'walkFloor', 'fireflyTrail', 'openLights', 'nearestLight', 'drawFireflies', 'lightFirefly', 'updateFirefly', 'lightSparks', 'lightsCarry', 'bodyFloorY', 'claimRunItem',
  'updateHollowCrown', 'crownEnterPhase', 'hollowCrownDamage', 'crownBeginAttack', 'crownWave', 'crownLaneVolley', 'crownOrbitVolley',
  'guardianBlast', 'updateRunHazards', 'updateHazardContact', 'runHazardTouches', 'interactBossEvent', 'guardianRecovery', 'enemyDistance',
  'biteGarden', 'plantProtection', 'fighterState',
  'stageLayout', 'pictureLayout', 'sceneRoomCamera', 'levelOriginX',
  'collectSeed', 'updateSeedPickups',
  'beginClimb',
  'useClassSkill', 'mossSlam', 'braceShove',
  'SLIGO_KINDS', 'plantGardenSeed',
  'drawGardenScene', 'buildSurfCache', 'drawGround', 'drawBiomeSoil', 'plantFalls', 'liveBoss', 'plantCollection', 'lastChance', 'chanceSeconds', 'seedReviveNearby', 'drawRunHud', 'hudBoonRows', 'levelTallyLayout', 'showRunResult', 'playerSupportY', 'playerWetAt', 'updateGarden', 'startGardenGuardian', 'giftFall', 'updateHands', 'drawRunExploration',
];
const exposure = `\nglobalThis.game = {${functionNames.join(',')}};\n` +
  stateNames.map(name => `Object.defineProperty(game, '${name}', {
    get() { return ${name}; }, set(value) { ${name} = value; }
  });`).join('\n');
const instrumented = source.replace(/\}\)\(\);\s*$/, `${exposure}\n})();`);

// An AudioContext that only notes the pitch every tone starts at, and the pitch of every noise.
function fakeAudio(tones, noises = []) {
  const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, node = () => ({ gain: param, Q: param, frequency: param, threshold: param, knee: param, ratio: param, attack: param, release: param, connect() {}, disconnect() {}, start() {}, stop() {} });
  let now = 0;
  return class {
    state = 'running'; sampleRate = 8000; resume() {}
    get currentTime() { return now += 1; }
    createOscillator() { return { ...node(), frequency: { ...param, setValueAtTime(pitch) { tones.push(pitch); } } }; }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createGain() { return node(); } createBiquadFilter() { return { ...node(), frequency: { ...param, setValueAtTime(pitch) { noises.push(pitch); } } }; } createDynamicsCompressor() { return node(); } createBufferSource() { return node(); }
  };
}

function loadGame(saved = {}) {
  const storage = new Map(Object.entries(saved));
  storage.set('max-fuglesprenger-rogue-intro-v6', '1');
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); },
  };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      if (key === 'measureText') return text => ({ width: text.length * 5 });
      return () => {};
    },
  });
  function element(tag = 'div') {
    let innerHTML = '';
    const result = {
      tagName: tag.toUpperCase(), style: {}, children: [], textContent: '',
      listeners: {}, attributes: {}, width: 320, height: 180,
      addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); },
      setAttribute(key, value) { this.attributes[key] = value; },
      getAttribute(key) { return this.attributes[key] ?? null; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
      replaceChildren(...children) { this.children = children; },
      querySelectorAll(selector) {
        const descendants = this.children.flatMap(child => [child, ...child.querySelectorAll('*')]);
        return descendants.filter(child => selector === '*' ||
          (selector.startsWith('[') ? selector.slice(1, -1) in child.attributes :
            child.tagName === selector.toUpperCase()));
      },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; },
      setPointerCapture() {}, releasePointerCapture() {}, focus() { document.activeElement = this; },
      classList: { add() {}, remove() {}, toggle() {} },
    };
    Object.defineProperty(result, 'innerHTML', {
      get() { return innerHTML; },
      set(value) { innerHTML = value; this.children = []; },
    });
    return result;
  }
  const elements = new Map();
  const document = {
    hidden: false, body: element(),
    getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); },
    createElement: element,
    addEventListener(name, fn) { (docListeners[name] ||= []).push(fn); },
  };
  let now = 10000;
  const timers = [], listeners = {}, docListeners = {}, images = [];
  const sandbox = {
    document, localStorage, console,
    Image: class { constructor() { this.complete = false; this.naturalWidth = 0; images.push(this); } },
    performance: { now: () => now },
    setTimeout(callback, delay) { timers.push({ callback, delay }); return timers.length; },
    clearTimeout() {}, setInterval() {}, clearInterval() {},
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    getComputedStyle() { return { paddingTop: '0px' }; },
    innerWidth: 960, innerHeight: 540, devicePixelRatio: 1, MaxScreenAspect: saved.__screenAspect === undefined ? 0 : saved.__screenAspect,
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
  };
  sandbox.window = sandbox;
  if (Number.isInteger(saved.__randomSeed)) {
    let seed = saved.__randomSeed >>> 0;
    sandbox.Math = Object.create(Math);
    sandbox.Math.random = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'build-paths.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'max-classes.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'stage-layout.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'garden-places.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'campaign-architecture.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'stage-expeditions.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'guardian-sites.js'), 'utf8'), sandbox);
  const pics = path.join(__dirname, '..', 'levels-v1'); if (saved.__pictures && fs.existsSync(pics)) for (const f of fs.readdirSync(pics).filter(n => n.endsWith('.js'))) vm.runInNewContext(fs.readFileSync(path.join(pics, f), 'utf8'), sandbox);
  if (saved.__scenes) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'scene-levels-data.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'levels-data.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'turtle-garden-art-data.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'turtle-garden-data.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'turtle-garden-art.js'), 'utf8'), sandbox);
  if (saved.__levelData !== undefined) sandbox.MaxLevelData = saved.__levelData;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'levels.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'companion.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'high-tide-map.js'), 'utf8'), sandbox);
  if (saved.__masterMap !== undefined) {
    sandbox.MaxMasterRoom = true;
    sandbox.MaxMasterMapData = saved.__masterMap;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'master-map.js'), 'utf8'), sandbox);
  }
  vm.runInNewContext(instrumented, sandbox, { filename: 'index.html', timeout: 2000 });
  return {
    game: sandbox.game, document, elements, storage, timers, images, window: sandbox,
    key(type, key, repeat = false) { for (const fn of listeners[type] || []) fn({ type, key, repeat, preventDefault() {} }); },
    emit(type, more) { for (const fn of [...(listeners[type] || []), ...(docListeners[type] || [])]) fn({ type, preventDefault() {}, ...more }); },
    pointer(type, x, y, pointerId = 1) { for (const fn of elements.get('stage').listeners[type] || []) fn({ type, clientX: x, clientY: y, pointerId, pointerType: 'touch', preventDefault() {} }); },
    advance(ms) { now += ms; },
    reload() { return loadGame(Object.fromEntries(storage)); },
    tick(ms = 16) { now += ms; sandbox.game.frame(now); },
  };
}

function plot(overrides = {}) {
  return {
    x: 0, kind: 0, growth: 1, moisture: .2, health: 1,
    pulse: 0, hit: 0, age: 0, dead: 0, seed: 42, seedMark: 0,
    ...overrides,
  };
}

// A garden guardian falls in three acts, each ended by a hit into an opening.
function fell(g, k) {
  for (; k.hp > 0; k.phase++) { k.exposed = 1; g.damagePest(k, 1e6, k.x); if (k.phase > 3) throw new Error('the guardian outlived its last act'); }
}

module.exports = { loadGame, plot, fell, fakeAudio };
