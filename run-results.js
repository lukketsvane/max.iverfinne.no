(function () {
  'use strict';
  var KEY = 'max-finished-gardens-v1', pending = {}, lastError = '';
  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16); });
  }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function valid(record) { return record && typeof record.id === 'string' && Array.isArray(record.plants); }
  function runInfo(value, classId, mode) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    var info = {}, builds = window.MaxBuilds;
    classId = classId === 'moss' ? 'runner' : classId;
    if (!builds || typeof builds.catalogue !== 'function' || typeof builds.max !== 'function') builds = null;
    if (['easy', 'medium', 'hard', 'insane'].indexOf(value.difficulty) >= 0) info.difficulty = value.difficulty;
    if (typeof value.level === 'number' && Number.isFinite(value.level) && value.level >= 1) info.level = Math.min(10000, Math.floor(value.level));
    if (value.skills && typeof value.skills === 'object' && !Array.isArray(value.skills)) {
      info.skills = {};
      ['secondary', 'special'].forEach(function (slot) {
        var id = value.skills[slot];
        if (typeof id === 'string' && /^[a-z0-9-]{1,32}$/.test(id)) info.skills[slot] = id;
      });
      if (window.MaxSkillLoadouts && typeof window.MaxSkillLoadouts.clean === 'function') info.skills = window.MaxSkillLoadouts.clean(classId, info.skills);
    }
    if (value.boons && typeof value.boons === 'object' && !Array.isArray(value.boons)) {
      info.boons = {};
      var catalogue = builds && builds.catalogue(classId, mode), allowed = catalogue && catalogue.map(function (boon) { return boon.id; });
      Object.keys(value.boons).slice(0, 64).forEach(function (id) {
        var rank = value.boons[id];
        if (!/^[a-z0-9-]{1,32}$/.test(id) || allowed && allowed.indexOf(id) < 0 || typeof rank !== 'number' || !Number.isFinite(rank) || rank < 1) return;
        info.boons[id] = Math.min(builds ? builds.max(id) : 99, Math.floor(rank));
      });
    }
    if (value.traits && typeof value.traits === 'object' && !Array.isArray(value.traits)) {
      info.traits = {};
      ['feathers', 'embers', 'dew'].forEach(function (id) {
        var rank = value.traits[id];
        if (typeof rank === 'number' && Number.isFinite(rank) && rank > 0) info.traits[id] = Math.min(99, Math.floor(rank));
      });
    }
    return Object.keys(info).length ? info : null;
  }
  function read() {
    var records = [], raw;
    try {
      raw = window.localStorage.getItem(KEY);
      if (raw) {
        var data = JSON.parse(raw);
        var entries = Array.isArray(data) ? data : data.version === 1 && data.runs;
        if (!Array.isArray(entries) || !entries.every(valid)) throw new Error('Unknown garden archive');
        records = entries.map(function (entry, i) { if (!entry.number) entry.number = i + 1; return entry; });
      }
      lastError = '';
    } catch (_) { lastError = 'This browser could not read your saved gardens.'; }
    Object.keys(pending).forEach(function (id) {
      if (!records.some(function (record) { return record.id === id; })) records.push(pending[id]);
    });
    return records;
  }
  function save(options) {
    options = options || {};
    var records = read(), at = records.findIndex(function (entry) { return entry.id === options.id; }), record = records[at];
    // Lost here while cut off from the others, the same run may go on.
    if (!record || options.seconds > record.seconds) {
      record = {
        id: options.id || uuid(),
        number: record ? record.number : records.reduce(function (n, entry) { return Math.max(n, entry.number || 0); }, 0) + 1,
        finishedAt: new Date().toISOString(), won: !!options.won, mode: ['last-seed', 'high-tide', 'night-relay'].indexOf(options.mode) >= 0 ? options.mode : 'garden', ascent: Math.max(0, Math.min(Math.max(480,+options.goal||480), +options.ascent || 0)), goal: options.mode === 'high-tide' ? Math.max(480,+options.goal||480) : 0, plantSeconds: Math.max(0, +options.plantSeconds || 0),
        world: Math.max(1, Math.floor(+options.world || 1)), wave: Math.max(0, Math.floor(+options.wave || 0)),
        seconds: Math.max(0, +options.seconds || 0), classId: options.classId || null, skinId: options.skinId || null,
        passes: Math.max(0, Math.floor(+options.passes || 0)), resets: Math.max(0, Math.floor(+options.resets || 0)), light: Math.max(0, Math.min(100, +options.light || 0)), reason: typeof options.reason === 'string' ? options.reason.slice(0,80) : '',
        ownerId: options.ownerId || null, name: options.name || null,
        plants: copy(Array.isArray(options.plants) ? options.plants : [])
      };
      var captured = runInfo(options.runInfo, record.classId, record.mode);
      if (captured) record.runInfo = captured;
      if (at < 0) records.push(record); else records[at] = record;
      pending[record.id] = record;
    }
    var persisted = false;
    if (!lastError) {
      try { window.localStorage.setItem(KEY, JSON.stringify({ version: 1, runs: records })); pending = {}; persisted = true; }
      catch (_) { lastError = 'This garden is available now, but this browser could not save it. Keep this tab open to retain it.'; }
    }
    return { record: copy(record), persisted: persisted, error: lastError };
  }
  window.MaxRunRecords = {
    save: save, uuid: uuid, storageKey: KEY,
    getAll: function () { return copy(read()).sort(function (a, b) { return b.number - a.number; }); },
    get: function (id) { var found = read().find(function (record) { return record.id === id; }); return found ? copy(found) : null; },
    status: function () { return { persisted: !Object.keys(pending).length && !lastError, error: lastError }; }
  };
  var PAGE_SIZE = 24, RECORD_PAGE_SIZE = 6;
  var panel, title, subtitle, header, footer, scene, bouquet, collection, gallery, previous, next, pageLabel;
  var details, retry, recordsButton, menuButton, inspectButton, empty, recordsView, recordsList, recordsPrevious, recordsNext, recordsLabel, storageNotice;
  var identityLine, buildDetails, buildToggle, buildContent;
  var run, originRun, callbacks, page = 0, originPage = 0, recordPage = 0, previousFocus;
  var localTab, onlineTab, archiveInfo, publishBox, publishButton, publishStatus, saveNotice;
  var recordSource = 'local', onlineRecords = [], onlineOffset = 0, onlineLoading = false, onlineError = '', requestSerial = 0, published = {};
  var visiblePlants = [], visibleRecords = [], labels = [], font = new Image();
  font.onload = function () { labels.forEach(paintLabel); layout(); };
  font.src = 'assets/results-native/sprites/font-5x7.png';
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function count(n, fallback) { return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback; }
  function elapsed(record) { var seconds = count(record.seconds, 0); return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
  function classDefinition(record) {
    var id = record.classId === 'moss' ? 'runner' : record.classId;
    return window.MaxClasses && Array.isArray(window.MaxClasses.all) && window.MaxClasses.all.find(function (entry) { return entry.id === id; });
  }
  function identity(record) {
    var info = runInfo(record.runInfo, record.classId, record.mode), cls = classDefinition(record), parts = [];
    if (cls) parts.push(cls.name);
    if (info && info.difficulty) parts.push(info.difficulty[0].toUpperCase() + info.difficulty.slice(1));
    if (!record.mode || record.mode === 'garden') parts.push('Garden ' + count(record.world, 1));
    else if (record.mode === 'last-seed') parts.push('Wave ' + count(record.wave, 0));
    parts.push(elapsed(record));
    return parts.join(' · ');
  }
  function summary(record) {
    var seconds = count(record.seconds, 0), elapsed = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    if (record.mode === 'night-relay') return 'Night Relay · ' + count(record.wave, 0) + '/3 locks · ' + count(record.passes, 0) + ' handoffs · ' + elapsed + ' · ' + count(record.light, 0) + '% light';
    if (record.mode === 'high-tide') return 'High Tide · ' + (record.won ? 'Escaped' : 'Drowned') + ' · ' + count(record.ascent, 0) + '/'+count(record.goal,480)+' · ' + elapsed;
    if (record.mode === 'last-seed') return 'Last Seed · Wave ' + count(record.wave, 0) + ' · ' + elapsed + ' · Plant alive ' + count(record.plantSeconds, 0) + 's';
    return record.plants.length + (record.plants.length === 1 ? ' plant' : ' plants') + ' · World ' + count(record.world, 1) + ' · ' + elapsed;
  }
  function renderBuild() {
    var info = runInfo(run.runInfo, run.classId, run.mode), cls = classDefinition(run);
    setLabel(identityLine, identity(run));
    var hasBuild = info && (info.level != null || info.skills || info.boons || info.traits);
    buildDetails.open = false; buildDetails.hidden = !hasBuild;
    labels = labels.filter(function (entry) { return entry.node === identityLine || !buildContent.contains(entry.node); });
    buildContent.replaceChildren();
    if (!hasBuild) return;
    var reached = ['Level ' + info.level].filter(function () { return info.level != null; });
    if (!run.mode || run.mode === 'garden') reached.push('Wave ' + count(run.wave, 0));
    if (reached.length) buildContent.appendChild(pixelElement('p', 'run-results-build-progress', reached.join(' · ')));
    if (info.skills && cls && window.MaxSkillLoadouts && typeof window.MaxSkillLoadouts.options === 'function') {
      var kit = window.MaxSkillLoadouts.options(cls.id), equipped = el('ul', 'run-results-equipped');
      ['secondary', 'special'].forEach(function (slot) {
        var choice = kit[slot] && kit[slot].find(function (option) { return option[0] === (info.skills[slot] || 'base'); });
        if (choice) equipped.appendChild(pixelElement('li', '', (slot === 'secondary' ? 'Secondary' : 'Special') + ' · ' + choice[1]));
      });
      if (equipped.children.length) buildContent.append(pixelElement('h2', '', 'Equipped'), equipped);
    }
    if (info.boons && cls && window.MaxBuilds && typeof window.MaxBuilds.catalogue === 'function') {
      var builds = window.MaxBuilds, baseline = typeof window.MaxClasses.perks === 'function' ? window.MaxClasses.perks(cls.id) : { robot: cls.id === 'mech' ? 1 : 0 }, boons = builds.catalogue(cls.id, run.mode).filter(function (boon) { return (info.boons[boon.id] || 0) > (baseline[boon.id] || 0); });
      boons.sort(function (a, b) { return !!b.needs - !!a.needs || (info.boons[b.id] || 0) - (info.boons[a.id] || 0); });
      buildContent.appendChild(pixelElement('h2', '', 'Chosen boons'));
      if (boons.length) {
        var list = el('ul', 'run-results-boons');
        boons.forEach(function (boon) {
          var rank = info.boons[boon.id] - (baseline && baseline[boon.id] || 0);
          list.appendChild(pixelElement('li', boon.needs ? 'run-results-signature' : '', boon.name + (rank > 1 ? ' ×' + rank : '')));
        });
        buildContent.appendChild(list);
      } else buildContent.appendChild(pixelElement('p', '', 'No boons chosen.'));
    }
    if (info.traits) {
      var traits = [], names = { feathers: 'Feathers', embers: 'Embers', dew: 'Dew' };
      Object.keys(names).forEach(function (id) { if (info.traits[id]) traits.push(names[id] + ' ×' + info.traits[id]); });
      if (traits.length) buildContent.append(pixelElement('h2', '', 'Gathered'), pixelElement('p', '', traits.join(' · ')));
    }
  }
  function onlinePageSize() { return window.MaxGardenLeaderboard && window.MaxGardenLeaderboard.pageSize || 20; }
  function paintLabel(entry) {
    if (!font.complete || !font.naturalWidth) return;
    var str = entry.text.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), lines = [str];
    if (entry.wrapped) {
      var dpr = window.devicePixelRatio || 1, scale = Math.max(1, Math.floor(2 * dpr)) / dpr;
      var width = entry.node.clientWidth || Math.max(100, Math.min(520, window.innerWidth - 80));
      var limit = Math.max(4, Math.floor(width / (6 * scale))), line = ''; lines = [];
      str.split(/\s+/).forEach(function (word) {
        while (word.length > limit) { if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, limit)); word = word.slice(limit); }
        if (!word) return;
        if (line && line.length + word.length + 1 > limit) { lines.push(line); line = ''; }
        line += (line ? ' ' : '') + word;
      });
      if (line) lines.push(line); if (!lines.length) lines.push('');
    }
    var c = entry.canvas;
    c.width = Math.max(1, Math.max.apply(null, lines.map(function (line) { return line.length; })) * 6 - 1);
    c.height = lines.length * 9 - 2;
    var x = c.getContext('2d'); if (!x) return;
    x.clearRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
    lines.forEach(function (line, row) {
      for (var i = 0; i < line.length; i++) {
        var ch = line[i], px = i * 6, py = row * 9;
        // Use the same native glyphs as pixel-text.mjs, including Pølge's name.
        if (ch === 'Ø') {
          x.fillStyle = '#e8e4d8';
          ['01110','11001','11011','10101','11011','10011','01110'].forEach(function (bits, y) { for (var col = 0; col < 5; col++) if (bits[col] === '1') x.fillRect(px + col, py + y, 1, 1); });
        } else if (ch === '·') { x.fillStyle = '#e8e4d8'; x.fillRect(px + 2, py + 3, 1, 1); }
        else {
          var code = (ch === '×' ? 'X' : ch).charCodeAt(0) - 32;
          if (code >= 0 && code < 64) x.drawImage(font, code % 16 * 6, Math.floor(code / 16) * 8, 5, 7, px, py, 5, 7);
        }
      }
    });
    if (entry.wrapped) {
      x.globalCompositeOperation = 'source-in'; x.fillStyle = window.getComputedStyle(entry.node).color || '#e8e4d8'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over';
    }
    entry.node.classList.add('pixel-ready');
  }
  function label(node, text, wrapped) {
    var c = el('canvas', 'pixel-label'); c.width = text.length * 6 - 1; c.height = 7; c.setAttribute('aria-hidden', 'true');
    node.append(c, el('span', 'pixel-copy', text));
    var entry = { node: node, canvas: c, text: text, wrapped: !!wrapped }; labels.push(entry); paintLabel(entry);
    return entry;
  }
  function setLabel(node, text) {
    var entry = labels.find(function (item) { return item.node === node; });
    entry.text = text; entry.canvas.width = text.length * 6 - 1; node.querySelector('.pixel-copy').textContent = text; paintLabel(entry);
  }
  function pixelElement(tag, cls, text) { var node = el(tag, cls); label(node, text, true); return node; }
  function button(text, cls, action) {
    var b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', text); label(b, text.toUpperCase()); b.addEventListener('click', action); return b;
  }
  function navButton(text, direction, action) {
    var b = el('button', 'run-results-page', direction); b.type = 'button'; b.setAttribute('aria-label', text); b.addEventListener('click', action); return b;
  }
  function close() { var action = callbacks && callbacks.onMenu; hide(); if (typeof action === 'function') action(); }
  function create() {
    if (panel) return;
    panel = el('section', 'run-results'); panel.id = 'runResults'; panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'runResultsTitle');
    scene = el('canvas', 'run-results-scene'); scene.setAttribute('aria-hidden', 'true'); bouquet = el('canvas');
    header = el('header', 'run-results-header');
    title = el('h1'); title.id = 'runResultsTitle'; title.tabIndex = -1; label(title, 'GAME OVER');
    subtitle = el('p', 'run-results-subtitle'); label(subtitle, 'WHAT YOU GREW');
    empty = el('p', 'run-results-empty', 'Your next garden starts with one seed.');
    inspectButton = button('View every plant', 'run-results-inspect', function () { showCollection(true); });
    setLabel(inspectButton, 'EVERY PLANT');
    buildDetails = el('details', 'run-results-build');
    buildToggle = el('summary'); buildToggle.setAttribute('aria-label', 'Your build'); label(buildToggle, 'BUILD +');
    buildContent = el('div', 'run-results-build-content');
    buildDetails.append(buildToggle, buildContent);
    buildDetails.addEventListener('toggle', function () { setLabel(buildToggle, buildDetails.open ? 'BUILD -' : 'BUILD +'); layout(); });
    header.append(title, subtitle, empty, inspectButton);
    collection = el('div', 'run-results-collection'); collection.hidden = true;
    var h = el('h2'); label(h, 'EVERY PLANT'); h.tabIndex = -1;
    details = el('p', 'run-results-details run-results-identity'); identityLine = details;
    label(details, ' ', true);
    gallery = el('ol', 'run-results-garden'); gallery.setAttribute('aria-label', 'Every plant you grew this run');
    var back = button('Back to garden', 'run-results-back', function () { showCollection(false); });
    collection.append(h, details, buildDetails, gallery, back);
    footer = el('footer', 'run-results-footer');
    var nav = el('nav', 'run-results-pages'); nav.setAttribute('aria-label', 'Browse all bouquets');
    previous = navButton('Previous bouquet', '‹', function () { changePage(-1); });
    next = navButton('Next bouquet', '›', function () { changePage(1); });
    pageLabel = el('span'); pageLabel.setAttribute('role', 'status'); pageLabel.setAttribute('aria-live', 'polite'); nav.append(previous, pageLabel, next);
    var actions = el('div', 'run-results-actions');
    retry = button('Play again', 'run-results-retry', function () {
      if (!callbacks || retry.disabled) return;
      var action = callbacks.onRetry; retry.disabled = true; hide(); if (typeof action === 'function') action();
    });
    recordsButton = button('Garden records', 'run-results-records', openRecords);
    publishBox = el('div', 'run-results-publish');
    publishButton = button('Add bouquet', '', publishRun);
    publishStatus = el('p', 'run-results-publish-status'); publishStatus.setAttribute('role', 'status'); publishStatus.hidden = true;
    publishBox.append(publishButton, publishStatus);
    saveNotice = el('p', 'run-results-publish-status'); saveNotice.setAttribute('role', 'status');
    actions.append(retry, recordsButton); footer.append(publishBox, saveNotice, nav, actions);
    recordsView = el('div', 'run-results-archive'); recordsView.hidden = true;
    var archiveTitle = el('h2', '', 'Your gardens'); archiveTitle.id = 'runRecordsTitle'; archiveTitle.tabIndex = -1;
    archiveInfo = el('p', 'run-results-archive-info', 'Finished runs on this device. Each bouquet is what you grew.');
    var sources = el('div', 'run-results-sources'); sources.setAttribute('aria-label', 'Garden records source');
    localTab = button('Saved gardens', '', function () { selectSource('local'); });
    onlineTab = button('Leaderboard', '', function () { selectSource('online'); }); sources.append(localTab, onlineTab);
    storageNotice = el('p', 'run-results-storage'); storageNotice.setAttribute('role', 'status');
    recordsList = el('ol', 'run-results-entries'); recordsList.setAttribute('aria-label', 'Saved gardens');
    var recordNav = el('nav', 'run-results-pages'); recordNav.setAttribute('aria-label', 'Browse all saved runs');
    recordsPrevious = navButton('Previous gardens', '‹', function () { changeRecordPage(-1); });
    recordsNext = navButton('Next gardens', '›', function () { changeRecordPage(1); });
    recordsLabel = el('span'); recordsLabel.setAttribute('role', 'status'); recordsLabel.setAttribute('aria-live', 'polite'); recordNav.append(recordsPrevious, recordsLabel, recordsNext);
    var archiveBack = button('Back', 'run-results-back', leaveRecords);
    recordsView.append(archiveTitle, archiveInfo, sources, storageNotice, recordsList, recordNav, archiveBack);
    menuButton = button('Menu', 'run-results-menu', close);
    panel.append(scene, header, collection, footer, recordsView, menuButton);
    panel.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); if (buildDetails.open) { buildDetails.open = false; buildToggle.focus(); } else if (!recordsView.hidden) leaveRecords(); else if (!collection.hidden) showCollection(false); else if (!originRun || run !== originRun) openRecords(); else close(); return; }
      if (event.key !== 'Tab') return;
      var controls = Array.from(panel.querySelectorAll('button:not(:disabled), summary')).filter(function (n) { return n.getClientRects().length; });
      if (!controls.length) return;
      var i = controls.indexOf(document.activeElement);
      if (event.shiftKey && i <= 0) { event.preventDefault(); controls[controls.length - 1].focus(); }
      else if (!event.shiftKey && (i < 0 || i === controls.length - 1)) { event.preventDefault(); controls[0].focus(); }
    });
    panel.addEventListener('keyup', function (event) { event.stopPropagation(); });
    document.body.appendChild(panel); window.addEventListener('resize', layout);
  }
  function showCollection(show) {
    buildDetails.open = false;
    collection.hidden = !show; panel.classList.toggle('show-collection', show);
    inspectButton.setAttribute('aria-expanded', String(show));
    if (show) { layout(); collection.scrollTop = 0; collection.querySelector('h2').focus({ preventScroll: true }); }
    else inspectButton.focus({ preventScroll: true });
  }
  function layout() {
    if (!panel || panel.hidden) return;
    var dpr = window.devicePixelRatio || 1, w = window.innerWidth, h = window.innerHeight;
    var scale = Math.max(2, Math.round(Math.min(w * dpr, h * dpr) / 150));
    scene.width = Math.ceil(w * dpr / scale); scene.height = Math.ceil(h * dpr / scale);
    scene.style.width = '100%'; scene.style.height = '100%';
    labels.forEach(function (entry) {
      if (entry.wrapped) paintLabel(entry);
      var desired = entry.wrapped ? 2 : entry.node === title ? Math.min(w * .76 / entry.canvas.width, 11) : w < 600 ? 2 : 3;
      var pixel = Math.max(1, Math.floor(desired * dpr)) / dpr;
      entry.canvas.style.width = entry.canvas.width * pixel + 'px'; entry.canvas.style.height = entry.canvas.height * pixel + 'px';
    });
    redraw();
  }
  function paintBouquet(canvas, plants, bundle) {
    if (window.MaxBouquet && callbacks && typeof callbacks.drawPlant === 'function') window.MaxBouquet.render(canvas, plants, { drawPlant: callbacks.drawPlant, bundle: bundle, capacity: PAGE_SIZE });
  }
  function redraw() {
    if (!panel || panel.hidden || !callbacks) return;
    if (run) paintBouquet(bouquet, run.plants, page);
    else paintBouquet(bouquet, [], 0);
    if (callbacks.drawScene) {
      var sceneBox = scene.getBoundingClientRect(), footerBox = footer.getBoundingClientRect();
      var groundLimit = !footer.hidden && scene.height > scene.width && sceneBox.height > 0 && footerBox.height > 0 ? Math.floor((footerBox.top - sceneBox.top) * scene.height / sceneBox.height) - 6 : undefined;
      callbacks.drawScene(scene, bouquet, run, groundLimit);
    }
    if (!recordsView.hidden) visibleRecords.forEach(function (entry) { paintBouquet(entry.canvas, entry.record.plants, 0); });
    if (!collection.hidden && callbacks.drawPlant) visiblePlants.forEach(function (entry) {
      var ctx = entry.canvas.getContext('2d'); if (ctx) { ctx.clearRect(0, 0, 64, 96); ctx.imageSmoothingEnabled = false; }
      callbacks.drawPlant(entry.canvas, entry.plant);
    });
  }
  function renderPage() {
    if (!run) return;
    var start = page * PAGE_SIZE, end = Math.min(start + PAGE_SIZE, run.plants.length);
    gallery.replaceChildren(); gallery.start = start + 1; visiblePlants = [];
    for (var i = start; i < end; i++) {
      var p = run.plants[i], item = el('li', 'run-results-plant'); item.dataset.plantId = String(p.id);
      item.setAttribute('aria-label', 'Plant ' + p.id + ', kind ' + p.kind + ', growth ' + p.growth + (p.stalk ? ', beanstalk' : ''));
      var c = el('canvas'); c.width = 64; c.height = 96; c.setAttribute('aria-hidden', 'true');
      item.append(c, el('span', 'run-results-plant-id', String(p.id))); gallery.appendChild(item); visiblePlants.push({ canvas: c, plant: p });
    }
    empty.hidden = !!run.plants.length; inspectButton.hidden = !run.plants.length || run.mode === 'high-tide';
    empty.textContent = run.mode === 'night-relay' ? run.reason || (run.won ? 'Everyone made it home.' : 'The light went out.') : 'Your next garden starts with one seed.';
    previous.parentNode.hidden = run.plants.length <= PAGE_SIZE;
    previous.disabled = page === 0; next.disabled = end >= run.plants.length;
    pageLabel.textContent = 'Bouquet ' + (page + 1) + ' of ' + Math.max(1, Math.ceil(run.plants.length / PAGE_SIZE));
    setLabel(details, identity(run)); redraw();
  }
  function changePage(direction) {
    page = Math.max(0, Math.min(Math.max(0, Math.ceil(run.plants.length / PAGE_SIZE) - 1), page + direction)); renderPage();
    if (document.activeElement === next && next.disabled) previous.focus();
    else if (document.activeElement === previous && previous.disabled) next.focus();
  }
  function renderRecords() {
    var remote = recordSource === 'online', records = remote ? onlineRecords : window.MaxRunRecords.getAll();
    recordPage = Math.max(0, Math.min(recordPage, Math.max(0, Math.ceil(records.length / RECORD_PAGE_SIZE) - 1)));
    var start = recordPage * RECORD_PAGE_SIZE, end = Math.min(start + RECORD_PAGE_SIZE, records.length);
    recordsList.replaceChildren(); visibleRecords = [];
    recordsList.start = (remote ? onlineOffset : start) + 1;
    localTab.setAttribute('aria-pressed', String(!remote)); onlineTab.setAttribute('aria-pressed', String(remote));
    recordsView.querySelector('h2').textContent = remote ? 'Leaderboard' : 'Your gardens';
    archiveInfo.textContent = remote ? 'Each player’s best garden. Every bouquet comes from a completed run.' : 'Finished runs on this device. Each bouquet is what you grew.';
    if (!records.length) recordsList.appendChild(el('li', 'run-results-no-records', remote ? onlineLoading ? 'Loading gardens…' : onlineError || 'No bouquets have been added yet.' : 'Your finished gardens will appear here.'));
    (remote ? records : records.slice(start, end)).forEach(function (record) {
      var item = el('li', 'run-results-entry'); item.dataset.runId = record.id;
      var identity = window.MaxGardenLeaderboard && window.MaxGardenLeaderboard.identity();
      var name = remote ? record.name + (identity && identity.id === record.ownerId ? ' · YOU' : '') : record.won ? 'Garden grown' : '';
      var open = el('button', 'run-results-open'); open.type = 'button'; open.setAttribute('aria-label', 'View ' + (name ? name + ': ' : '') + summary(record));
      var c = el('canvas', 'run-results-thumbnail'); c.width = 96; c.height = 96; c.setAttribute('aria-hidden', 'true');
      var text = el('span', 'run-results-entry-copy');
      text.append(el('strong', '', remote ? name + (record.won ? ' · Garden grown' : '') : name || summary(record)));
      if (remote || name) text.append(el('span', '', summary(record)));
      var date = new Date(record.finishedAt); if (Number.isFinite(date.getTime())) text.appendChild(el('time', '', date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })));
      if (record.plants.length > PAGE_SIZE) text.appendChild(el('span', 'run-results-bundle-count', Math.ceil(record.plants.length / PAGE_SIZE) + ' bouquets · view every plant'));
      open.append(c, text); open.addEventListener('click', function () { showSaved(record); }); item.appendChild(open); recordsList.appendChild(item);
      visibleRecords.push({ canvas: c, record: record });
    });
    recordsPrevious.parentNode.hidden = remote ? !onlineOffset && records.length < onlinePageSize() : records.length <= RECORD_PAGE_SIZE;
    recordsPrevious.disabled = onlineLoading || (remote ? onlineOffset === 0 : recordPage === 0); recordsNext.disabled = onlineLoading || (remote ? records.length < onlinePageSize() : end >= records.length);
    recordsLabel.textContent = remote ? records.length ? 'Gardens ' + (onlineOffset + 1) + '–' + (onlineOffset + records.length) : 'No more gardens' : records.length ? 'Gardens ' + (start + 1) + '–' + end + ' of ' + records.length : 'No saved gardens';
    var status = window.MaxRunRecords.status(); storageNotice.textContent = status.error || (status.persisted ? '' : 'This garden is available in this tab, but has not been saved by this browser.'); storageNotice.hidden = !storageNotice.textContent;
    redraw();
  }
  function changeRecordPage(direction) {
    if (recordSource === 'online') { loadOnline(Math.max(0, onlineOffset + direction * onlinePageSize())); return; }
    recordPage += direction; renderRecords(); recordsView.scrollTop = 0;
  }
  function selectSource(source) {
    recordSource = source; recordPage = 0; requestSerial++;
    if (source === 'online') loadOnline(0); else { onlineLoading = false; renderRecords(); }
  }
  async function loadOnline(offset) {
    var serial = ++requestSerial, api = window.MaxGardenLeaderboard;
    onlineOffset = offset; onlineRecords = []; onlineError = ''; onlineLoading = true; renderRecords();
    try {
      if (!api || !api.configured) throw new Error('The leaderboard is unavailable. Your complete gardens are under Saved gardens.');
      var records = await api.list(offset);
      if (serial !== requestSerial || panel.hidden) return;
      onlineRecords = records;
    } catch (error) { if (serial !== requestSerial || panel.hidden) return; onlineError = error.message || 'Could not load the leaderboard. Try again.'; }
    onlineLoading = false; renderRecords(); recordsView.scrollTop = 0;
  }
  function updatePublish() {
    var api = window.MaxGardenLeaderboard, who = api && api.identity();
    publishBox.hidden = !(run && (!run.mode || run.mode === 'garden') && run.id && run.plants.length && api && api.configured && who && run.ownerId === who.id && !run.published);
    publishButton.disabled = !!(run && published[run.id]);
    publishStatus.textContent = '';
  }
  async function publishRun() {
    if (!run || run.mode && run.mode !== 'garden' || publishButton.disabled) return;
    var record = run, api = window.MaxGardenLeaderboard; publishButton.disabled = true;
    try {
      var best = await api.submit(record);
      published[record.id] = best.id === record.id ? 'Your bouquet is on the leaderboard.' : 'Your best bouquet is already here.';
      if (!panel.hidden && run && run.id === record.id) updatePublish();
    } catch (error) {
      if (!panel.hidden && run && run.id === record.id) publishButton.disabled = false;
    }
  }
  function openRecords() {
    buildDetails.open = false;
    if (run === originRun) originPage = page;
    collection.hidden = true; panel.classList.remove('show-collection');
    recordsView.hidden = false; header.hidden = true; footer.hidden = true;
    panel.setAttribute('aria-labelledby', 'runRecordsTitle'); renderRecords(); recordsView.scrollTop = 0; recordsView.querySelector('h2').focus({ preventScroll: true });
  }
  function leaveRecords() {
    if (!originRun) { close(); return; }
    run = originRun; page = originPage; showBouquet(false);
  }
  function showSaved(record) { run = record; page = 0; showBouquet(true); }
  function showBouquet(saved) {
    recordsView.hidden = true; header.hidden = false; footer.hidden = false; collection.hidden = true;
    panel.classList.remove('show-collection'); panel.setAttribute('aria-labelledby', 'runResultsTitle');
    setLabel(title, run.mode === 'night-relay' ? (run.won ? 'LIGHT DELIVERED' : 'NIGHT RELAY') : run.mode === 'high-tide' ? (run.won ? 'TIDE OUTRUN' : 'HIGH TIDE') : run.mode === 'last-seed' ? 'LAST SEED' : saved ? 'SAVED GARDEN' : run.won ? count(run.world, 1) === 20 ? 'CROWN DEFEATED' : 'GARDEN GROWN' : 'GAME OVER');
    var identity = window.MaxGardenLeaderboard && window.MaxGardenLeaderboard.identity();
    setLabel(subtitle, run.mode === 'night-relay' ? 'LOCKS '+count(run.wave,0)+'/3 / '+count(run.passes,0)+' HANDOFFS' : run.mode === 'high-tide' ? 'VAKTAR '+count(run.wave,0)+'/5 · '+Math.round(count(run.ascent,0))+'/'+count(run.goal,480) : run.mode === 'last-seed' ? 'WAVE '+count(run.wave,0)+' / '+Math.floor(count(run.seconds,0))+' SECONDS' : run.published && (!identity || run.ownerId !== identity.id) ? 'WHAT THEY GREW' : 'WHAT YOU GREW');
    inspectButton.setAttribute('aria-expanded', 'false'); retry.disabled = false; retry.hidden = typeof callbacks.onRetry !== 'function';
    var status = window.MaxRunRecords.status(); saveNotice.textContent = status.persisted ? '' : status.error || 'This browser could not save your garden. Keep this tab open to retain it.'; saveNotice.hidden = !saveNotice.textContent;
    renderBuild();
    updatePublish(); renderPage(); layout(); title.focus({ preventScroll: true });
  }
  function prepare(options) {
    create(); options = options || {};
    if (panel.hidden) previousFocus = document.activeElement;
    callbacks = { drawPlant: options.drawPlant, drawScene: options.drawScene, onRetry: options.onRetry, onMenu: options.onMenu };
    panel.hidden = false; menuButton.hidden = false; recordPage = 0; recordSource = 'local'; onlineLoading = false; requestSerial++;
  }
  function show(options) {
    options = options || {}; prepare(options);
    run = options.recordId && window.MaxRunRecords.get(options.recordId);
    if (!run) run = { mode: options.mode, ascent: options.ascent, goal: options.goal, classId: options.classId, skinId: options.skinId, plantSeconds: options.plantSeconds, plants: copy(Array.isArray(options.plants) ? options.plants : []), world: options.world, wave: options.wave, seconds: options.seconds, won: !!options.won, runInfo: runInfo(options.runInfo, options.classId, options.mode) };
    originRun = run; originPage = page = 0; showBouquet(false);
  }
  function showRecords(options) { prepare(options); run = originRun = null; page = originPage = 0; openRecords(); layout(); return true; }
  function hide() {
    if (!panel) return; requestSerial++; panel.hidden = true; gallery.replaceChildren(); recordsList.replaceChildren(); visiblePlants = []; visibleRecords = []; run = originRun = callbacks = null;
    if (previousFocus && previousFocus.isConnected && previousFocus.focus) previousFocus.focus({ preventScroll: true });
    previousFocus = null;
  }
  window.MaxRunResults = { show: show, showRecords: showRecords, hide: hide, redraw: redraw, isOpen: function () { return !!(panel && !panel.hidden); } };
}());
