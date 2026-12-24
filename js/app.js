/* Progression Pack Simulator: UI */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let DB = null;
  let state = Store.load();
  const ui = {
    tab: 'home',
    packSet: null,
    lastOpen: null, // { set, kind, n, packs: [[pull]], newIds:Set, revealed:Set, status: 'pending'|'added' }
    packCount: 3, // last custom pack count the user typed
    setGroups: {}, // pack list group label -> open (true) / collapsed (false), as the user left it
    pool: { q: '', set: '', colors: [], type: '', rarity: '', show: 'owned', sort: 'number', limit: 120 },
    deckId: null,
    deckBrowse: { q: '', type: '', cost: '', rarity: '', counter: '', set: '', colors: [], limit: 90, onlyLeaderColors: true },
    deckView: 'list', // deck panel: 'list' rows or 'images'
    deckTraitsAll: false,
  };

  const profile = () => state.profiles[state.activeId];
  const persist = (now) => Store.save(state, now);

  /* ---------------- data ---------------- */
  async function loadDb() {
    const emb = window.OPTCG_EMBEDDED;
    let src = { version: emb.version, cards: emb.cards, restrictions: emb.restrictions, origin: 'built-in' };
    try {
      const saved = await Store.idbGet('carddata');
      if (saved && saved.version && saved.version > emb.version) src = Object.assign({ origin: 'downloaded' }, saved);
    } catch (e) { /* IndexedDB unavailable: use built-in */ }
    DB = CardDB.build(src.cards, src.restrictions, src.version);
    DB.origin = src.origin;
  }

  /* ---------------- helpers ---------------- */
  const RARITY_RANK = { C: 0, UC: 1, R: 2, L: 3, SR: 4, SEC: 5, P: 1, SP: 6, TR: 6 };
  function imgFor(card, variant) {
    if (variant) { const v = card.variants.find((x) => x.key === variant); if (v) return v.img; }
    return card.img;
  }
  function variantLabel(card, variant) {
    if (!variant) return '';
    if (variant === card.specialKey && card.specialRarity) return card.specialRarity === 'SP' ? 'SP' : 'TR';
    const v = card.variants.find((x) => x.key === variant);
    if (v && v.special) return v.special;
    return 'Alt art';
  }
  function colorStyle(card) {
    const map = { Red: '#c8403a', Green: '#2f9a5b', Blue: '#2f6fbf', Purple: '#8650b8', Black: '#3b3d44', Yellow: '#d9ae25' };
    const cs = card.colors.map((c) => map[c] || '#777');
    if (cs.length < 2) return `--c1:${cs[0] || '#777'};--c2:${cs[0] || '#777'}`;
    return `--c1:${cs[0]};--c2:${cs[1]}`;
  }
  function typeLabel(t) { return t ? t[0] + t.slice(1).toLowerCase() : ''; }

  // A card face. Uses the official image, and draws a text card if the image can't load.
  function cardFace(card, opts) {
    opts = opts || {};
    const variant = opts.variant || '';
    const stat = card.type === 'LEADER' ? `${card.life != null ? card.life : '-'}♥` : (card.cost != null ? card.cost : '');
    return `<div class="face" style="${colorStyle(card)}">
      ${Art.img(Art.cardSources(imgFor(card, variant)), 'card-img', card.name, ' loading="lazy"')}
      <div class="fallback">
        <div class="fb-top"><span class="fb-cost">${esc(stat)}</span><span class="fb-id">${esc(card.id)}</span></div>
        <div class="fb-name">${esc(card.name)}</div>
        <div class="fb-type">${esc(typeLabel(card.type))}${card.traits.length ? ' · ' + esc(card.traits.join(' / ')) : ''}</div>
        <div class="fb-fx">${esc(card.effect).slice(0, 180)}</div>
        <div class="fb-bottom"><span>${card.power != null ? esc(card.power) : ''}${card.counter ? ' <small>' + (card.power != null ? '· ' : '') + '+' + esc(card.counter) + ' counter</small>' : ''}</span></div>
      </div>
    </div>`;
  }

  function rarityBadge(r) { return r ? `<span class="rar rar-${esc(r)}">${esc(r)}</span>` : ''; }

  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }

  function openModal(html, cls) {
    const m = $('#modal');
    const body = $('.modal-body', m);
    body.className = 'modal-body ' + (cls || '');
    body.innerHTML = html;
    m.hidden = false;
  }
  function closeModal() { $('#modal').hidden = true; }

  // Image fallback (capture phase catches <img> errors)
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.classList && t.classList.contains('card-img')) t.closest('.face').classList.add('broken');
  }, true);

  /* ---------------- header ---------------- */
  function renderHeader() {
    const link = $('#profileLink');
    link.textContent = profile().name;
    link.classList.toggle('active', ui.tab === 'profiles');
    link.setAttribute('aria-label', `Profile: ${profile().name}. Open profiles`);
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + ui.tab));
  }

  function switchProfile(id) {
    if (!state.profiles[id]) return;
    state.activeId = id;
    ui.lastOpen = null;
    ui.deckId = null;
    const cur = window.Series ? Series.currentSet(profile()) : '';
    if (cur) ui.packSet = cur;
    persist();
    render();
  }

  // Upper bound for a single custom open (12 cards a pack, so 500 packs = 6,000 cards).
  const MAX_PACKS = 500;

  /* ---------------- Open packs ---------------- */
  function renderPacks() {
    const el = $('#view-packs');
    const groups = [
      ['Booster packs', (s) => s.kind === 'booster' && s.openable],
      ['Extra boosters', (s) => s.kind === 'extra' && s.openable],
      ['Premium boosters', (s) => s.kind === 'premium' && s.openable],
      ['Starter decks', (s) => s.starter],
    ];
    if (!ui.packSet || !DB.sets[ui.packSet]) {
      const first = CardDB.sortedSets(DB, (s) => s.openable)[0];
      ui.packSet = first ? first.code : null;
    }
    const set = DB.sets[ui.packSet];
    const p = profile();
    const opened = (p.stats.bySet[ui.packSet] || 0);
    const ownedIds = Store.ownedById(p);
    const have = set ? set.ids.filter((id) => ownedIds[id]).length : 0;

    const oldList = el.querySelector('.set-list');
    const listScroll = oldList ? oldList.scrollTop : 0;
    const pageScroll = window.scrollY;
    el.innerHTML = `
      <div class="packs-layout">
        <aside class="set-list">
          ${groups.map(([label, f]) => {
            const list = CardDB.sortedSets(DB, f);
            if (!list.length) return '';
            const isOpen = label in ui.setGroups ? ui.setGroups[label] : label !== 'Starter decks';
            return `<details data-group="${esc(label)}" ${isOpen ? 'open' : ''}><summary>${esc(label)} <span class="muted">${list.length}</span></summary>
              ${list.map((s) => `<button class="set-item ${s.code === ui.packSet ? 'active' : ''}" data-action="pick-set" data-set="${esc(s.code)}">
                <span class="set-code">${esc(s.label)}</span><span class="set-name">${esc(s.name)}</span></button>`).join('')}
            </details>`;
          }).join('')}
        </aside>
        <div class="pack-main">
          ${set ? `
          <div class="pack-header">
            ${(() => { const src = Art.packSources(set); return `<div class="pack-art kind-${esc(set.kind)}${src.length ? ' has-img' : ''}" aria-hidden="true">${Art.img(src, 'pack-img', '')}<span>${esc(set.label)}</span></div>`; })()}
            <div class="pack-info">
              <div class="eyebrow">${esc(DB.KIND_LABEL[set.kind])} · ${set.ids.length} cards</div>
              <h1>${esc(set.name)}</h1>
              <div class="progress"><div style="width:${set.ids.length ? (have / set.ids.length * 100).toFixed(1) : 0}%"></div></div>
              <div class="muted small">${have} of ${set.ids.length} collected in <b>${esc(p.name)}</b> · ${opened} ${set.kind === 'starter' ? 'decks added' : 'packs opened'}</div>
              <div class="pack-actions">
                ${set.kind === 'starter'
                  ? `<button class="btn primary" data-action="open-starter">Add starter deck</button>
                     <span class="muted small">Adds the leader, 2 copies of each Rare and Super Rare, and 4 of each lower-rarity card.</span>`
                  : `<button class="btn primary" data-action="open" data-n="1">Open 1 pack</button>
                     <button class="btn" data-action="open" data-n="12">Open 12</button>
                     <button class="btn" data-action="open" data-n="${CardDB.PACK_RULES.packsPerBox}">Open a box (${CardDB.PACK_RULES.packsPerBox})</button>
                     <form class="pack-count" id="packCountForm" autocomplete="off">
                       <label for="packCount" class="muted small">Or open</label>
                       <input type="number" id="packCount" min="1" max="${MAX_PACKS}" step="1" value="${ui.packCount}" inputmode="numeric" aria-label="Number of packs to open">
                       <button class="btn" type="submit">packs</button>
                     </form>
                     <label class="check"><input type="checkbox" id="animToggle" ${state.settings.animate ? 'checked' : ''}> Flip cards one by one</label>`}
                <button class="btn" data-sv="open" data-set="${esc(set.code)}" title="See every card in this set by rarity">View set</button>
              </div>
            </div>
          </div>
          <div id="openResult">${renderOpenResult()}</div>` : '<p class="muted">No sets found in the card data.</p>'}
        </div>
      </div>`;
    // Re-rendering (picking a set, opening packs) must not jump the pack list or the page.
    if (oldList) {
      const list = el.querySelector('.set-list');
      if (list) list.scrollTop = listScroll;
      window.scrollTo(window.scrollX, pageScroll);
    }
  }

  // Hits are SR, SEC and any alt print (parallel alt art, SP, Treasure). Leaders are not hits.
  function isHit(pull) {
    return !!pull.special || ['SR', 'SEC', 'SP', 'TR'].indexOf(pull.rarity) !== -1;
  }

  // Index of the first card of pack `pi` in the flat list of pulls.
  function packOffset(o, pi) {
    let off = 0;
    for (let i = 0; i < pi; i++) off += o.packs[i].length;
    return off;
  }

  // While flipping a multi-pack opening pack by pack, the button that moves on.
  function packStepButton(o) {
    const last = o.stage >= o.packs.length - 1;
    return `<button class="btn small primary" data-action="next-pack">${last ? 'See results' : 'Next pack →'}</button>`;
  }

  function pullTile(pull, idx, opts) {
    const card = DB.cards[pull.id];
    if (!card) return '';
    const o = ui.lastOpen;
    const faceDown = opts.flip && !o.revealed.has(idx);
    const isNew = o.newIds.has(pull.id) && o.firstIdx[pull.id] === idx;
    const label = pull.special === 'parallel' ? 'Alt art' : pull.special || pull.rarity;
    const cls = ['tile', 'pull', isHit(pull) ? 'hit' : '', pull.special ? 'special-' + pull.special : '', 'rr-' + pull.rarity, faceDown ? 'down' : 'up'].join(' ');
    return `<div class="${cls} has-foot" data-idx="${idx}" data-action="${faceDown ? 'flip' : 'show-card'}" data-id="${esc(pull.id)}" data-variant="${esc(pull.variant)}">
      <div class="tile-art">
        <div class="flipper">
          <div class="back${card.type === 'LEADER' ? ' leader-back' : ''}"></div>
          <div class="front">${cardFace(card, { variant: pull.variant })}</div>
        </div>
      </div>
      <div class="tile-foot"><span class="tile-name">${esc(card.name)}</span><div class="tile-tags">${rarityBadge(label)}${isNew ? '<span class="new">NEW</span>' : ''}</div></div>
    </div>`;
  }

  function renderOpenResult() {
    const o = ui.lastOpen;
    if (!o || o.set !== ui.packSet) {
      return `<div class="empty-state"><div class="big">🏴‍☠️</div><p>Pick a set and open some packs. After opening, choose to add the cards to this profile's card pool, reroll, or discard them with ✕.</p></div>`;
    }
    const flat = o.packs.flat();
    const hits = flat.map((p, i) => [p, i]).filter(([p]) => isHit(p));
    const newCount = o.newIds.size;
    const single = o.packs.length === 1 && o.kind !== 'starter';
    const pending = o.status === 'pending';
    const packWord = o.packs.length + (o.packs.length === 1 ? ' pack' : ' packs');
    // Several packs with flipping on: show one pack at a time, then the final results.
    if (!single && o.stage != null && o.stage < o.packs.length) {
      const pi = o.stage;
      const off = packOffset(o, pi);
      const pack = o.packs[pi];
      const packDone = pack.every((x, i) => o.revealed.has(off + i));
      return `<div class="result-bar">
        <div><b>Pack ${pi + 1} of ${o.packs.length}</b>
        <span class="muted"> · flip each card, then move on to the next pack</span></div>
        <span class="keep-actions pack-step">
          <button class="btn small" data-action="skip-packs">Skip to results</button>
          ${packDone ? packStepButton(o) : '<button class="btn small" data-action="reveal-all">Reveal all</button>'}
        </span>
      </div>
      <div class="pack-grid">${pack.map((p, i) => pullTile(p, off + i, { flip: true })).join('')}</div>`;
    }
    const flip = single && o.animate;
    const allRevealed = !flip || o.revealed.size >= flat.length;
    let html = `<div class="result-bar">
      <div><b>${o.kind === 'starter' ? 'Starter deck added' : packWord + ' opened'}</b>
      <span class="muted"> · ${flat.length} cards · ${newCount} new to your pool · ${hits.length} hits</span></div>
      ${flip && !allRevealed ? '<button class="btn small" data-action="reveal-all">Reveal all</button>' : ''}
    </div>`;
    if (o.kind !== 'starter') {
      html += pending
        ? `<div class="keep-bar pending">
            <span>These cards are <b>not in your pool yet</b>. Keep them, reroll to open ${packWord} again, or ✕ to discard them.</span>
            <span class="keep-actions">
              <button class="btn primary" data-action="keep-pull">Add to pool</button>
              ${rerollButton()}
              <button class="btn discard-pull" data-action="discard-pull" title="Discard these cards without adding them to your pool" aria-label="Discard these cards">✕</button>
            </span>
          </div>`
        : o.status === 'discarded'
          ? `<div class="keep-bar discarded"><span>✕ Discarded. These cards were not added to ${esc(profile().name)}'s card pool.</span></div>`
          : `<div class="keep-bar kept"><span>✓ Added to ${esc(profile().name)}'s card pool.</span></div>`;
    }
    if (single) {
      html += `<div class="pack-grid">${o.packs[0].map((p, i) => pullTile(p, i, { flip })).join('')}</div>`;
    } else {
      if (hits.length && o.kind !== 'starter') {
        html += `<h3 class="section-title">Hits</h3><div class="card-grid">${hits.map(([p, i]) => pullTile(p, i, {})).join('')}</div>`;
      }
      // Group the rest by card for a compact view
      const counts = {};
      flat.forEach((p, i) => {
        const k = Store.printKey(p.id, p.variant);
        if (!counts[k]) counts[k] = { p, n: 0, i };
        counts[k].n++;
      });
      const rows = Object.values(counts).sort((a, b) => (RARITY_RANK[b.p.rarity] - RARITY_RANK[a.p.rarity]) || a.p.id.localeCompare(b.p.id));
      html += `<h3 class="section-title">Everything pulled</h3><div class="card-grid compact">${rows.map((r) => {
        const t = pullTile(r.p, r.i, {});
        return t.replace('<div class="tile-tags">', `<div class="tile-tags"><span class="qty">×${r.n}</span>`);
      }).join('')}</div>`;
    }
    return html;
  }

  // Read the custom pack-count field, clamp it to 1..MAX_PACKS, and open that many.
  function openCustomCount() {
    const input = $('#packCount');
    const raw = input ? Math.floor(Number(input.value)) : NaN;
    if (!Number.isFinite(raw) || raw < 1) { toast('Enter a number of packs (1 or more).'); if (input) input.focus(); return; }
    const n = Math.min(raw, MAX_PACKS);
    if (raw > MAX_PACKS) toast(`Opened the maximum of ${MAX_PACKS} packs at once.`);
    ui.packCount = n;
    doOpen(n);
  }

  function doOpen(n) {
    const set = DB.sets[ui.packSet];
    n = Math.floor(Number(n));
    if (!set || !(n >= 1)) return;
    const p = profile();
    const ownedBefore = Store.ownedById(p);
    const packs = [];
    for (let i = 0; i < n; i++) packs.push(CardDB.openPack(DB, set.code));
    // Pulls wait for the player to keep or reroll them (keepPull / rerollPull).
    finishOpen(set, packs, ownedBefore, 'pack', false);
    ui.lastOpen.n = n;
    render();
  }

  function keepPull() {
    const o = ui.lastOpen;
    if (!o || o.status !== 'pending') return;
    const p = profile();
    for (const pack of o.packs) Store.addPulls(p, pack, { set: o.set, kind: o.kind });
    p.stats.packs += o.n;
    p.stats.boxes += Math.floor(o.n / CardDB.PACK_RULES.packsPerBox); // every full 24 counts as a box
    p.stats.bySet[o.set] = (p.stats.bySet[o.set] || 0) + o.n;
    o.status = 'added';
    o.stage = null;
    o.revealed = new Set(o.packs.flat().map((x, i) => i));
    persist();
    render();
    toast(`Added ${o.packs.flat().length} cards to your pool`);
  }

  // While a progression series runs, each pack Reroll spends one of the profile's reroll tickets.
  function rerollButton() {
    const p = profile();
    if (!window.Series || !Series.rerollCosts(p)) return '<button class="btn" data-action="reroll-pull">Reroll</button>';
    const n = p.tickets.reroll;
    return `<button class="btn" data-action="reroll-pull" ${n > 0 ? '' : 'disabled'} title="${n > 0 ? 'Spend a reroll ticket to open these packs again' : 'You have no reroll tickets left'}">🔁 Reroll (${n} ticket${n === 1 ? '' : 's'})</button>`;
  }

  function rerollPull() {
    const o = ui.lastOpen;
    if (!o || o.status !== 'pending') return;
    if (window.Series && !Series.spendReroll(profile())) { toast('You have no reroll tickets left. Add these cards to your pool.'); return; }
    persist();
    ui.packSet = o.set;
    doOpen(o.n);
  }

  // Throw the opened cards away without adding them to the pool (no reroll ticket spent).
  function discardPull() {
    const o = ui.lastOpen;
    if (!o || o.status !== 'pending') return;
    const count = o.packs.flat().length;
    confirmModal('Discard these cards?', `The ${count} cards you just opened will NOT be added to ${profile().name}'s card pool. This can't be undone.`, 'Discard cards', () => {
      if (ui.lastOpen !== o || o.status !== 'pending') return;
      o.status = 'discarded';
      o.stage = null;
      o.revealed = new Set(o.packs.flat().map((x, i) => i));
      render();
      toast(`Discarded ${count} cards`);
    });
  }

  function doStarter() {
    const set = DB.sets[ui.packSet];
    if (!set) return;
    const p = profile();
    const ownedBefore = Store.ownedById(p);
    finishOpen(set, [CardDB.openStarter(DB, set.code)], ownedBefore, 'starter', true);
    p.stats.starters += 1;
    p.stats.bySet[set.code] = (p.stats.bySet[set.code] || 0) + 1;
    persist();
    render();
  }

  function finishOpen(set, packs, ownedBefore, kind, addNow) {
    const p = profile();
    const flat = packs.flat();
    const newIds = new Set();
    const firstIdx = {};
    flat.forEach((x, i) => {
      if (!ownedBefore[x.id]) newIds.add(x.id);
      if (firstIdx[x.id] == null) firstIdx[x.id] = i;
    });
    if (addNow) for (const pack of packs) Store.addPulls(p, pack, { set: set.code, kind });
    ui.lastOpen = { set: set.code, kind, n: packs.length, packs, newIds, firstIdx, revealed: new Set(), animate: state.settings.animate, status: addNow ? 'added' : 'pending' };
    // Several packs with flipping on are revealed pack by pack (stage = pack being flipped).
    ui.lastOpen.stage = kind !== 'starter' && packs.length > 1 && state.settings.animate ? 0 : null;
  }

  function flipTile(el) {
    const idx = Number(el.dataset.idx);
    ui.lastOpen.revealed.add(idx);
    el.classList.remove('down');
    el.classList.add('up');
    el.dataset.action = 'show-card';
    const o = ui.lastOpen;
    if (o.stage != null && o.stage < o.packs.length) {
      // Pack-by-pack: once this pack is all face up, offer the next pack (or the results).
      const off = packOffset(o, o.stage);
      if (o.packs[o.stage].every((x, i) => o.revealed.has(off + i))) {
        const b = $('[data-action="reveal-all"]');
        if (b) b.outerHTML = packStepButton(o);
      }
      return;
    }
    const total = o.packs.flat().length;
    if (o.revealed.size >= total) { const b = $('[data-action="reveal-all"]'); if (b) b.remove(); }
  }

  function nextPack() {
    const o = ui.lastOpen;
    if (!o || o.stage == null) return;
    o.stage += 1;
    if (o.stage >= o.packs.length) o.stage = null;
    const box = $('#openResult');
    if (box) box.innerHTML = renderOpenResult(); else renderPacks();
    const r = $('.result-bar');
    if (r) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function skipPacks() {
    const o = ui.lastOpen;
    if (!o) return;
    o.stage = null;
    o.revealed = new Set(o.packs.flat().map((x, i) => i));
    const box = $('#openResult');
    if (box) box.innerHTML = renderOpenResult(); else renderPacks();
  }

  /* ---------------- Card pool ---------------- */
  function filteredPool() {
    const f = ui.pool;
    const owned = Store.ownedById(profile());
    const q = f.q.trim().toLowerCase();
    let ids = f.set ? DB.sets[f.set].ids : Object.keys(DB.cards);
    ids = ids.filter((id) => {
      const c = DB.cards[id];
      if (f.show === 'owned' && !owned[id]) return false;
      if (f.show === 'missing' && owned[id]) return false;
      if (f.show === 'banned' && !houseBanned(id)) return false;
      if (f.show === 'unbanned' && !(c.banned && houseUnbanned(id))) return false;
      if (f.type && c.type !== f.type) return false;
      if (f.rarity && c.rarity !== f.rarity && c.specialRarity !== f.rarity) return false;
      if (f.colors.length && !f.colors.some((x) => c.colors.indexOf(x) !== -1)) return false;
      if (q && !(c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || c.traits.join(' ').toLowerCase().includes(q) || c.effect.toLowerCase().includes(q))) return false;
      return true;
    });
    const by = f.sort;
    ids.sort((a, b) => {
      const A = DB.cards[a], B = DB.cards[b];
      if (by === 'cost') return ((A.cost ?? -1) - (B.cost ?? -1)) || a.localeCompare(b);
      if (by === 'power') return ((B.power ?? 0) - (A.power ?? 0)) || a.localeCompare(b);
      if (by === 'rarity') return (RARITY_RANK[B.rarity] - RARITY_RANK[A.rarity]) || a.localeCompare(b);
      if (by === 'count') return ((owned[b] || 0) - (owned[a] || 0)) || a.localeCompare(b);
      if (by === 'name') return A.name.localeCompare(B.name) || a.localeCompare(b);
      return a.localeCompare(b);
    });
    return { ids, owned };
  }

  function renderPool() {
    const el = $('#view-pool');
    const f = ui.pool;
    const p = profile();
    const owned = Store.ownedById(p);
    const uniq = Object.keys(owned).length;
    const total = Object.values(p.collection).reduce((a, b) => a + b, 0);
    const { ids } = filteredPool();
    const sets = CardDB.sortedSets(DB);
    const setInfo = f.set ? DB.sets[f.set] : null;
    const setHave = setInfo ? setInfo.ids.filter((id) => owned[id]).length : 0;

    el.innerHTML = `
      <div class="pool-head">
        <div>
          <div class="eyebrow">${esc(p.name)}'s card pool</div>
          <h1>${uniq.toLocaleString()} unique cards <span class="muted">· ${total.toLocaleString()} total</span></h1>
        </div>
        <button class="btn primary" data-ac="open">+ Add cards</button>
      </div>
      <div class="filters">
        <input type="search" id="poolQ" placeholder="Search name, number, type or effect" value="${esc(f.q)}">
        <select id="poolSet"><option value="">All sets</option>${sets.map((s) => `<option value="${esc(s.code)}" ${s.code === f.set ? 'selected' : ''}>${esc(s.label)} · ${esc(s.name)}</option>`).join('')}</select>
        <select id="poolType"><option value="">All card types</option>${DB.TYPE_ORDER.map((t) => `<option value="${t}" ${t === f.type ? 'selected' : ''}>${typeLabel(t)}</option>`).join('')}</select>
        <select id="poolRarity"><option value="">All rarities</option>${['L', 'C', 'UC', 'R', 'SR', 'SEC', 'SP', 'TR', 'P'].map((r) => `<option ${r === f.rarity ? 'selected' : ''}>${r}</option>`).join('')}</select>
        <select id="poolShow">
          <option value="owned" ${f.show === 'owned' ? 'selected' : ''}>Owned</option>
          <option value="all" ${f.show === 'all' ? 'selected' : ''}>Owned and missing</option>
          <option value="missing" ${f.show === 'missing' ? 'selected' : ''}>Missing only</option>
          <option value="banned" ${f.show === 'banned' ? 'selected' : ''}>Banned (mine)</option>
          <option value="unbanned" ${f.show === 'unbanned' ? 'selected' : ''}>Unbanned (mine)</option>
        </select>
        <select id="poolSort">${[['number', 'Card number'], ['name', 'Name'], ['cost', 'Cost'], ['power', 'Power'], ['rarity', 'Rarity'], ['count', 'Copies owned']].map(([v, l]) => `<option value="${v}" ${v === f.sort ? 'selected' : ''}>Sort: ${l}</option>`).join('')}</select>
        <div class="chips">${DB.COLOR_ORDER.map((c) => `<button class="chip color-${c.toLowerCase()} ${f.colors.indexOf(c) !== -1 ? 'on' : ''}" data-action="pool-color" data-color="${c}">${c}</button>`).join('')}</div>
      </div>
      ${setInfo ? `<div class="set-progress"><span>${esc(setInfo.label)} ${esc(setInfo.name)}: <b>${setHave}/${setInfo.ids.length}</b></span><div class="progress"><div style="width:${(setHave / setInfo.ids.length * 100).toFixed(1)}%"></div></div></div>` : ''}
      ${ids.length ? `<div class="card-grid">${ids.slice(0, f.limit).map((id) => poolTile(id, owned[id] || 0)).join('')}</div>
        ${ids.length > f.limit ? `<div class="more"><button class="btn" data-action="pool-more">Show more (${ids.length - f.limit} left)</button></div>` : ''}`
        : `<div class="empty-state"><div class="big">🗺️</div><p>${uniq ? 'No cards match these filters.' : 'This profile has no cards yet. Open some packs first.'}</p></div>`}
    `;
  }

  function poolTile(id, n) {
    const c = DB.cards[id];
    const variants = Object.keys(profile().collection).filter((k) => k.startsWith(id + '~') && profile().collection[k] > 0).length;
    return `<div class="tile has-foot ${n ? '' : 'missing'} ${banClass(c)}" data-action="show-card" data-id="${esc(id)}">
      <div class="tile-art">${cardFace(c)}</div>
      <div class="tile-foot"><span class="tile-name">${esc(c.name)}</span><div class="tile-tags">${rarityBadge(c.rarity)}${n ? `<span class="qty">×${n}</span>` : ''}${variants ? '<span class="alt" title="Alt art owned">★</span>' : ''}</div></div>
    </div>`;
  }

  function showCard(id, variant) {
    const c = DB.cards[id];
    if (!c) return;
    const coll = profile().collection;
    const prints = [''].concat(c.variants.map((v) => v.key));
    const owned = prints.map((k) => [k, coll[Store.printKey(id, k)] || 0]).filter(([, n]) => n > 0);
    const stat = (label, v) => (v == null || v === '' ? '' : `<div class="stat"><span>${label}</span><b>${esc(v)}</b></div>`);
    const setNames = c.sets.map((s) => DB.sets[s] ? `${DB.sets[s].label} ${DB.sets[s].name}` : s);
    openModal(`
      <button class="close" data-action="close-modal" aria-label="Close">×</button>
      <div class="detail">
        <div class="detail-img tile big">${cardFace(c, { variant })}</div>
        <div class="detail-info">
          <div class="eyebrow">${esc(c.id)} · ${esc(typeLabel(c.type))} ${rarityBadge(c.rarity)} ${c.specialRarity ? rarityBadge(c.specialRarity) : ''}</div>
          <h2>${esc(c.name)}</h2>
          <div class="stats">
            ${stat('Color', c.colors.join(' / '))}
            ${c.type === 'LEADER' ? stat('Life', c.life) : stat('Cost', c.cost)}
            ${stat('Power', c.power)}
            ${stat('Counter', c.counter ? '+' + c.counter : '')}
            ${stat('Attribute', c.attribute)}
          </div>
          ${c.traits.length ? `<p class="muted">${esc(c.traits.join(' / '))}</p>` : ''}
          ${c.effect ? `<p class="effect">${esc(c.effect)}</p>` : ''}
          <div class="ban-ctl">
            ${officialBan(c) ? '<p class="warn">Banned in official play. The deckbuilder won\'t let it into a deck unless you unban it for this profile.</p>' : ''}
            ${c.banned && !officialBan(c) ? '<p class="ok-note">Banned in official play, but you\'ve unbanned it for this profile\'s decks.</p>' : ''}
            ${houseBanned(id) ? '<p class="warn">On your ban list. The deckbuilder won\'t let it into a deck.</p>' : ''}
            <button class="btn small ${isBanned(c) ? '' : 'danger'}" data-action="toggle-ban" data-id="${esc(id)}" data-variant="${esc(variant || '')}">${isBanned(c) ? '✓ Unban for my decks' : '⛔ Ban from my decks'}</button>
          </div>
          <p class="muted small">Found in: ${esc(setNames.join(', '))}</p>
          <h4>In this profile</h4>
          ${window.AddCards ? AddCards.detailControls(c, variant) : ''}
          ${owned.length ? `<ul class="prints">${owned.map(([k, n]) => `<li><button class="link" data-action="show-card" data-id="${esc(id)}" data-variant="${esc(k)}">${k ? esc(variantLabel(c, k)) + ' (' + esc(k) + ')' : 'Regular print'}</button> ×${n}</li>`).join('')}</ul>` : '<p class="muted">Not owned yet.</p>'}
        </div>
      </div>`, 'wide');
  }

  /* ---------------- Deckbuilder ---------------- */
  function currentDeck() {
    const p = profile();
    if (ui.deckId && p.decks[ui.deckId]) return p.decks[ui.deckId];
    const list = Object.values(p.decks).sort((a, b) => b.updated - a.updated);
    ui.deckId = list.length ? list[0].id : null;
    return ui.deckId ? p.decks[ui.deckId] : null;
  }

  function deckCount(deck) { return Object.values(deck.cards).reduce((a, b) => a + b, 0); }

  // Copy limit: the profile's own limit from ban list history (js/banlist-history.js), else the official one.
  function maxCopies(c) { return window.BanHistory ? BanHistory.limitFor(profile(), c.id) : (c.maxCount != null ? c.maxCount : 4); }

  // A card is kept out of decks if it is on the official ban list or this profile banned it.
  function houseBanned(id) { return Store.isHouseBanned(profile(), id); }
  function houseUnbanned(id) { return Store.isHouseUnbanned(profile(), id); }
  // Official ban, unless this profile has lifted it.
  function officialBan(c) { return !!c && !!c.banned && !houseUnbanned(c.id); }
  function isBanned(c) { return !!c && (officialBan(c) || houseBanned(c.id)); }
  function banWhy(c) { return officialBan(c) ? 'banned in official play' : 'on your ban list'; }
  // Cards in this deck (leader included) that can't legally be played for this profile.
  function deckBannedCards(deck) {
    const ids = Object.keys(deck.cards || {}).concat(deck.leader ? [deck.leader] : []);
    return ids.map((id) => DB.cards[id]).filter((c) => c && isBanned(c));
  }
  function banFlag(deck) {
    const bad = deckBannedCards(deck);
    if (!bad.length) return '';
    const tip = `Banned card${bad.length > 1 ? 's' : ''} in this deck: ${bad.map((c) => c.name).join(', ')}`;
    return `<span class="ban-flag" title="${esc(tip)}" aria-label="${esc(tip)}" role="img">!</span>`;
  }
  function banClass(c) { return officialBan(c) ? 'banned' : houseBanned(c.id) ? 'banned house' : (c.banned ? 'unbanned' : ''); }

  function validateDeck(deck, owned) {
    const issues = [];
    if (!deck.leader) issues.push('Choose a Leader.');
    const n = deckCount(deck);
    if (n !== 50) issues.push(`Deck has ${n} cards; it needs exactly 50.`);
    const leader = deck.leader && DB.cards[deck.leader];
    for (const id in deck.cards) {
      const c = DB.cards[id];
      const k = deck.cards[id];
      if (!c) { issues.push(`${id} is not in the card list.`); continue; }
      if (k > maxCopies(c)) issues.push(`${c.name} (${id}): at most ${maxCopies(c)} copies.`);
      if (k > (owned[id] || 0)) issues.push(`${c.name} (${id}): you own ${owned[id] || 0}, deck uses ${k}.`);
      if (leader && !c.colors.some((x) => leader.colors.indexOf(x) !== -1)) issues.push(`${c.name} (${id}) doesn't share a color with your Leader.`);
      if (isBanned(c)) issues.push(`${c.name} (${id}) is ${banWhy(c)}.`);
    }
    if (isBanned(leader)) issues.push(`Leader ${leader.name} is ${banWhy(leader)}.`);
    if (deck.leader && !(owned[deck.leader] > 0)) issues.push('You no longer own this Leader.');
    const inDeck = new Set(Object.keys(deck.cards).concat(deck.leader ? [deck.leader] : []));
    const pairs = window.BanHistory ? BanHistory.activePairs(profile()) : DB.pairBans;
    for (const [a, b] of pairs) if (inDeck.has(a) && inDeck.has(b)) issues.push(`${a} and ${b} can't be in the same deck.`);
    return issues;
  }

  function deckBrowseIds(deck, owned) {
    const f = ui.deckBrowse;
    const q = f.q.trim().toLowerCase();
    const leader = deck && deck.leader ? DB.cards[deck.leader] : null;
    const wantLeader = !leader;
    return Object.keys(owned).filter((id) => {
      const c = DB.cards[id];
      if (!c) return false;
      if (wantLeader ? c.type !== 'LEADER' : c.type === 'LEADER') return false;
      if (!wantLeader && f.onlyLeaderColors && !c.colors.some((x) => leader.colors.indexOf(x) !== -1)) return false;
      const colors = deckChipColors(leader);
      const pickColors = f.colors.filter((x) => colors.indexOf(x) !== -1);
      if (pickColors.length && !pickColors.some((x) => c.colors.indexOf(x) !== -1)) return false;
      if (f.set && c.sets.indexOf(f.set) === -1) return false;
      if (f.type && !wantLeader && c.type !== f.type) return false;
      if (f.counter !== '' && !wantLeader) {
        if (f.counter === 'none' ? c.counter > 0 || c.type !== 'CHARACTER' : c.counter !== Number(f.counter)) return false;
      }
      if (f.cost !== '' && !wantLeader) {
        if (c.cost !== Number(f.cost)) return false;
      }
      if (f.rarity && !wantLeader && c.rarity !== f.rarity && c.specialRarity !== f.rarity) return false;
      if (q && !(c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || c.traits.join(' ').toLowerCase().includes(q) || c.effect.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => ((DB.cards[a].cost ?? -1) - (DB.cards[b].cost ?? -1)) || a.localeCompare(b));
  }

  // Colors offered as filter chips: the leader's colors while "Leader colors only" is on, otherwise all.
  function deckChipColors(leader) {
    return leader && ui.deckBrowse.onlyLeaderColors ? DB.COLOR_ORDER.filter((x) => leader.colors.indexOf(x) !== -1) : DB.COLOR_ORDER.slice();
  }

  // Sets that hold at least one owned card the browser could show (leaders before a leader is picked).
  function deckSetOptions(owned, wantLeader) {
    const have = new Set();
    for (const id in owned) {
      const c = DB.cards[id];
      if (!c || (wantLeader ? c.type !== 'LEADER' : c.type === 'LEADER')) continue;
      c.sets.forEach((s) => have.add(s));
    }
    return CardDB.sortedSets(DB, (s) => have.has(s.code));
  }

  function sortByCost(ids) {
    return ids.slice().sort((a, b) => ((DB.cards[a] ? DB.cards[a].cost : 0) - (DB.cards[b] ? DB.cards[b].cost : 0)) || a.localeCompare(b));
  }

  /* Test hand: shuffle the 50, draw 5 (one mulligan allowed), then set Life from the top. */
  let testHand = null;
  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function dealTestHand(mulligan) {
    const deck = currentDeck();
    const leader = deck && deck.leader && DB.cards[deck.leader];
    if (!leader) return;
    const pile = [];
    for (const id in deck.cards) if (DB.cards[id]) for (let i = 0; i < deck.cards[id]; i++) pile.push(id);
    const lib = shuffled(pile);
    const hand = lib.splice(0, 5);
    const lifeN = Math.min(leader.life || 0, lib.length);
    // Life is placed one at a time from the top of the deck, so the last one placed is the top Life card.
    const life = lib.splice(0, lifeN);
    testHand = { leader: leader.id, hand, life, lib, mulliganed: !!mulligan, showLife: false, drawn: 0, size: pile.length };
    renderTestHand();
  }
  function renderTestHand() {
    const h = testHand;
    const leader = DB.cards[h.leader];
    const face = (id, i, extra) => `<div class="th-card ${extra || ''}" title="${esc(DB.cards[id].name)} (${esc(id)})">${cardFace(DB.cards[id])}${i != null && i >= 5 ? '<span class="th-drawn">Drawn</span>' : ''}</div>`;
    openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button><div class="th">
      <div class="th-head">
        <div><div class="eyebrow">Test hand · ${esc(leader.name)}</div>
          <h2>Opening hand${h.mulliganed ? ' <span class="muted small">(after mulligan)</span>' : ''}</h2></div>
      </div>
      ${h.size < 50 ? `<p class="warn small">This deck has ${h.size} cards, not 50, so the draw isn't what a full deck would give.</p>` : ''}
      <div class="th-row th-hand">${h.hand.map((id, i) => face(id, i)).join('')}</div>
      <div class="th-sub"><span class="eyebrow">Life · ${h.life.length}</span>
        <button class="link small" data-action="th-life">${h.showLife ? 'Hide life' : 'Reveal life'}</button></div>
      <div class="th-row th-life">${h.life.map((id, i) => {
        const top = i === h.life.length - 1;
        return h.showLife ? face(id, null, top ? 'th-top' : '') : `<div class="th-card th-back ${top ? 'th-top' : ''}"><div class="back"><span>⚓</span></div></div>`;
      }).join('')}</div>
      <p class="muted small">${h.lib.length} cards left in the deck. Life is set after the hand, one card at a time from the top of the deck, so the last card (marked) is your top Life card.</p>
      <div class="th-actions">
        ${h.mulliganed || h.hand.length > 5 ? '' : '<button class="btn" data-action="th-mulligan">Mulligan</button>'}
        <button class="btn" data-action="th-draw" ${h.lib.length ? '' : 'disabled'}>Draw a card</button>
        <button class="btn primary" data-action="th-new">New hand</button>
      </div>
    </div>`, 'wide test-hand');
  }

  function renderDecks() {
    const el = $('#view-decks');
    const p = profile();
    const deck = currentDeck();
    const owned = Store.ownedById(p);
    const decks = Object.values(p.decks).sort((a, b) => b.updated - a.updated);

    const deckList = `<aside class="deck-list">
      <button class="btn primary block" data-action="new-deck">+ New deck</button>
      ${decks.map((d) => {
        const L = d.leader && DB.cards[d.leader];
        return `<button class="deck-item ${d.id === ui.deckId ? 'active' : ''}" data-action="pick-deck" data-deck="${esc(d.id)}" style="${L ? colorStyle(L) : ''}">
          <span class="deck-swatch"></span><span><b>${esc(d.name)}</b>${banFlag(d)}<br><span class="muted small">${L ? esc(L.name) : 'No leader'} · ${deckCount(d)}/50</span></span></button>`;
      }).join('')}
    </aside>`;

    if (!deck) {
      el.innerHTML = `<div class="decks-layout">${deckList}<div class="empty-state"><div class="big">🧭</div>
        <p>${Object.keys(owned).length ? 'Create a deck to start building from the cards in your pool.' : 'Your pool is empty. Open packs first, then build decks from what you pull.'}</p></div></div>`;
      return;
    }

    const f = ui.deckBrowse;
    const browse = deckBrowseIds(deck, owned);
    const leader = deck.leader ? DB.cards[deck.leader] : null;
    const issues = validateDeck(deck, owned);
    const n = deckCount(deck);

    // deck rows grouped by type
    const groups = {};
    for (const id in deck.cards) {
      const c = DB.cards[id];
      const t = c ? c.type : 'UNKNOWN';
      (groups[t] = groups[t] || []).push(id);
    }
    const curve = new Array(11).fill(0);
    // Counter tracker: printed counter on characters only (counter events don't count).
    const ctr = { 2000: 0, 1000: 0, other: 0, none: 0, total: 0, cards: 0 };
    for (const id in deck.cards) {
      const c = DB.cards[id];
      if (!c) continue;
      const k = deck.cards[id];
      if (c.cost != null) curve[Math.min(10, c.cost)] += k;
      if (c.type !== 'CHARACTER') continue;
      if (c.counter > 0) {
        ctr.cards += k;
        ctr.total += c.counter * k;
        if (c.counter === 2000 || c.counter === 1000) ctr[c.counter] += k; else ctr.other += k;
      } else ctr.none += k;
    }
    const maxCurve = Math.max(1, ...curve);
    // Archetypes: copies per trait across the 50 (leader not counted, its traits are highlighted).
    const traitCount = {};
    for (const id in deck.cards) {
      const c = DB.cards[id];
      if (c) c.traits.forEach((t) => { traitCount[t] = (traitCount[t] || 0) + deck.cards[id]; });
    }
    const traits = Object.entries(traitCount).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const leaderTraits = leader ? leader.traits : [];
    const shownTraits = ui.deckTraitsAll ? traits : traits.slice(0, 8);
    const chipColors = deckChipColors(leader);
    const setOpts = deckSetOptions(owned, !leader);
    if (f.set && !setOpts.some((s) => s.code === f.set)) f.set = '';

    el.innerHTML = `<div class="decks-layout">
      ${deckList}
      <div class="deck-browser">
        <div class="filters">
          <input type="search" id="deckQ" placeholder="${leader ? 'Search your cards' : 'Search your leaders'}" value="${esc(f.q)}">
          <select id="deckSet" aria-label="Set"><option value="">All sets</option>${setOpts.map((s) => `<option value="${esc(s.code)}" ${s.code === f.set ? 'selected' : ''}>${esc(s.label)} · ${esc(s.name)}</option>`).join('')}</select>
          ${leader ? `
          <select id="deckType"><option value="">All types</option>${['CHARACTER', 'EVENT', 'STAGE'].map((t) => `<option value="${t}" ${t === f.type ? 'selected' : ''}>${typeLabel(t)}</option>`).join('')}</select>
          <select id="deckCost"><option value="">Any cost</option>${['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((c) => `<option value="${c}" ${c === f.cost ? 'selected' : ''}>Cost ${c}</option>`).join('')}</select>
          <select id="deckRarity" aria-label="Rarity"><option value="">All rarities</option>${['C', 'UC', 'R', 'SR', 'SEC', 'SP', 'TR', 'P'].map((r) => `<option ${r === f.rarity ? 'selected' : ''}>${r}</option>`).join('')}</select>
          <select id="deckCounter" aria-label="Counter">${[['', 'Any counter'], ['2000', '+2000 counter'], ['1000', '+1000 counter'], ['none', 'No counter']].map(([v, l]) => `<option value="${v}" ${v === f.counter ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <label class="check"><input type="checkbox" id="deckColors" ${f.onlyLeaderColors ? 'checked' : ''}> Leader colors only</label>` : ''}
          ${chipColors.length > 1 ? `<div class="chips">${chipColors.map((c) => `<button class="chip color-${c.toLowerCase()} ${f.colors.indexOf(c) !== -1 ? 'on' : ''}" data-action="deck-color" data-color="${c}">${c}</button>`).join('')}</div>` : ''}
        </div>
        <p class="muted small">${leader ? 'Click a card to add it; right-click to see its details. Use − in the deck list to remove. You can use as many copies as you own, up to 4 (cards marked "Any #" have no limit).' : 'Pick a Leader from the leaders you own.'}</p>
        ${browse.length ? `<div class="card-grid small">${browse.slice(0, f.limit).map((id) => {
          const c = DB.cards[id];
          const inDeck = leader ? (deck.cards[id] || 0) : 0;
          const cap = Math.min(maxCopies(c), owned[id] || 0);
          const full = leader && inDeck >= cap;
          return `<div class="tile ${full ? 'maxed' : ''} ${banClass(c)}" data-action="${leader ? 'deck-add' : 'set-leader'}" data-id="${esc(id)}" title="${esc(c.name)}">
            ${cardFace(c)}
            <div class="tile-tags">${leader ? `<span class="qty">${inDeck}/${cap}</span>${c.anyNumber && maxCopies(c) === Infinity ? '<span class="qty any-number" title="This card\'s effect lets you run any number of copies">Any #</span>' : ''}` : `<span class="qty">×${owned[id]}</span>`}</div>
          </div>`;
        }).join('')}</div>
        ${browse.length > f.limit ? `<div class="more"><button class="btn" data-action="deck-more">Show more (${browse.length - f.limit} left)</button></div>` : ''}`
        : `<div class="empty-state small"><p>${leader ? 'No owned cards match. Try turning off filters, or open more packs.' : 'You don\'t own any Leaders yet. Open packs (Leaders show up about every other pack) or add a starter deck.'}</p></div>`}
      </div>
      <div class="deck-panel">
        <div class="deck-name-row"><input class="deck-name" id="deckName" value="${esc(deck.name)}" aria-label="Deck name">${banFlag(deck)}</div>
        <div class="leader-slot" style="${leader ? colorStyle(leader) : ''}">
          ${leader ? `<div class="tile mini" data-action="show-card" data-id="${esc(leader.id)}">${cardFace(leader)}</div>
            <div><div class="eyebrow">Leader</div><b>${esc(leader.name)}</b><div class="muted small">${esc(leader.colors.join(' / '))} · ${leader.life} life · ${leader.power} power</div>
            <button class="link small" data-action="clear-leader">Change leader</button></div>`
            : '<div class="muted">No leader chosen</div>'}
        </div>
        <div class="deck-count ${n === 50 ? 'ok' : ''}"><b>${n}</b>/50 cards</div>
        <div class="tracker-title">Cost curve</div>
        <div class="curve">${curve.map((v, i) => `<div class="bar" title="Cost ${i === 10 ? '10+' : i}: ${v}"><div style="height:${(v / maxCurve * 100).toFixed(0)}%"></div><span>${i === 10 ? '10' : i}</span></div>`).join('')}</div>
        <div class="tracker-title">Counter <span class="muted">${ctr.cards} card${ctr.cards === 1 ? '' : 's'} · +${ctr.total.toLocaleString()} total</span></div>
        <div class="counter-tracker">
          <div class="ctr-stat c2k" title="Characters with a printed +2000 counter"><b>${ctr[2000]}</b><span>+2000</span></div>
          <div class="ctr-stat c1k" title="Characters with a printed +1000 counter"><b>${ctr[1000]}</b><span>+1000</span></div>
          ${ctr.other ? `<div class="ctr-stat" title="Characters with another printed counter value"><b>${ctr.other}</b><span>Other</span></div>` : ''}
          <div class="ctr-stat c0" title="Characters with no printed counter"><b>${ctr.none}</b><span>None</span></div>
        </div>
        ${traits.length ? `<div class="tracker-title">Archetypes <span class="muted">${traits.length} type${traits.length === 1 ? '' : 's'}</span></div>
        <div class="trait-list">${shownTraits.map(([t, k]) => `<div class="trait-row ${leaderTraits.indexOf(t) !== -1 ? 'leader-trait' : ''}" title="${esc(t)}: ${k} card${k === 1 ? '' : 's'}${leaderTraits.indexOf(t) !== -1 ? ' (shared with your Leader)' : ''}">
          <span class="trait-name">${esc(t)}</span><span class="trait-bar"><i style="width:${(k / Math.max(1, n) * 100).toFixed(0)}%"></i></span><b>${k}</b></div>`).join('')}
          ${traits.length > 8 ? `<button class="link small" data-action="deck-traits-all">${ui.deckTraitsAll ? 'Show fewer' : `Show all ${traits.length}`}</button>` : ''}</div>` : ''}
        <div class="deck-view-row">
          <div class="seg" role="group" aria-label="Deck view">
            <button class="${ui.deckView === 'list' ? 'on' : ''}" data-action="deck-view" data-view="list">☰ List</button>
            <button class="${ui.deckView === 'images' ? 'on' : ''}" data-action="deck-view" data-view="images">▦ Images</button>
          </div>
          <button class="btn small primary" data-action="test-hand" ${leader && n ? '' : 'disabled'}>🃏 Test hand</button>
        </div>
        ${['CHARACTER', 'EVENT', 'STAGE', 'UNKNOWN'].filter((t) => groups[t]).map((t) => `
          <div class="deck-group"><div class="group-title">${typeLabel(t)}s <span class="muted">${groups[t].reduce((a, id) => a + deck.cards[id], 0)}</span></div>
          ${ui.deckView === 'images' ? `<div class="deck-visual">${sortByCost(groups[t]).map((id) => {
            const c = DB.cards[id];
            if (!c) return '';
            return `<div class="tile dv-card ${isBanned(c) ? 'banned' : ''}" data-action="show-card" data-id="${esc(id)}" title="${esc(c.name)} (${esc(id)})">
              ${cardFace(c)}
              <span class="dv-qty">×${deck.cards[id]}</span>
              <span class="dv-ctl"><button data-action="deck-remove" data-id="${esc(id)}" aria-label="Remove one">−</button><button data-action="deck-add" data-id="${esc(id)}" aria-label="Add one">+</button></span>
            </div>`;
          }).join('')}</div>` : sortByCost(groups[t]).map((id) => {
            const c = DB.cards[id] || { name: id, colors: [], cost: '?' };
            return `<div class="deck-row ${DB.cards[id] && isBanned(c) ? 'is-banned' : ''}" style="${c.colors ? colorStyle(c) : ''}" ${DB.cards[id] && isBanned(c) ? `title="${esc(c.name)} is ${banWhy(c)}"` : ''}>
              <span class="cost">${c.cost != null ? esc(c.cost) : ''}</span>
              <button class="link name" data-action="show-card" data-id="${esc(id)}">${esc(c.name)}</button>
              <span class="muted small">${esc(id)}</span>
              <span class="row-ctl"><button data-action="deck-remove" data-id="${esc(id)}" aria-label="Remove one">−</button><b>${deck.cards[id]}</b><button data-action="deck-add" data-id="${esc(id)}" aria-label="Add one">+</button></span>
            </div>`;
          }).join('')}</div>`).join('')}
        ${issues.length ? `<ul class="issues">${issues.slice(0, 8).map((i) => `<li>${esc(i)}</li>`).join('')}${issues.length > 8 ? `<li>…and ${issues.length - 8} more</li>` : ''}</ul>` : '<div class="valid">✓ Deck is legal and built only from cards you own.</div>'}
        <div class="deck-actions">
          <button class="btn" data-action="export-deck">Copy decklist</button>
          <button class="btn" data-action="import-deck">Import list</button>
          <button class="btn" data-action="dup-deck">Duplicate</button>
          <button class="btn danger" data-action="delete-deck">Delete</button>
        </div>
      </div>
    </div>`;
  }

  function touchDeck(deck) { deck.updated = Date.now(); persist(); }

  function deckAdd(id, delta) {
    const deck = currentDeck();
    if (!deck) return;
    const c = DB.cards[id];
    const owned = Store.ownedById(profile());
    const cur = deck.cards[id] || 0;
    if (delta > 0) {
      if (!deck.leader) return;
      if (isBanned(c)) { toast(`${c.name} is ${banWhy(c)}, so it can't go in a deck.`); return; }
      const cap = Math.min(maxCopies(c), owned[id] || 0);
      if (cur >= cap) { toast(owned[id] > cur ? `Max ${maxCopies(c)} copies per card.` : `You only own ${owned[id] || 0} of ${c.name}.`); return; }
      if (deckCount(deck) >= 50) { toast('Deck already has 50 cards.'); return; }
      deck.cards[id] = cur + 1;
    } else {
      if (cur <= 1) delete deck.cards[id]; else deck.cards[id] = cur - 1;
    }
    touchDeck(deck);
    renderDecks();
  }

  // Decklist in the format the Batsu OPTCG sim imports: one "NxCARDID" per line,
  // no spaces, Leader first as 1x. The rest follow the sim's own export order:
  // color (game order), then Characters / Events / Stages, then cost, then card number.
  function deckText(deck) {
    const idOf = (id) => String(id).replace('#', '').replace(/_[a-z]\d+$/i, '').trim().toUpperCase();
    const lines = [];
    if (deck.leader) lines.push('1x' + idOf(deck.leader));
    const typeRank = { CHARACTER: 0, EVENT: 1, STAGE: 2 };
    const colorRank = (c) => { const i = c && c.colors.length ? DB.COLOR_ORDER.indexOf(c.colors[0]) : -1; return i === -1 ? 99 : i; };
    const counts = {};
    for (const id in deck.cards) {
      const n = Math.floor(Number(deck.cards[id]) || 0);
      if (n > 0) { const k = idOf(id); counts[k] = (counts[k] || 0) + n; }
    }
    Object.keys(counts).sort((a, b) => {
      const ca = DB.cards[a], cb = DB.cards[b];
      return (colorRank(ca) - colorRank(cb))
        || (((ca && typeRank[ca.type]) ?? 3) - ((cb && typeRank[cb.type]) ?? 3))
        || (((ca && ca.cost) || 0) - ((cb && cb.cost) || 0))
        || a.localeCompare(b);
    }).forEach((id) => lines.push(counts[id] + 'x' + id));
    return lines.join('\n');
  }

  function parseDeckText(text) {
    const out = { leader: null, cards: {} };
    const re = /(\d+)\s*x?\s*([A-Z]{1,3}\d{0,2}-\d{3})/gi;
    let m;
    while ((m = re.exec(text))) {
      const id = m[2].toUpperCase();
      const n = parseInt(m[1], 10);
      const c = DB.cards[id];
      if (!c) continue;
      if (c.type === 'LEADER' && !out.leader) out.leader = id;
      else if (c.type !== 'LEADER') out.cards[id] = (out.cards[id] || 0) + n;
    }
    return out;
  }

  /* ---------------- Profiles ---------------- */
  function renderProfiles() {
    const el = $('#view-profiles');
    const list = Object.values(state.profiles).sort((a, b) => a.created - b.created);
    const setCount = Object.keys(DB.sets).length;
    el.innerHTML = `
      <div class="profiles-head">
        <div><div class="eyebrow">Each profile has its own card pool, decks and pack history</div><h1>Profiles</h1></div>
        <div class="row">
          <button class="btn primary" data-action="new-profile">+ New profile</button>
          <button class="btn" data-action="import-profile">Import backup</button>
          <input type="file" id="importFile" accept="application/json,.json" hidden>
        </div>
      </div>
      <div class="profile-grid">
        ${list.map((p) => {
          const owned = Store.ownedById(p);
          const total = Object.values(p.collection).reduce((a, b) => a + b, 0);
          const active = p.id === state.activeId;
          return `<div class="profile-card ${active ? 'active' : 'switchable'}"${active ? '' : ` data-action="switch-profile" data-id="${esc(p.id)}" role="button" tabindex="0" title="Switch to ${esc(p.name)}"`}>
            <div class="row between"><h3>${esc(p.name)}</h3>${active ? '<span class="pill">Active</span>' : ''}</div>
            <div class="pstats">
              <div><b>${p.stats.packs.toLocaleString()}</b><span>packs</span></div>
              <div><b>${Object.keys(owned).length.toLocaleString()}</b><span>unique</span></div>
              <div><b>${total.toLocaleString()}</b><span>cards</span></div>
              <div><b>${Object.keys(p.decks).length}</b><span>decks</span></div>
            </div>
            <div class="muted small">Created ${new Date(p.created).toLocaleDateString()}</div>
            <div class="row wrap">
              ${active ? '' : `<button class="btn small primary" data-action="switch-profile" data-id="${esc(p.id)}">Switch to</button>`}
              <button class="btn small" data-action="rename-profile" data-id="${esc(p.id)}">Rename</button>
              <button class="btn small" data-action="export-profile" data-id="${esc(p.id)}">Export backup</button>
              <button class="btn small" data-action="history" data-id="${esc(p.id)}">Recent pulls</button>
              <button class="btn small danger" data-action="reset-profile" data-id="${esc(p.id)}">Reset</button>
              ${list.length > 1 ? `<button class="btn small danger" data-action="delete-profile" data-id="${esc(p.id)}">Delete</button>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="settings">
        <h2>Card data</h2>
        <p>Using the <b>${esc(DB.origin)}</b> card list, version <b>${esc(DB.version)}</b>: ${Object.keys(DB.cards).length.toLocaleString()} cards in ${setCount} sets. Card text and images come from the official English card list via a community dataset.</p>
        <div class="row wrap">
          <button class="btn" data-action="update-cards">Check for new sets</button>
          ${DB.origin === 'downloaded' ? '<button class="btn" data-action="reset-cards">Go back to built-in list</button>' : ''}
        </div>
        <p class="muted small">Profiles are saved in this browser on this computer. Export a backup to move them to another browser or keep them safe.</p>
      </div>`;
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // Confirmations and name prompts use SweetAlert2 (js/vendor/sweetalert2.all.min.js),
  // styled to the app theme in css/sweetalert-theme.css.
  const swalBase = {
    customClass: { popup: 'gl-swal', confirmButton: 'btn primary', cancelButton: 'btn', denyButton: 'btn' },
    buttonsStyling: false,
    reverseButtons: true,
    showCancelButton: true,
    cancelButtonText: 'Cancel',
    focusCancel: false,
    returnFocus: true,
  };
  function swal(opts) {
    if (!window.Swal) return Promise.resolve({ isConfirmed: window.confirm((opts.title || opts.titleText) + (opts.text ? '\n\n' + opts.text : '')) });
    const o = Object.assign({}, swalBase, opts);
    o.customClass = Object.assign({}, swalBase.customClass, opts.customClass || {});
    return window.Swal.fire(o);
  }
  // confirmModal(title, body, okLabel, onOk, opts): opts.tone = 'danger' (default) | 'primary'
  function confirmModal(title, body, okLabel, onOk, opts) {
    const tone = (opts && opts.tone) || 'danger';
    closeModal();
    return swal({
      titleText: title, text: body, icon: tone === 'danger' ? 'warning' : 'question',
      confirmButtonText: okLabel || 'OK',
      customClass: { confirmButton: 'btn ' + tone },
      focusCancel: tone === 'danger',
    }).then((r) => { if (r.isConfirmed && onOk) onOk(); return !!r.isConfirmed; });
  }
  function promptModal(title, value, onOk, okLabel) {
    closeModal();
    if (!window.Swal) { const v = (window.prompt(title, value || '') || '').trim(); if (v && onOk) onOk(v); return Promise.resolve(v || null); }
    return swal({
      titleText: title, input: 'text', inputValue: value || '',
      inputAttributes: { maxlength: '60', autocomplete: 'off', 'aria-label': title },
      confirmButtonText: okLabel || 'Save',
      didOpen: () => { const i = window.Swal.getInput(); if (i) i.select(); },
      inputValidator: (v) => (v && v.trim() ? null : 'Enter a name.'),
    }).then((r) => { if (r.isConfirmed) { const v = r.value.trim(); if (onOk) onOk(v); return v; } return null; });
  }

  function showHistory(id) {
    const p = state.profiles[id];
    const rows = p.history.slice(0, 30).map((h) => {
      const set = DB.sets[h.set];
      const hits = h.cards.map(Store.parseKey).filter((k) => { const c = DB.cards[k.id]; return c && (k.variant || ['SR', 'SEC'].indexOf(c.rarity) !== -1); });
      return `<li><span class="muted small">${new Date(h.t).toLocaleString()}</span> · <b>${esc(set ? set.label : h.set)}</b> ${h.kind === 'starter' ? 'starter deck' : 'pack'} ·
        ${hits.length ? hits.map((k) => `<button class="link" data-action="show-card" data-id="${esc(k.id)}" data-variant="${esc(k.variant)}">${esc(DB.cards[k.id].name)}${k.variant ? ' (' + esc(variantLabel(DB.cards[k.id], k.variant)) + ')' : ''}</button>`).join(', ') : '<span class="muted">no big hits</span>'}</li>`;
    });
    openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button><h3>Recent pulls: ${esc(p.name)}</h3>
      ${rows.length ? `<ul class="history">${rows.join('')}</ul>` : '<p class="muted">No packs opened yet.</p>'}`, 'wide');
  }

  async function updateCards() {
    toast('Downloading the latest card list…', 10000);
    try {
      const data = await CardDB.fetchLatest();
      if (data.version <= DB.version) { toast(`You already have the latest card list (${DB.version}).`); return; }
      await Store.idbSet('carddata', data);
      await loadDb();
      ui.lastOpen = null;
      render();
      toast(`Updated card list to ${DB.version}.`);
    } catch (e) {
      console.error(e);
      toast('Could not download the card list: ' + e.message, 6000);
    }
  }

  /* ---------------- render + events ---------------- */
  function render() {
    renderHeader();
    if (ui.tab === 'home' && window.Series) Series.render();
    if (ui.tab === 'packs') renderPacks();
    if (ui.tab === 'pool') renderPool();
    if (ui.tab === 'decks') renderDecks();
    if (ui.tab === 'profiles') renderProfiles();
    if (ui.tab === 'wheel' && window.PrizeWheel) PrizeWheel.render();
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('#tabs button');
    if (tabBtn) { ui.tab = tabBtn.dataset.tab; render(); window.scrollTo(0, 0); return; }
    if (e.target.closest('#profileLink')) { ui.tab = 'profiles'; render(); window.scrollTo(0, 0); return; }
    const a = e.target.closest('[data-action]');
    if (!a) return;
    const act = a.dataset.action;
    const p = profile();
    switch (act) {
      case 'close-modal': closeModal(); break;
      case 'pick-set': ui.packSet = a.dataset.set; renderPacks(); break;
      case 'open': doOpen(Number(a.dataset.n)); break;
      case 'open-starter': doStarter(); break;
      case 'keep-pull': keepPull(); break;
      case 'reroll-pull': rerollPull(); break;
      case 'discard-pull': discardPull(); break;
      case 'flip': flipTile(a); break;
      case 'reveal-all': {
        const tiles = $$('.pull.down');
        const multi = ui.lastOpen && ui.lastOpen.stage != null;
        tiles.forEach((t, i) => setTimeout(() => flipTile(t), i * 70));
        if (!multi) a.remove(); // pack-by-pack: flipTile swaps it for Next pack once the last card turns
        else a.disabled = true;
        break;
      }
      case 'next-pack': nextPack(); break;
      case 'skip-packs': skipPacks(); break;
      case 'show-card': showCard(a.dataset.id, a.dataset.variant || ''); break;
      case 'toggle-ban': {
        const id = a.dataset.id;
        const c = DB.cards[id];
        const on = !isBanned(c); // true: ban it, false: unban it
        Store.setCardBan(p, id, on, !!c.banned);
        const inDecks = Object.values(p.decks).filter((d) => d.leader === id || d.cards[id]).length;
        persist();
        showCard(id, a.dataset.variant || '');
        render();
        toast(on ? `${DB.cards[id].name} banned from decks.${inDecks ? ` It's still in ${inDecks} deck${inDecks > 1 ? 's' : ''}, flagged until you remove it.` : ''}` : `${DB.cards[id].name} unbanned.`);
        break;
      }
      case 'pool-color': {
        const c = a.dataset.color;
        const i = ui.pool.colors.indexOf(c);
        if (i === -1) ui.pool.colors.push(c); else ui.pool.colors.splice(i, 1);
        ui.pool.limit = 120;
        renderPool();
        break;
      }
      case 'pool-more': ui.pool.limit += 240; renderPool(); break;
      case 'deck-more': ui.deckBrowse.limit += 180; renderDecks(); break;
      case 'deck-color': {
        const c = a.dataset.color;
        const i = ui.deckBrowse.colors.indexOf(c);
        if (i === -1) ui.deckBrowse.colors.push(c); else ui.deckBrowse.colors.splice(i, 1);
        ui.deckBrowse.limit = 90;
        renderDecks();
        break;
      }
      case 'new-deck': {
        const d = { id: Store.uid('d'), name: 'Deck ' + (Object.keys(p.decks).length + 1), leader: null, cards: {}, created: Date.now(), updated: Date.now() };
        p.decks[d.id] = d;
        ui.deckId = d.id;
        ui.deckBrowse.q = '';
        persist();
        renderDecks();
        break;
      }
      case 'pick-deck': ui.deckId = a.dataset.deck; renderDecks(); break;
      case 'set-leader': {
        const deck = currentDeck();
        const pick = DB.cards[a.dataset.id];
        if (isBanned(pick)) { toast(`${pick.name} is ${banWhy(pick)}, so it can't lead a deck.`); break; }
        deck.leader = a.dataset.id;
        const L = DB.cards[deck.leader];
        ui.deckBrowse.q = '';
        // drop cards that no longer match the leader's colors
        for (const id in deck.cards) { const c = DB.cards[id]; if (!c || !c.colors.some((x) => L.colors.indexOf(x) !== -1)) delete deck.cards[id]; }
        touchDeck(deck);
        renderDecks();
        break;
      }
      case 'clear-leader': { const deck = currentDeck(); deck.leader = null; ui.deckBrowse.q = ''; touchDeck(deck); renderDecks(); break; }
      case 'deck-add': deckAdd(a.dataset.id, +1); break;
      case 'deck-remove': deckAdd(a.dataset.id, -1); break;
      case 'deck-view': ui.deckView = a.dataset.view; renderDecks(); break;
      case 'deck-traits-all': ui.deckTraitsAll = !ui.deckTraitsAll; renderDecks(); break;
      case 'test-hand': case 'th-new': dealTestHand(false); break;
      case 'th-mulligan': dealTestHand(true); break;
      case 'th-life': testHand.showLife = !testHand.showLife; renderTestHand(); break;
      case 'th-draw': if (testHand.lib.length) { testHand.hand.push(testHand.lib.shift()); renderTestHand(); } break;
      case 'export-deck': {
        const text = deckText(currentDeck());
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
          .then(() => toast('Decklist copied. Paste it into the Batsu sim.'))
          .catch(() => {
            openModal(`<button class="close" data-action="close-modal">×</button><h3>Decklist</h3><p class="muted small">Copy this and paste it into the Batsu sim's deck import.</p><textarea id="exportDeckText" class="code" rows="16" readonly>${esc(text)}</textarea>`, 'narrow');
            const ta = $('#exportDeckText'); if (ta) { ta.focus(); ta.select(); }
          });
        break;
      }
      case 'import-deck': {
        openModal(`<button class="close" data-action="close-modal">×</button><h3>Import a decklist</h3>
          <p class="muted small">Paste lines like <code>4xOP01-016</code>. Cards you don't own are added to the list but flagged until you pull them.</p>
          <textarea id="importDeckText" class="code" rows="14" placeholder="1xOP01-001&#10;4xOP01-016"></textarea>
          <div class="row end"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="importDeckOk">Replace this deck</button></div>`, 'narrow');
        $('#importDeckOk').onclick = () => {
          const parsed = parseDeckText($('#importDeckText').value);
          const deck = currentDeck();
          deck.leader = parsed.leader || deck.leader;
          deck.cards = parsed.cards;
          touchDeck(deck);
          closeModal();
          renderDecks();
        };
        break;
      }
      case 'dup-deck': {
        const src = currentDeck();
        const d = JSON.parse(JSON.stringify(src));
        d.id = Store.uid('d'); d.name = src.name + ' (copy)'; d.created = d.updated = Date.now();
        p.decks[d.id] = d; ui.deckId = d.id; persist(); renderDecks();
        break;
      }
      case 'delete-deck': {
        const d = currentDeck();
        confirmModal('Delete deck?', `"${d.name}" will be deleted. Your cards stay in the pool.`, 'Delete deck', () => { delete p.decks[d.id]; ui.deckId = null; persist(); renderDecks(); });
        break;
      }
      case 'new-profile':
        promptModal('New profile name', 'Player ' + (Object.keys(state.profiles).length + 1), (name) => {
          const np = Store.newProfile(name);
          state.profiles[np.id] = np;
          switchProfile(np.id);
          toast(`Created and switched to ${name}.`);
        }, 'Create');
        break;
      case 'switch-profile': switchProfile(a.dataset.id); toast(`Switched to ${profile().name}.`); break;
      case 'rename-profile': {
        const t = state.profiles[a.dataset.id];
        promptModal('Rename profile', t.name, (name) => { t.name = name; persist(); render(); });
        break;
      }
      case 'export-profile': {
        const t = state.profiles[a.dataset.id];
        download(`optcg-profile-${t.name.replace(/[^\w-]+/g, '_')}.json`, JSON.stringify({ app: 'grand-line-pack-sim', version: 1, profile: t }, null, 1));
        break;
      }
      case 'import-profile': $('#importFile').click(); break;
      case 'history': showHistory(a.dataset.id); break;
      case 'reset-profile': {
        const t = state.profiles[a.dataset.id];
        confirmModal('Reset profile?', `This empties ${t.name}'s card pool, decks and pack history. Export a backup first if you might want it back.`, 'Reset', () => {
          const fresh = Store.newProfile(t.name); fresh.id = t.id; fresh.created = t.created;
          state.profiles[t.id] = fresh; ui.lastOpen = null; ui.deckId = null; persist(true); render();
        });
        break;
      }
      case 'delete-profile': {
        const t = state.profiles[a.dataset.id];
        confirmModal('Delete profile?', `${t.name} and all of its cards and decks will be deleted.`, 'Delete profile', () => {
          delete state.profiles[t.id];
          if (state.activeId === t.id) state.activeId = Object.keys(state.profiles)[0];
          ui.lastOpen = null; ui.deckId = null; persist(true); render();
        });
        break;
      }
      case 'update-cards': updateCards(); break;
      case 'reset-cards':
        Store.idbDel('carddata').then(loadDb).then(() => { render(); toast(`Using built-in card list ${DB.version}.`); });
        break;
    }
  });

  // Right-click a card (deck builder, pool, pack results, deck list rows) to open its info.
  // Face-down cards stay hidden, and cards inside an open dialog keep the browser's menu.
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('#modal, .swal2-container')) return;
    let t = e.target.closest('.tile[data-id]');
    if (!t) { const row = e.target.closest('.deck-row'); t = row && row.querySelector('[data-action="show-card"][data-id]'); }
    if (!t || t.dataset.action === 'flip' || !DB.cards[t.dataset.id]) return;
    e.preventDefault();
    showCard(t.dataset.id, t.dataset.variant || '');
  });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  // Profile cards: Enter / Space on a focused (non-active) card switches to it, like a click.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest && e.target.closest('.profile-card[data-action="switch-profile"]');
    if (!card || e.target !== card) return;
    e.preventDefault();
    card.click();
  });

  let inputTimer = null;
  document.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'poolQ') {
      ui.pool.q = e.target.value; ui.pool.limit = 120;
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => { const pos = e.target.selectionStart; renderPool(); const n = $('#poolQ'); n.focus(); n.setSelectionRange(pos, pos); }, 200);
    } else if (id === 'deckQ') {
      ui.deckBrowse.q = e.target.value; ui.deckBrowse.limit = 90;
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => { const pos = e.target.selectionStart; renderDecks(); const n = $('#deckQ'); n.focus(); n.setSelectionRange(pos, pos); }, 200);
    } else if (id === 'deckName') {
      const d = currentDeck(); if (d) { d.name = e.target.value || 'Untitled deck'; touchDeck(d); }
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    switch (t.id) {
      case 'animToggle': state.settings.animate = t.checked; persist(); break;
      case 'poolSet': ui.pool.set = t.value; ui.pool.limit = 120; renderPool(); break;
      case 'poolType': ui.pool.type = t.value; ui.pool.limit = 120; renderPool(); break;
      case 'poolRarity': ui.pool.rarity = t.value; ui.pool.limit = 120; renderPool(); break;
      case 'poolShow': ui.pool.show = t.value; ui.pool.limit = 120; renderPool(); break;
      case 'poolSort': ui.pool.sort = t.value; renderPool(); break;
      case 'deckType': ui.deckBrowse.type = t.value; renderDecks(); break;
      case 'deckCost': ui.deckBrowse.cost = t.value; ui.deckBrowse.limit = 90; renderDecks(); break;
      case 'deckRarity': ui.deckBrowse.rarity = t.value; ui.deckBrowse.limit = 90; renderDecks(); break;
      case 'deckCounter': ui.deckBrowse.counter = t.value; ui.deckBrowse.limit = 90; renderDecks(); break;
      case 'deckSet': ui.deckBrowse.set = t.value; ui.deckBrowse.limit = 90; renderDecks(); break;
      case 'deckColors': ui.deckBrowse.onlyLeaderColors = t.checked; renderDecks(); break;
      case 'deckName': renderDecks(); break;
      case 'importFile': {
        const file = t.files && t.files[0];
        if (!file) return;
        file.text().then((txt) => {
          const data = JSON.parse(txt);
          const np = data && data.profile;
          if (!np || typeof np.collection !== 'object') throw new Error('Not a profile backup file');
          Store.normalize(np);
          np.id = Store.uid('p');
          if (Object.values(state.profiles).some((x) => x.name === np.name)) np.name += ' (imported)';
          state.profiles[np.id] = np;
          persist(true);
          render();
          toast(`Imported ${np.name}.`);
        }).catch((err) => toast('Import failed: ' + err.message, 5000)).finally(() => { t.value = ''; });
        break;
      }
    }
  });

  // Remember which pack groups the user opened or collapsed.
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d && d.tagName === 'DETAILS' && d.dataset.group && d.closest('.set-list')) ui.setGroups[d.dataset.group] = d.open;
  }, true);

  document.addEventListener('submit', (e) => {
    if (e.target.id === 'packCountForm') { e.preventDefault(); openCustomCount(); }
  });

  window.addEventListener('store-error', (e) => toast(e.detail, 8000));
  window.addEventListener('beforeunload', () => persist(true));

  loadDb().then(() => {
    // Open packs starts on the set the progression series is on.
    const cur = window.Series ? Series.currentSet(profile()) : '';
    if (cur && DB.sets[cur]) ui.packSet = cur;
    render();
  });

  // exposed for tests
  window.__app = { get DB() { return DB; }, get state() { return state; }, ui, parseDeckText, validateDeck, deckText,
    profile, persist, render, cardFace, openModal, closeModal, toast, showCard, confirmModal, promptModal };
})();
