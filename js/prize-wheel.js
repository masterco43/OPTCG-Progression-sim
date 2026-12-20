/* Prize wheel: a default wheel plus one custom wheel per profile.
   Prizes: a card of a rarity (the player picks which one), a starter deck card (also picked), Mane Mane No Mi (copy a card you or an opponent owns, or any card),
   and Ban / Unban / Reroll tickets that are kept in the profile until used.
   Self-contained: talks to the app only through window.__app and Store. */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;
  const profile = () => A().profile();

  const SPIN_MS = 4200;
  const SPINS_LIMIT = 30;
  const MAX_SLICES = 24;
  const MAX_WEIGHT = 9;

  // Every kind of prize a slice can hold. "rarity" prizes carry the rarity in `value`;
  // `rarities` are the card rarities the player can pick from when they claim it.
  const RARITY_PRIZES = [
    { value: 'CL', label: 'Common / Leader', rarities: ['C', 'L'] },
    { value: 'UC', label: 'Uncommon', rarities: ['UC'] },
    { value: 'R', label: 'Rare', rarities: ['R'] },
    { value: 'SR', label: 'Super Rare', rarities: ['SR'] },
    { value: 'SEC', label: 'Secret Rare', rarities: ['SEC'] },
    { value: 'ALT', label: 'Alt art' },
    { value: 'P', label: 'Promo', rarities: ['P'] },
  ];
  // Slices saved before Common and Leader were merged, and before SP / TR were taken off.
  const OLD_RARITY = { C: 'CL', L: 'CL', SP: null, TR: null };
  // Rarity prizes in order, lowest first. Winning one lets the player pick a card of that rarity or any lower one.
  const RARITY_LADDER = ['CL', 'UC', 'R', 'SR', 'SEC'];
  function rarityTiers(r) {
    const i = RARITY_LADDER.indexOf(r);
    return i > 0 ? RARITY_LADDER.slice(0, i + 1) : null;
  }
  const rarityLabel = (r) => (RARITY_PRIZES.find((x) => x.value === r) || { label: r }).label;
  const OLD_LABEL = { C: 'Common', L: 'Leader', SP: 'SP card', TR: 'Treasure Rare' };
  const OTHER_PRIZES = [
    { type: 'starter', label: 'Starter deck card' },
    { type: 'copy', label: 'Mane Mane No Mi' },
    { type: 'ban', label: 'Ban ticket' },
    { type: 'unban', label: 'Unban ticket' },
    { type: 'reroll', label: 'Reroll ticket' },
    { type: 'text', label: 'Custom prize' },
  ];
  const TICKETS = [
    { type: 'copy', label: 'Mane Mane No Mi', icon: '🎭', help: 'Copy a card you or an opponent owns, or any card: add one more of that print to your pool.' },
    { type: 'ban', label: 'Ban ticket', icon: '⛔', help: 'Ban any card from your own decks.' },
    { type: 'unban', label: 'Unban ticket', icon: '✅', help: 'Lift a ban on one card for your own decks.' },
    { type: 'reroll', label: 'Reroll ticket', icon: '🔁', help: 'Reroll a pack opening' },
  ];

  // The default wheel: one slice per card rarity, a starter deck card, Mane Mane No Mi and the three tickets.
  const DEFAULT_SLICES = ['CL', 'UC', 'R', 'SR', 'SEC'].map((r) => ({ type: 'rarity', value: r }))
    .concat([{ type: 'starter' }, { type: 'copy' }, { type: 'ban' }, { type: 'unban' }, { type: 'reroll' }])
    .map((s) => Object.assign({ weight: 1, label: prizeName(s) }, s));

  // Ten bright colours, one per default slice, so every wedge on the default wheel looks different.
  const PALETTE = [
    { bg: '#F1BF4F', fg: '#402D00' }, // gold
    { bg: '#DC2626', fg: '#FFFFFF' }, // red
    { bg: '#2563EB', fg: '#FFFFFF' }, // blue
    { bg: '#19A388', fg: '#002820' }, // teal
    { bg: '#9333EA', fg: '#FFFFFF' }, // purple
    { bg: '#F97316', fg: '#2A1400' }, // orange
    { bg: '#DB2777', fg: '#FFFFFF' }, // pink
    { bg: '#22C55E', fg: '#052E12' }, // green
    { bg: '#06B6D4', fg: '#042F36' }, // cyan
    { bg: '#4F46E5', fg: '#FFFFFF' }, // indigo
  ];

  const st = { which: 'default', spinning: false, rotation: 0, pick: null };

  // A slice's colour: the colour the player picked for it, or the palette colour for its place on the wheel.
  // (The last slice skips the first palette colour so it doesn't match the slice next to it.)
  function paletteColor(i, n) {
    let ci = i % PALETTE.length;
    if (i === n - 1 && i > 0 && ci === 0) ci = 1;
    return PALETTE[ci];
  }
  function validHex(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); }
  // Dark text on light wedges, white text on dark ones.
  function textOn(hex) {
    const ch = [1, 3, 5].map((k) => { const v = parseInt(hex.substr(k, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    return lum > 0.22 ? '#14110A' : '#FFFFFF';
  }
  function sliceColor(slices, i) {
    const c = slices[i] && slices[i].color;
    return validHex(c) ? { bg: c.toUpperCase(), fg: textOn(c) } : paletteColor(i, slices.length);
  }

  function prizeName(s) {
    if (s.type === 'rarity') { const r = RARITY_PRIZES.find((x) => x.value === s.value); return r ? r.label : s.value; }
    const o = OTHER_PRIZES.find((x) => x.type === s.type);
    return o ? o.label : 'Prize';
  }
  function typeKey(s) { return s.type === 'rarity' ? 'r:' + s.value : s.type; }
  function fromTypeKey(k) { return k.indexOf('r:') === 0 ? { type: 'rarity', value: k.slice(2) } : { type: k }; }
  function prizeOptions(selected) {
    return `<optgroup label="Card of your choice">${RARITY_PRIZES.map((r) => `<option value="r:${r.value}" ${selected === 'r:' + r.value ? 'selected' : ''}>${esc(/card$/i.test(r.label) ? r.label : r.label + ' card')}</option>`).join('')}</optgroup>
      <optgroup label="Other">${OTHER_PRIZES.map((o) => `<option value="${o.type}" ${selected === o.type ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</optgroup>`;
  }

  /* ---------------- saved data (per profile) ---------------- */
  function normalize(p) {
    p.tickets = Object.assign({ copy: 0, ban: 0, unban: 0, reroll: 0 }, p.tickets || {});
    p.spins = Array.isArray(p.spins) ? p.spins : [];
    if (p.wheel && !Array.isArray(p.wheel.slices)) p.wheel = null;
    if (p.wheel) migrateSlices(p.wheel);
    return p;
  }
  // Old custom wheels: Common and Leader slices become "Common / Leader"; SP and TR slices are removed.
  function migrateSlices(w) {
    if (!w.slices.some((s) => s.type === 'rarity' && s.value in OLD_RARITY)) return;
    w.slices = w.slices.filter((s) => {
      if (s.type !== 'rarity' || !(s.value in OLD_RARITY)) return true;
      const wasDefaultName = !s.label || s.label === OLD_LABEL[s.value];
      const to = OLD_RARITY[s.value];
      if (!to) return false;
      s.value = to;
      if (wasDefaultName) s.label = prizeName(s);
      return true;
    });
    if (w.slices.length < 2) w.slices = DEFAULT_SLICES.map((s) => Object.assign({}, s));
  }
  function customSlices(p) {
    if (!p.wheel) p.wheel = { slices: DEFAULT_SLICES.map((s) => Object.assign({}, s)) };
    return p.wheel.slices;
  }
  function activeSlices() {
    const p = normalize(profile());
    return st.which === 'custom' ? customSlices(p) : DEFAULT_SLICES;
  }

  /* ---------------- prizes ---------------- */
  function altVariants(c) { return c.variants.filter((v) => !(v.key === c.specialKey && c.specialRarity)); }

  const isStarterSet = (code) => CardDB.kindOf(code || '') === 'starter';

  /* ---------------- "Available sets only" ---------------- */
  // A per-profile switch (p.wheelAvailOnly; on unless set to false, so on by default). While it's on and a series is running, every card the wheel lets a
  // player pick (rarity prizes, Starter deck card, and "Other: any card") must be in a booster set or starter deck
  // that was out by the series' current set: the same list as Home's "Available sets" (js/available-sets.js).
  // Promos have no release dates in the app, so Promo prizes are not limited.
  let scopeCache = null;
  const limitOn = (p) => !!p && p.wheelAvailOnly !== false;
  function seriesSet(p) { return window.Series && Series.currentSet ? Series.currentSet(p) : ''; }
  function limitScope() {
    const p = profile();
    if (!p || !limitOn(p) || !window.AvailableSets) return null;
    const code = seriesSet(p);
    if (!code || !A().DB.sets[code]) return null;
    const DB = A().DB;
    if (scopeCache && scopeCache.code === code && scopeCache.DB === DB && scopeCache.n === Object.keys(DB.sets).length) return scopeCache;
    const a = AvailableSets.available(code, Series.setOrder());
    const sets = a.boosters.concat(a.starters);
    const ids = new Set();
    sets.forEach((s) => s.ids.forEach((id) => ids.add(id)));
    scopeCache = { code, DB, n: Object.keys(DB.sets).length, codes: new Set(sets.map((s) => s.code)), ids, boosters: a.boosters.length, starters: a.starters.length };
    return scopeCache;
  }
  // True if a card can be picked under the switch (always true when it's off). Promos pass.
  function cardAllowed(c, sc) {
    if (!sc) return true;
    if (c.rarity === 'P' || CardDB.kindOf(c.homeSet || '') === 'promo') return true;
    return sc.ids.has(c.id) || sc.codes.has(c.homeSet);
  }
  function setAllowed(code, sc) { return !sc || sc.codes.has(code); }
  // Every print a "rarity" prize lets the player choose from, optionally only from one set.
  // Cards from starter decks are left out: those come only from the Starter deck card prize.
  // Returns [{ c, variant }]. Old saves may still hold SP / TR prizes, so those still work here.
  function cardsOfRarity(r, setCode) {
    const DB = A().DB;
    const okSet = (code) => !isStarterSet(code) && (!setCode || code === setCode);
    const rp = RARITY_PRIZES.find((x) => x.value === r);
    const rarities = rp && rp.rarities ? rp.rarities : [r];
    const sc = limitScope();
    const list = [];
    for (const id in DB.cards) {
      const c = DB.cards[id];
      if (!cardAllowed(c, sc)) continue;
      if (r === 'SP' || r === 'TR') {
        if (c.specialRarity === r && okSet(c.specialSet)) list.push({ c, variant: c.specialKey });
      } else if (r === 'ALT') {
        if (okSet(c.homeSet)) altVariants(c).forEach((v) => list.push({ c, variant: v.key }));
      } else if (rarities.indexOf(c.rarity) !== -1 && (r === 'P' ? !isStarterSet(c.homeSet) : okSet(c.homeSet))) list.push({ c, variant: '' });
    }
    return list;
  }
  // Every card in a starter deck (or in one starter deck), for the Starter deck card prize.
  function starterCards(setCode) {
    const DB = A().DB;
    const seen = {};
    const list = [];
    const sc = limitScope();
    Object.values(DB.sets).filter((s) => s.starter && setAllowed(s.code, sc) && (!setCode || s.code === setCode)).forEach((s) => s.ids.forEach((id) => {
      if (seen[id] || !DB.cards[id]) return;
      seen[id] = 1;
      list.push({ c: DB.cards[id], variant: '' });
    }));
    return list;
  }

  // Work out what a slice gives, before the wheel stops, so the result is fixed once spun.
  function resolvePrize(slice) {
    const prize = { type: slice.type, value: slice.value || '', label: slice.label || prizeName(slice) };
    if (slice.type === 'rarity') {
      // No card is drawn: the player picks which card of this rarity they want when they claim it.
      if (!cardsOfRarity(slice.value, '').length) { prize.type = 'text'; prize.note = `No ${prizeName(slice)} cards in the card list.`; }
      return prize;
    } else if (slice.type === 'starter') {
      // Like rarity prizes, the player picks which starter deck card they want when they claim it.
      if (!starterCards('').length) { prize.type = 'text'; prize.note = 'No starter decks in the card list.'; }
    }
    return prize;
  }

  function weightTotal(slices) { return slices.reduce((a, s) => a + Math.max(1, s.weight || 1), 0); }

  function spin(useTicket) {
    if (st.spinning) return;
    const p = normalize(profile());
    if (p.pendingPrize && !useTicket) { A().toast('Claim your last prize first (or use a reroll ticket).'); return; }
    if (useTicket) {
      if (!p.pendingPrize) return;
      if (p.tickets.reroll < 1) { A().toast('You have no reroll tickets.'); return; }
      p.tickets.reroll -= 1;
      logSpin(p, p.pendingPrize, 'rerolled');
      p.pendingPrize = null;
    }
    const slices = activeSlices();
    if (!slices.length) return;
    const total = weightTotal(slices);
    let roll = Math.random() * total;
    let idx = 0, acc = 0;
    for (; idx < slices.length; idx++) { acc += Math.max(1, slices[idx].weight || 1); if (roll < acc) break; }
    idx = Math.min(idx, slices.length - 1);
    const startW = slices.slice(0, idx).reduce((a, s) => a + Math.max(1, s.weight || 1), 0);
    const sweep = (Math.max(1, slices[idx].weight || 1) / total) * 360;
    // Land somewhere inside the slice, not always dead centre.
    const target = (startW / total) * 360 + sweep * (0.2 + Math.random() * 0.6);
    const prize = resolvePrize(slices[idx]);
    prize.wheel = st.which;
    prize.t = Date.now();

    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = reduce ? 0 : SPIN_MS;
    const extra = 360 * (5 + Math.floor(Math.random() * 3));
    const targetMod = (360 - target) % 360;
    const curMod = ((st.rotation % 360) + 360) % 360;
    const nextRotation = st.rotation + extra + ((targetMod - curMod + 360) % 360);
    st.spinning = true;
    const pid = state().activeId;
    p.pendingPrize = prize; // saved right away, so reloading the page can't dodge a prize
    A().persist(true);
    render(); // draws the wheel at its old angle
    const fromRotation = st.rotation;
    st.rotation = nextRotation;
    const rotor = $('#pwRotor');
    if (rotor) {
      rotor.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.14, 0.86, 0.18, 1)` : 'none';
      // next frame, so the transition runs from the old angle
      requestAnimationFrame(() => requestAnimationFrame(() => { rotor.style.transform = `rotate(${st.rotation}deg)`; }));
    }
    // Ticks as each wedge edge passes the pointer (see js/wheel-sound.js).
    if (window.WheelSound) {
      let acc = 0;
      const edges = slices.map((s) => { const e = (acc / total) * 360; acc += Math.max(1, s.weight || 1); return e; });
      WheelSound.track('pwRotor', edges, fromRotation, ms);
    }
    setTimeout(() => {
      st.spinning = false;
      if (window.WheelSound) WheelSound.win();
      const who = state().profiles[pid];
      if (who) A().toast(`${who.name} won: ${prizeText(prize)}`, 3500);
      if (A().ui.tab === 'wheel') render();
    }, ms + 120);
  }
  const state = () => A().state;

  function prizeText(prize) {
    if (prize.card) {
      const c = A().DB.cards[prize.card.id];
      return `${prize.label}: ${c ? c.name : prize.card.id} (${prize.card.id})`;
    }
    if (prize.type === 'rarity') return `${prize.label} card of your choice`;
    return prize.label;
  }

  function logSpin(p, prize, outcome) {
    p.spins.unshift({ t: prize.t || Date.now(), wheel: prize.wheel, label: prize.label, type: prize.type, card: prize.card || null, outcome });
    if (p.spins.length > SPINS_LIMIT) p.spins.length = SPINS_LIMIT;
  }

  function claim() {
    const p = normalize(profile());
    const prize = p.pendingPrize;
    if (!prize || st.spinning) return;
    if (prize.type === 'rarity' && !prize.card) { st.pick = { type: 'choose', rarity: prize.value, label: prize.label, q: '', set: '', setQ: '', rar: prize.value }; openPicker(); return; }
    if (prize.type === 'starter' && !prize.card) { st.pick = { type: 'choose', rarity: 'ST', label: prize.label, q: '', set: '', setQ: '', rar: '' }; openPicker(); return; }
    let msg;
    if (prize.card) {
      const k = Store.printKey(prize.card.id, prize.card.variant);
      p.collection[k] = (p.collection[k] || 0) + 1;
      msg = `Added ${A().DB.cards[prize.card.id].name} to your pool.`;
    } else if (p.tickets[prize.type] != null) {
      p.tickets[prize.type] += 1;
      msg = `${prizeName(prize)} saved. Use it from "Your tickets" whenever you like.`;
    } else {
      msg = `Noted: ${prize.label}.`;
    }
    logSpin(p, prize, 'claimed');
    p.pendingPrize = null;
    A().persist();
    render();
    A().toast(msg);
  }

  /* ---------------- ticket use ---------------- */
  function useTicket(type) {
    const p = normalize(profile());
    if (!(p.tickets[type] > 0)) { A().toast(`You have no ${prizeName({ type })}s.`); return; }
    if (type === 'reroll') {
      A().confirmModal('Spend a reroll ticket?', 'Use this when you reroll something outside the wheel, like a pack. To respin a wheel prize, use the Reroll button under the prize instead.', 'Spend 1 ticket', spendReroll, { tone: 'primary' });
      return;
    }
    // src: where the cards come from: a profile id (that profile's pool) or ANY ("Other": every card in the game).
    st.pick = { type, q: '', target: state().activeId, src: type === 'copy' ? state().activeId : ANY, set: '', setQ: '', rar: '' };
    openPicker();
  }
  function spendReroll() {
    const p = normalize(profile());
    if (p.tickets.reroll > 0) { p.tickets.reroll -= 1; logSpin(p, { t: Date.now(), wheel: '', label: 'Reroll ticket', type: 'reroll' }, 'used'); A().persist(); A().toast('Reroll ticket spent.'); }
    render();
  }

  /* ---------------- "Other": any card in the game ---------------- */
  // Mane Mane No Mi and the Ban ticket can pick from a player's pool or from every card (in and out of starter decks),
  // with the same search, set dropdown and rarity chips as the card chooser.
  const ANY = '*';
  const isOther = () => !!st.pick && (st.pick.type === 'copy' || st.pick.type === 'ban') && st.pick.src === ANY;
  const OTHER_RARITIES = [
    { value: 'L', label: 'Leader' }, { value: 'C', label: 'Common' }, { value: 'UC', label: 'Uncommon' }, { value: 'R', label: 'Rare' },
    { value: 'SR', label: 'Super Rare' }, { value: 'SEC', label: 'Secret Rare' }, { value: 'P', label: 'Promo' },
  ];
  function otherRarities() { return st.pick.type === 'copy' ? OTHER_RARITIES.concat([{ value: 'ALT', label: 'Alt art' }]) : OTHER_RARITIES; }
  // Every card (and, for a copy, every alt print) matching the set and rarity filters. Returns [{ c, variant }].
  function anyCards(setCode, rar, withVariants) {
    const DB = A().DB;
    const inSet = setCode && DB.sets[setCode] ? new Set(DB.sets[setCode].ids) : null;
    const sc = limitScope();
    const list = [];
    for (const id in DB.cards) {
      const c = DB.cards[id];
      if (inSet && !inSet.has(id)) continue;
      if (!cardAllowed(c, sc)) continue;
      if (rar !== 'ALT' && (!rar || c.rarity === rar)) list.push({ c, variant: '' });
      if (withVariants && (!rar || rar === 'ALT')) c.variants.forEach((v) => list.push({ c, variant: v.key }));
    }
    return list;
  }

  function pickerCandidates() {
    const DB = A().DB;
    const p = profile();
    const q = st.pick.q.trim().toLowerCase();
    const match = (c) => !q || c.name.toLowerCase().indexOf(q) !== -1 || c.id.toLowerCase().indexOf(q) !== -1;
    const out = [];
    if (st.pick.type === 'choose') {
      if (st.pick.rarity === 'ST') {
        starterCards(st.pick.set).forEach((x) => { if (match(x.c)) out.push(x); });
        out.sort((a, b) => a.c.id.localeCompare(b.c.id));
        return out;
      }
      const tiers = st.pick.rar ? [st.pick.rar] : (rarityTiers(st.pick.rarity) || [st.pick.rarity]);
      tiers.forEach((r) => cardsOfRarity(r, st.pick.set).forEach((x) => { if (match(x.c)) out.push(x); }));
      out.sort((a, b) => a.c.id.localeCompare(b.c.id) || a.variant.localeCompare(b.variant));
      return out;
    }
    if (isOther()) {
      const t = st.pick.type === 'ban' ? state().profiles[st.pick.target] : null;
      anyCards(st.pick.set, st.pick.rar, st.pick.type === 'copy').forEach((x) => {
        if (!match(x.c)) return;
        if (t) x.already = (x.c.banned && !Store.isHouseUnbanned(t, x.c.id)) || Store.isHouseBanned(t, x.c.id);
        out.push(x);
      });
      out.sort((a, b) => a.c.id.localeCompare(b.c.id) || a.variant.localeCompare(b.variant));
      return out;
    }
    if (st.pick.type === 'copy') {
      const from = state().profiles[st.pick.src] || p;
      const coll = from.collection || {};
      for (const k in coll) {
        if (!coll[k]) continue;
        const { id, variant } = Store.parseKey(k);
        const c = DB.cards[id];
        if (c && match(c)) out.push({ c, variant, n: coll[k] });
      }
      out.sort((a, b) => a.c.id.localeCompare(b.c.id) || a.variant.localeCompare(b.variant));
    } else if (st.pick.type === 'unban') {
      for (const id in DB.cards) {
        const c = DB.cards[id];
        const banned = (c.banned && !Store.isHouseUnbanned(p, id)) || Store.isHouseBanned(p, id);
        if (banned && match(c)) out.push({ c, variant: '', why: Store.isHouseBanned(p, id) ? 'Your ban list' : 'Official ban' });
      }
      out.sort((a, b) => a.c.id.localeCompare(b.c.id));
    } else if (st.pick.type === 'ban') {
      // Pick from one player's pool: each card they own once, whatever the print.
      const t = state().profiles[st.pick.target];
      const coll = (state().profiles[st.pick.src] || p).collection || {};
      const owned = {};
      for (const k in coll) if (coll[k]) owned[Store.parseKey(k).id] = 1;
      for (const id in owned) {
        const c = DB.cards[id];
        if (!c || !match(c)) continue;
        const already = (c.banned && !Store.isHouseUnbanned(t, id)) || Store.isHouseBanned(t, id);
        out.push({ c, variant: '', already });
      }
      out.sort((a, b) => a.c.id.localeCompare(b.c.id));
    }
    return out;
  }

  function pickerResults() {
    const list = pickerCandidates();
    const shown = list.slice(0, 60);
    const type = st.pick.type;
    if (!list.length) {
      const msg = isOther() ? 'No cards match. Try another set or rarity.'
        : type === 'copy' || type === 'ban' ? 'No cards in that pool match. Pick "Other: any card" to search every card.'
        : type === 'unban' ? 'No banned cards match. Nothing is banned for this profile right now.'
        : type === 'choose' && st.pick.set ? (st.pick.rarity === 'ST' ? 'No cards in that starter deck match.' : 'No cards of this rarity in that set match.') : 'No cards match.';
      return `<p class="muted pw-pick-empty">${msg}</p>`;
    }
    return `<div class="card-grid small pw-pick-grid">${shown.map((x) => {
      const tag = type === 'choose' ? `${!x.variant && (rarityTiers(st.pick.rarity) || st.pick.rarity === 'ST') ? `<span class="rar rar-${esc(x.c.rarity)}">${esc(x.c.rarity)}</span>` : ''}<span class="pw-why">${esc(x.c.id)}</span>` : type === 'copy' ? (x.n ? `<span class="qty">×${x.n}</span>` : `${!x.variant ? `<span class="rar rar-${esc(x.c.rarity)}">${esc(x.c.rarity)}</span>` : ''}<span class="pw-why">${esc(x.c.id)}</span>`) : type === 'unban' ? `<span class="pw-why">${esc(x.why)}</span>` : x.already ? '<span class="pw-why">Banned</span>' : `<span class="pw-why">${esc(x.c.id)}</span>`;
      return `<button class="tile has-foot pw-pick ${x.already ? 'pw-dim' : ''}" data-pw="pick" data-id="${esc(x.c.id)}" data-variant="${esc(x.variant)}" ${x.already ? 'disabled' : ''} title="${esc(x.c.id)} ${esc(x.c.name)}">
        <div class="tile-art">${A().cardFace(x.c, { variant: x.variant })}</div>
        <div class="tile-foot"><span class="tile-name">${esc(x.c.name)}</span><div class="tile-tags">${x.variant ? '<span class="rar rar-Alt">' + (x.variant === x.c.specialKey && x.c.specialRarity ? esc(x.c.specialRarity) : 'Alt') + '</span>' : ''}${tag}</div></div>
      </button>`;
    }).join('')}</div>${list.length > shown.length ? `<p class="muted small">Showing 60 of ${list.length}. Type to narrow it down.</p>` : ''}`;
  }

  function openPicker() {
    if (st.pick.type === 'choose') return openChooser();
    const t = TICKETS.find((x) => x.type === st.pick.type);
    const profiles = Object.values(state().profiles).sort((a, b) => a.created - b.created);
    const lead = {
      copy: 'Pick a card you or an opponent owns, or any card with "Other". You get one more copy of that exact print.',
      ban: 'Pick a card from a player\'s pool, or any card with "Other". That card is banned from your decks.',
      unban: 'Pick a banned card. It\'s allowed in your decks again.',
    }[st.pick.type];
    A().openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <h3>${t.icon} Use ${esc(t.label)}</h3>
      <p class="muted small">${esc(lead)}</p>
      <div class="pw-pick-bar">
        <label class="pw-field"><span class="muted small">${st.pick.type === 'copy' ? 'Copy from' : 'Pick from'}</span><select id="pwCopyFrom">${profiles.map((x) => `<option value="${esc(x.id)}" ${x.id === st.pick.src ? 'selected' : ''}>${esc(x.name)}${x.id === state().activeId ? ' (you)' : ''}</option>`).join('')}<option value="${ANY}" ${st.pick.src === ANY ? 'selected' : ''}>Other: any card</option></select></label>
        ${isOther() ? `<label class="pw-field"><span class="muted small">Set</span>${setSelectHtml()}</label>` : ''}
        <input type="search" id="pwPickQ" placeholder="Search by name or number" value="${esc(st.pick.q)}" autocomplete="off">
      </div>
      ${isOther() ? `<div class="chips pw-rar-chips" role="group" aria-label="Rarity">
        <span class="muted small">Rarity</span>
        <button class="chip ${!st.pick.rar ? 'on' : ''}" data-pwrar="">Any</button>
        ${otherRarities().map((r) => `<button class="chip ${st.pick.rar === r.value ? 'on' : ''}" data-pwrar="${r.value}">${esc(r.label)}</button>`).join('')}
      </div>` : ''}
      ${isOther() ? limitNote() : ''}
      <div id="pwPickResults">${pickerResults()}</div>`, 'wide');
    const q = $('#pwPickQ');
    if (q) q.focus();
  }

  // Claiming a rarity prize: the player picks any card of that rarity or a lower one (search, rarity chips, or narrow to one set).
  function openChooser() {
    const tiers = rarityTiers(st.pick.rarity);
    const lead = st.pick.rarity === 'ST' ? 'Pick any card from a starter deck. Click one to read it up close before adding it.' : tiers ? `Pick any card up to ${rarityLabel(st.pick.rarity)}: ${tiers.map(rarityLabel).join(', ')}. Click one to read it up close before adding it.`
      : `Pick any ${st.pick.label} card. Click one to read it up close before adding it.`;
    A().openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <h3>🃏 Choose your ${esc(/card$/i.test(st.pick.label) ? st.pick.label : st.pick.label + ' card')}</h3>
      <p class="muted small">${esc(lead)}</p>
      ${tiers ? `<div class="chips pw-rar-chips" role="group" aria-label="Rarity">
        <span class="muted small">Rarity</span>
        <button class="chip ${!st.pick.rar ? 'on' : ''}" data-pwrar="">Any up to ${esc(rarityLabel(st.pick.rarity))}</button>
        ${tiers.map((r) => `<button class="chip ${st.pick.rar === r ? 'on' : ''}" data-pwrar="${r}">${esc(rarityLabel(r))}</button>`).join('')}
      </div>` : ''}
      <div class="pw-pick-bar">
        ${st.pick.rarity !== 'P' ? `<label class="pw-field"><span class="muted small">${st.pick.rarity === 'ST' ? 'Deck' : 'Set'}</span>${setSelectHtml()}</label>` : ''}
        <input type="search" id="pwPickQ" placeholder="Search by name or number" value="${esc(st.pick.q)}" autocomplete="off">
      </div>
      ${st.pick.rarity !== 'P' ? limitNote() : ''}
      <div id="pwPickResults">${pickerResults()}</div>`, 'wide');
    const q = $('#pwPickQ');
    if (q) q.focus();
  }

  /* ---------------- searchable set dropdown ---------------- */
  // A button that opens a panel with a search box over the set list, like a <select> you can type into.
  function setOptions() {
    const starter = st.pick && st.pick.rarity === 'ST';
    const sc = limitScope();
    const ok = (s) => s.kind === 'promo' || setAllowed(s.code, sc);
    if (isOther()) return [{ code: '', text: sc ? 'Any available set or deck' : 'Any set or deck' }].concat(CardDB.sortedSets(A().DB, (s) => s.ids.length > 0 && ok(s)).map((s) => ({ code: s.code, text: `${s.label} ${s.name}` })));
    const sets = CardDB.sortedSets(A().DB, (s) => (starter ? s.starter : s.kind !== 'promo' && s.kind !== 'starter') && ok(s));
    return [{ code: '', text: (sc ? 'Any available ' : 'Any ') + (starter ? 'starter deck' : 'set') }].concat(sets.map((s) => ({ code: s.code, text: `${s.label} ${s.name}` })));
  }
  function setSelectHtml() {
    const cur = setOptions().find((o) => o.code === st.pick.set) || setOptions()[0];
    return `<div class="pw-ss" id="pwSetPick">
      <button type="button" class="pw-ss-btn" data-pwss="toggle" aria-haspopup="listbox" aria-expanded="false"><span class="pw-ss-val">${esc(cur.text)}</span><span class="pw-ss-caret" aria-hidden="true">▾</span></button>
      <div class="pw-ss-pop" hidden>
        <input type="search" id="pwSetQ" placeholder="Search sets..." autocomplete="off" aria-label="Search sets">
        <ul class="pw-ss-list" role="listbox"></ul>
      </div>
    </div>`;
  }
  function ssFiltered() {
    const q = (st.pick.setQ || '').trim().toLowerCase();
    return setOptions().filter((o) => !q || o.text.toLowerCase().indexOf(q) !== -1 || o.code.toLowerCase().indexOf(q) !== -1);
  }
  function ssRenderList() {
    const list = $('#pwSetPick .pw-ss-list');
    if (!list) return;
    const opts = ssFiltered();
    if (st.pick.setActive >= opts.length) st.pick.setActive = opts.length - 1;
    if (st.pick.setActive < 0 && opts.length) st.pick.setActive = 0;
    list.innerHTML = opts.length ? opts.map((o, i) => `<li role="option" class="pw-ss-opt ${i === st.pick.setActive ? 'active' : ''} ${o.code === st.pick.set ? 'sel' : ''}" aria-selected="${o.code === st.pick.set}" data-pwss="opt" data-code="${esc(o.code)}">${esc(o.text)}</li>`).join('')
      : '<li class="pw-ss-none muted small">No sets match.</li>';
    const a = list.querySelector('.active');
    if (a) a.scrollIntoView({ block: 'nearest' });
  }
  function ssOpen() {
    const box = $('#pwSetPick');
    if (!box || !st.pick) return;
    st.pick.setQ = '';
    st.pick.setActive = Math.max(0, setOptions().findIndex((o) => o.code === st.pick.set));
    $('.pw-ss-pop', box).hidden = false;
    $('.pw-ss-btn', box).setAttribute('aria-expanded', 'true');
    const q = $('#pwSetQ');
    q.value = '';
    ssRenderList();
    q.focus();
  }
  function ssClose(refocus) {
    const box = $('#pwSetPick');
    if (!box) return;
    const pop = $('.pw-ss-pop', box);
    if (pop.hidden) return;
    pop.hidden = true;
    $('.pw-ss-btn', box).setAttribute('aria-expanded', 'false');
    if (refocus) $('.pw-ss-btn', box).focus();
  }
  function ssChoose(code) {
    if (!st.pick) return;
    st.pick.set = code;
    const o = setOptions().find((x) => x.code === code) || setOptions()[0];
    $('#pwSetPick .pw-ss-val').textContent = o.text;
    ssClose(true);
    $('#pwPickResults').innerHTML = pickerResults();
  }
  function chooseCard(id, variant) {
    const p = normalize(profile());
    const prize = p.pendingPrize;
    const c = A().DB.cards[id];
    if (!prize || (prize.type !== 'rarity' && prize.type !== 'starter') || prize.card || !c || st.spinning) return;
    const k = Store.printKey(id, variant);
    p.collection[k] = (p.collection[k] || 0) + 1;
    prize.card = { id, variant };
    logSpin(p, prize, 'claimed');
    p.pendingPrize = null;
    st.pick = null;
    A().persist();
    A().closeModal();
    render();
    A().toast(`Added ${c.name} to your pool.`);
  }

  // Clicking a card in the picker opens it big first, so its text can be read; nothing is added until Confirm.
  const TYPE_LABELS = { LEADER: 'Leader', CHARACTER: 'Character', EVENT: 'Event', STAGE: 'Stage', DON: 'DON!!' };
  function previewPick(id, variant) {
    const c = A().DB.cards[id];
    if (!st.pick || !c) return;
    st.pick.preview = { id, variant };
    const type = st.pick.type;
    const confirm = { choose: '✓ Add to my pool', copy: '✓ Copy this card', ban: '⛔ Ban this card', unban: '✓ Unban this card' }[type] || '✓ Confirm';
    const note = { choose: 'This card goes into your pool.', copy: 'You get one more copy of this exact print.', ban: 'This card gets banned from your decks. Uses 1 ticket.', unban: 'This card is allowed in your decks again. Uses 1 ticket.' }[type] || '';
    const stat = (label, v) => (v == null || v === '' ? '' : `<div class="stat"><span>${label}</span><b>${esc(v)}</b></div>`);
    const rar = (r) => (r ? `<span class="rar rar-${esc(r)}">${esc(r)}</span>` : '');
    const alt = variant ? `<span class="rar rar-Alt">${variant === c.specialKey && c.specialRarity ? esc(c.specialRarity) : 'Alt art'}</span>` : '';
    A().openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <div class="detail pw-preview">
        <div class="detail-img tile big">${A().cardFace(c, { variant })}</div>
        <div class="detail-info">
          <div class="eyebrow">${esc(c.id)} · ${esc(TYPE_LABELS[c.type] || c.type || '')} ${rar(c.rarity)} ${alt}</div>
          <h2>${esc(c.name)}</h2>
          <div class="stats">
            ${stat('Color', (c.colors || []).join(' / '))}
            ${c.type === 'LEADER' ? stat('Life', c.life) : stat('Cost', c.cost)}
            ${stat('Power', c.power)}
            ${stat('Counter', c.counter ? '+' + c.counter : '')}
            ${stat('Attribute', c.attribute)}
          </div>
          ${c.traits && c.traits.length ? `<p class="muted">${esc(c.traits.join(' / '))}</p>` : ''}
          ${c.effect ? `<p class="effect">${esc(c.effect)}</p>` : '<p class="muted small">No card text.</p>'}
          ${note ? `<p class="muted small">${esc(note)}</p>` : ''}
          <div class="pw-preview-actions">
            <button class="btn ${type === 'ban' ? 'danger' : 'primary'}" data-pw="pick-confirm">${confirm}</button>
            <button class="btn" data-pw="pick-back">← Back to cards</button>
          </div>
        </div>
      </div>`, 'wide');
    const b = $('[data-pw="pick-confirm"]');
    if (b) b.focus();
  }
  function pickBack() {
    if (!st.pick) return;
    st.pick.preview = null;
    openPicker();
  }
  function pickConfirm() {
    const pv = st.pick && st.pick.preview;
    if (!pv) return;
    pickCard(pv.id, pv.variant);
  }

  function pickCard(id, variant) {
    const p = normalize(profile());
    const type = st.pick && st.pick.type;
    if (type === 'choose') return chooseCard(id, variant);
    if (!type || !(p.tickets[type] > 0)) return;
    const DB = A().DB;
    const c = DB.cards[id];
    let msg;
    if (type === 'copy') {
      const k = Store.printKey(id, variant);
      p.collection[k] = (p.collection[k] || 0) + 1;
      msg = `Mane Mane No Mi: copied ${c.name}. You now have ${p.collection[k]}.`;
    } else if (type === 'ban') {
      // A ban ticket always bans for the current profile, same as pressing "Ban from my decks" on the card.
      Store.setCardBan(p, id, true, !!c.banned);
      const whose = 'your';
      const inDecks = Object.values(p.decks || {}).filter((d) => d.leader === id || (d.cards && d.cards[id])).length;
      msg = `${c.name} is banned in ${whose} card pool and decks.${inDecks ? ` ${inDecks} of ${whose} decks still use${inDecks > 1 ? '' : 's'} it and ${inDecks > 1 ? 'are' : 'is'} flagged until it's removed.` : ''}`;
    } else if (type === 'unban') {
      if (Store.isHouseBanned(p, id)) Store.setHouseBan(p, id, false);
      if (c.banned) Store.setHouseUnban(p, id, true);
      msg = `${c.name} is unbanned for your decks.`;
    }
    p.tickets[type] -= 1;
    logSpin(p, { t: Date.now(), wheel: '', label: prizeName({ type }), type, card: { id, variant } }, 'used');
    st.pick = null;
    A().persist();
    A().closeModal();
    A().render();
    A().toast(msg, 3500);
  }

  /* ---------------- drawing ---------------- */
  function polar(cx, cy, r, deg) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function wheelSvg(slices) {
    const total = weightTotal(slices);
    let a0 = 0;
    const parts = slices.map((s, i) => {
      const sweep = (Math.max(1, s.weight || 1) / total) * 360;
      const a1 = a0 + sweep;
      const col = sliceColor(slices, i);
      const p0 = polar(210, 210, 196, a1), p1 = polar(210, 210, 196, a0);
      const d = slices.length === 1 ? 'M 210 14 A 196 196 0 1 1 209.9 14 Z'
        : `M 210 210 L ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A 196 196 0 ${sweep > 180 ? 1 : 0} 0 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
      const mid = a0 + sweep / 2; // labels on the left half are turned round so they don't read upside down
      const lp = polar(210, 210, 124, mid);
      const label = (s.label || prizeName(s));
      const short = label.length > 18 ? label.slice(0, 17) + '…' : label;
      const fs = sweep < 14 ? 9 : sweep < 22 ? 11 : 12;
      a0 = a1;
      return `<path d="${d}" data-pwwedge="${i}" fill="${col.bg}" stroke="#080D18" stroke-width="2"></path>
        <text data-pwwedge="${i}" x="${lp.x.toFixed(2)}" y="${lp.y.toFixed(2)}" fill="${col.fg}" font-size="${fs}" font-weight="600" text-anchor="middle" dominant-baseline="middle" transform="rotate(${(mid > 180 ? mid + 90 : mid - 90).toFixed(2)} ${lp.x.toFixed(2)} ${lp.y.toFixed(2)})">${esc(short)}</text>`;
    }).join('');
    return `<svg class="pw-svg" viewBox="0 0 420 420" role="img" aria-label="Prize wheel with ${slices.length} slices">
      <circle cx="210" cy="210" r="204" fill="#080D18" stroke="#273859" stroke-width="4"></circle>
      <g id="pwRotor" class="pw-rotor" style="transform: rotate(${st.rotation}deg)">${parts}</g>
      <circle cx="210" cy="210" r="196" fill="none" stroke="#F1BF4F" stroke-width="2"></circle>
    </svg>`;
  }

  function prizePanel(p) {
    const prize = p.pendingPrize;
    if (st.spinning) {
      return `<div class="pw-prize"><div class="pw-prize-icon">🎡</div><div class="pw-prize-text"><span class="eyebrow">Spinning</span><b>Good luck…</b></div></div>`;
    }
    if (!prize) {
      const last = p.spins.find((s) => s.outcome === 'claimed');
      return `<div class="pw-prize"><div class="pw-prize-icon">🏆</div><div class="pw-prize-text"><span class="eyebrow">Last prize</span><b>${last ? esc(spinText(last)) : 'Nothing yet. Give it a spin.'}</b></div></div>`;
    }
    const DB = A().DB;
    const c = prize.card && DB.cards[prize.card.id];
    const t = TICKETS.find((x) => x.type === prize.type);
    const choose = (prize.type === 'rarity' || prize.type === 'starter') && !c;
    return `<div class="pw-prize won">
      ${choose ? '<div class="pw-prize-icon">🃏</div>' : c ? `<div class="pw-prize-card tile has-foot" data-action="show-card" data-id="${esc(c.id)}" data-variant="${esc(prize.card.variant)}" title="Show card"><div class="tile-art">${A().cardFace(c, { variant: prize.card.variant })}</div></div>`
        : `<div class="pw-prize-icon">${t ? t.icon : '🎁'}</div>`}
      <div class="pw-prize-text">
        <span class="eyebrow">You won${prize.wheel === 'custom' ? ' on your wheel' : ''}</span>
        <b>${esc(prize.label)}</b>
        ${c ? `<span>${esc(c.name)} <span class="muted">${esc(c.id)}${prize.card.variant ? ' · ' + esc(prize.card.variant === c.specialKey && c.specialRarity ? c.specialRarity + ' print' : 'alt art') : ''}${prize.card.set ? ' · from ' + esc(DB.sets[prize.card.set] ? DB.sets[prize.card.set].label : prize.card.set) : ''}</span></span>` : ''}
        ${choose ? `<span class="muted small">${prize.type === 'starter' ? 'Pick any card from a starter deck.' : `Pick any ${esc(prize.label)} card you want.`}</span>` : ''}
        ${t ? `<span class="muted small">${esc(t.help)}</span>` : ''}
        ${prize.note ? `<span class="muted small">${esc(prize.note)}</span>` : ''}
        <span class="pw-prize-actions">
          <button class="btn primary" data-pw="claim">${choose ? 'Choose card' : c ? 'Add to pool' : t ? 'Keep ticket' : 'Claim'}</button>
          <button class="btn" data-pw="reroll" ${p.tickets.reroll > 0 ? '' : 'disabled'} title="${p.tickets.reroll > 0 ? 'Spend a reroll ticket to spin again' : 'You need a reroll ticket'}">🔁 Reroll (${p.tickets.reroll} ticket${p.tickets.reroll === 1 ? '' : 's'})</button>
        </span>
      </div>
    </div>`;
  }

  function spinText(s) {
    const c = s.card && A().DB.cards[s.card.id];
    return c ? `${s.label}: ${c.name}` : s.label;
  }

  function ticketsPanel(p) {
    return `<div class="pw-panel">
      <div class="pw-panel-head"><h2>Your tickets</h2><span class="muted small">Saved in ${esc(p.name)}</span></div>
      <div class="pw-tickets">${TICKETS.map((t) => `
        <div class="pw-ticket">
          <span class="pw-ticket-icon">${t.icon}</span>
          <span class="pw-ticket-text"><b>${esc(t.label)}</b><span class="muted small">${esc(t.help)}</span></span>
          <span class="pw-count">${p.tickets[t.type]}</span>
          <button class="btn small" data-pw="use" data-type="${t.type}" ${p.tickets[t.type] > 0 ? '' : 'disabled'}>Use</button>
        </div>`).join('')}
      </div>
    </div>`;
  }

  function historyPanel(p) {
    const outcomeLabel = { claimed: 'Won', rerolled: 'Rerolled', used: 'Used' };
    const rows = p.spins.slice(0, 10);
    return `<div class="pw-panel">
      <div class="pw-panel-head"><h2>Recent spins</h2></div>
      ${rows.length ? `<ul class="pw-history">${rows.map((s) => {
        const c = s.card && A().DB.cards[s.card.id];
        return `<li><span class="pw-out pw-out-${s.outcome}">${outcomeLabel[s.outcome] || s.outcome}</span>
          <span class="pw-h-text">${esc(s.label)}${c ? `: <button class="link" data-action="show-card" data-id="${esc(c.id)}" data-variant="${esc(s.card.variant || '')}">${esc(c.name)}</button>` : ''}</span>
          <span class="muted small">${new Date(s.t).toLocaleDateString()}</span></li>`;
      }).join('')}</ul>` : '<p class="muted small">No spins yet.</p>'}
    </div>`;
  }

  function slicesPanel(p) {
    if (st.which === 'default') {
      return `<div class="pw-panel">
        <div class="pw-panel-head"><h2>Default wheel</h2><button class="btn small" data-pw="which" data-which="custom">Customize my wheel</button></div>
        <p class="muted small">Every slice is the same size. Card prizes let you pick any card of that rarity. Tickets are saved to your profile until you use them.</p>
        <div class="pw-slices readonly">${DEFAULT_SLICES.map((s, i) => `<div class="pw-slice"><span class="pw-dot" style="background:${paletteColor(i, DEFAULT_SLICES.length).bg}"></span><span class="pw-slice-label">${esc(s.label)}</span></div>`).join('')}</div>
      </div>`;
    }
    const slices = customSlices(p);
    const lock = st.spinning ? 'disabled' : '';
    return `<div class="pw-panel">
      <div class="pw-panel-head"><div><h2>${esc(p.name)}'s wheel</h2><p class="muted small">Rename slices, change what they give, or make some bigger. Only this profile uses this wheel.</p></div></div>
      <div class="pw-add">
        <select id="pwAddType" aria-label="Prize for the new slice" ${lock}>${prizeOptions('r:SR')}</select>
        <input type="text" id="pwAddLabel" maxlength="30" placeholder="Slice name (optional)" ${lock}>
        <button class="btn primary" data-pw="add" ${lock || (slices.length >= MAX_SLICES ? 'disabled' : '')}>+ Add</button>
      </div>
      <div class="pw-slices">${slices.map((s, i) => {
        const col = sliceColor(slices, i);
        return `<div class="pw-slice">
          <label class="pw-color" style="background:${col.bg}" title="Wedge colour">
            <input type="color" data-pwi="color" data-i="${i}" value="${col.bg.toLowerCase()}" aria-label="Slice ${i + 1} colour" ${lock}>
          </label>
          <input type="text" class="pw-slice-label" data-pwi="label" data-i="${i}" value="${esc(s.label)}" maxlength="30" aria-label="Slice ${i + 1} name" ${lock}>
          <select class="pw-slice-type" data-pwi="type" data-i="${i}" aria-label="Slice ${i + 1} prize" ${lock}>${prizeOptions(typeKey(s))}</select>
          <span class="pw-weight" title="Slice size">
            <button data-pw="weight" data-i="${i}" data-d="-1" aria-label="Smaller" ${lock || (s.weight <= 1 ? 'disabled' : '')}>−</button>
            <span>${s.weight}x</span>
            <button data-pw="weight" data-i="${i}" data-d="1" aria-label="Bigger" ${lock || (s.weight >= MAX_WEIGHT ? 'disabled' : '')}>+</button>
          </span>
          <button class="pw-del" data-pw="del" data-i="${i}" aria-label="Remove ${esc(s.label)}" title="Remove slice" ${lock || (slices.length <= 2 ? 'disabled' : '')}>×</button>
        </div>`;
      }).join('')}</div>
      <div class="pw-panel-foot"><span class="muted small">${slices.length} of ${MAX_SLICES} slices</span><button class="btn small" data-pw="reset-custom" ${lock}>Reset to default wheel</button></div>
    </div>`;
  }

  // Sound on / off. The setting is kept on this computer, for every profile.
  function soundButton() {
    if (!window.WheelSound) return '';
    const m = WheelSound.isMuted();
    return `<button class="btn pw-sound" data-pw="sound" aria-pressed="${m}" title="${m ? 'Sound is off. Click to turn it on' : 'Sound is on. Click to mute'}">${m ? '🔇 Sound off' : '🔊 Sound on'}</button>`;
  }

  // "Available sets only" switch in the page header. Saved on the profile.
  function limitButton(p) {
    const on = limitOn(p);
    const sc = limitScope();
    const title = !on ? 'Off: card prizes can be any card. Click to allow only sets out by your current series set.'
      : sc ? `On: card prizes only from sets and starter decks out by ${A().DB.sets[sc.code].label}. Click to turn off.`
      : 'On, but no series is running, so every set is allowed. Start a series on Home to use it.';
    return `<button class="btn pw-limit ${on ? 'on' : ''}" data-pw="limit" role="switch" aria-checked="${on}" title="${esc(title)}"><span class="pw-limit-knob" aria-hidden="true"></span>Available sets only</button>`;
  }
  // One line in the card pickers saying the list is limited.
  function limitNote() {
    const sc = limitScope();
    if (!sc) return '';
    return `<p class="pw-limit-note small">📅 Only sets and starter decks out by <b>${esc(A().DB.sets[sc.code].label)}</b> (${sc.boosters} set${sc.boosters === 1 ? '' : 's'}, ${sc.starters} starter deck${sc.starters === 1 ? '' : 's'}). Turn off "Available sets only" on the Prize wheel page to pick from every card.</p>`;
  }
  function limitBanner(p) {
    if (!limitOn(p)) return '';
    const sc = limitScope();
    return sc ? `<p class="pw-limit-note small">📅 <b>Available sets only</b> is on: card prizes come only from the ${sc.boosters} set${sc.boosters === 1 ? '' : 's'} and ${sc.starters} starter deck${sc.starters === 1 ? '' : 's'} out by <b>${esc(A().DB.sets[sc.code].label)}</b> (see Available sets on Home). Promos aren't limited.</p>`
      : '<p class="pw-limit-note small">📅 <b>Available sets only</b> is on, but no series is running, so every set is allowed. Start a series on Home to use it.</p>';
  }

  function render() {
    const el = $('#view-wheel');
    if (!el || !A() || !A().DB) return;
    const p = normalize(profile());
    const DB = A().DB;
    const slices = activeSlices();
    const pending = !!p.pendingPrize;
    const status = st.spinning ? ['Spinning…', 'spin'] : pending ? ['Prize waiting', 'wait'] : ['Ready to spin', 'ready'];
    el.innerHTML = `
      <div class="pw-head">
        <div><div class="eyebrow">Spin for cards and tickets</div><h1>Prize wheel</h1></div>
        <div class="row wrap pw-head-actions">
          <div class="pw-switch" role="tablist" aria-label="Which wheel">
            <button role="tab" data-pw="which" data-which="default" class="${st.which === 'default' ? 'on' : ''}" aria-selected="${st.which === 'default'}" ${st.spinning ? 'disabled' : ''}>Default wheel</button>
            <button role="tab" data-pw="which" data-which="custom" class="${st.which === 'custom' ? 'on' : ''}" aria-selected="${st.which === 'custom'}" ${st.spinning ? 'disabled' : ''}>My wheel</button>
          </div>
          ${limitButton(p)}
          ${soundButton()}
          <button class="btn primary" data-pw="spin" ${st.spinning || pending ? 'disabled' : ''}>🎡 Spin wheel</button>
        </div>
      </div>
      ${limitBanner(p)}
      <div class="pw-layout">
        <div class="pw-stage">
          <div class="pw-stage-head">
            <div class="row"><h2>${st.which === 'custom' ? esc(p.name) + '\'s wheel' : 'Default wheel'}</h2><span class="pw-badge">${slices.length} slices</span></div>
            <span class="pw-status pw-status-${status[1]}">${status[0]}</span>
          </div>
          <div class="pw-wheel">
            <svg class="pw-pointer" width="34" height="28" viewBox="0 0 34 28" aria-hidden="true"><path d="M17 26L3 4C2.2 2.7 3.1 1 4.7 1H29.3C30.9 1 31.8 2.7 31 4L17 26Z" fill="#F1BF4F" stroke="#080D18" stroke-width="2.5"></path></svg>
            <div class="pw-disc">
              ${wheelSvg(slices)}
              <button class="pw-hub" data-pw="spin" aria-label="Spin the wheel" ${st.spinning || pending ? 'disabled' : ''}>SPIN</button>
            </div>
          </div>
          ${prizePanel(p)}
        </div>
        <div class="pw-side">
          ${slicesPanel(p)}
          ${ticketsPanel(p)}
          ${historyPanel(p)}
        </div>
      </div>`;
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-pw]');
    if (!a || a.disabled) return;
    const p = normalize(profile());
    const act = a.dataset.pw;
    if (act === 'spin') spin(false);
    else if (act === 'reroll') spin(true);
    else if (act === 'claim') claim();
    else if (act === 'which') { if (!st.spinning) { st.which = a.dataset.which; if (st.which === 'custom') { customSlices(p); A().persist(); } render(); } }
    else if (act === 'use') useTicket(a.dataset.type);
    else if (act === 'pick') previewPick(a.dataset.id, a.dataset.variant || '');
    else if (act === 'pick-confirm') pickConfirm();
    else if (act === 'pick-back') pickBack();
    else if (st.spinning) return;
    else if (act === 'limit') {
      p.wheelAvailOnly = !limitOn(p);
      A().persist(); render();
      const b = $('[data-pw="limit"]');
      if (b) b.focus();
    } else if (act === 'sound') {
      WheelSound.toggle();
      a.outerHTML = soundButton();
      const b = $('[data-pw="sound"]');
      if (b) b.focus();
    } else if (act === 'add') {
      const slices = customSlices(p);
      if (slices.length >= MAX_SLICES) return;
      const s = fromTypeKey($('#pwAddType').value);
      const label = $('#pwAddLabel').value.trim();
      slices.push(Object.assign(s, { weight: 1, label: label || prizeName(s) }));
      A().persist(); render();
    } else if (act === 'del') {
      const slices = customSlices(p);
      if (slices.length <= 2) return;
      slices.splice(Number(a.dataset.i), 1);
      A().persist(); render();
    } else if (act === 'weight') {
      const s = customSlices(p)[Number(a.dataset.i)];
      if (!s) return;
      s.weight = Math.min(MAX_WEIGHT, Math.max(1, (s.weight || 1) + Number(a.dataset.d)));
      A().persist(); render();
    } else if (act === 'reset-custom') {
      A().confirmModal('Reset your wheel?', `${p.name}'s wheel goes back to the default slices. Your tickets and spins are kept.`, 'Reset wheel', () => {
        const q = normalize(profile());
        q.wheel = null; customSlices(q); A().persist(); render();
      });
    }
  });

  // Rarity chips and the searchable set dropdown in the card chooser.
  document.addEventListener('click', (e) => {
    const box = $('#pwSetPick');
    if (box && !box.contains(e.target)) ssClose(false);
    if (!st.pick || (st.pick.type !== 'choose' && !isOther())) return;
    const r = e.target.closest('[data-pwrar]');
    if (r) {
      st.pick.rar = r.dataset.pwrar;
      document.querySelectorAll('[data-pwrar]').forEach((b) => b.classList.toggle('on', b === r));
      $('#pwPickResults').innerHTML = pickerResults();
      return;
    }
    const ss = e.target.closest('[data-pwss]');
    if (!ss) return;
    if (ss.dataset.pwss === 'toggle') { if ($('#pwSetPick .pw-ss-pop').hidden) ssOpen(); else ssClose(true); }
    else if (ss.dataset.pwss === 'opt') ssChoose(ss.dataset.code);
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'pwCopyFrom' && st.pick) { st.pick.src = t.value; st.pick.set = ''; st.pick.rar = ''; openPicker(); return; }
    if (t.dataset && t.dataset.pwi && !st.spinning) {
      const p = normalize(profile());
      const s = customSlices(p)[Number(t.dataset.i)];
      if (!s) return;
      if (t.dataset.pwi === 'type') {
        const wasDefaultName = s.label === prizeName(s);
        const n = fromTypeKey(t.value);
        s.type = n.type; if (n.value) s.value = n.value; else delete s.value;
        if (wasDefaultName || !s.label) s.label = prizeName(s);
      } else if (t.dataset.pwi === 'label') {
        s.label = t.value.trim() || prizeName(s);
      } else if (t.dataset.pwi === 'color') {
        if (validHex(t.value)) s.color = t.value.toUpperCase();
      }
      A().persist(); render();
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'pwPickQ' && st.pick) { st.pick.q = t.value; $('#pwPickResults').innerHTML = pickerResults(); }
    if (t.id === 'pwSetQ' && st.pick) { st.pick.setQ = t.value; st.pick.setActive = 0; ssRenderList(); }
    // Live preview while dragging in the colour picker; the change event saves it.
    if (t.dataset && t.dataset.pwi === 'color' && validHex(t.value) && !st.spinning) {
      const i = t.dataset.i;
      t.parentElement.style.background = t.value;
      if (st.which === 'custom') {
        document.querySelectorAll(`[data-pwwedge="${i}"]`).forEach((n) => n.setAttribute('fill', n.tagName.toLowerCase() === 'text' ? textOn(t.value) : t.value));
      }
    }
  });
  // Escape in the set search closes only the dropdown, not the whole modal (capture runs before the app's handler).
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target && e.target.id === 'pwSetQ') { e.stopPropagation(); ssClose(true); }
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && t.id === 'pwSetQ' && st.pick) {
      const opts = ssFiltered();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!opts.length) return;
        st.pick.setActive = (st.pick.setActive + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
        ssRenderList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (opts[st.pick.setActive]) ssChoose(opts[st.pick.setActive].code);
      } else if (e.key === 'Tab') ssClose(false);
      return;
    }
    if (t && t.classList && t.classList.contains('pw-ss-btn') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); ssOpen(); return; }
    if (e.key === 'Enter' && e.target && e.target.id === 'pwAddLabel') { e.preventDefault(); const b = $('[data-pw="add"]'); if (b) b.click(); }
  });

  window.PrizeWheel = { render, normalize, DEFAULT_SLICES, resolvePrize, cardsOfRarity, st };
})();
