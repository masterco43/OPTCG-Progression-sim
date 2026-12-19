/* Profiles and saved data. Profiles live in localStorage; downloaded card updates in IndexedDB. */
(function () {
  'use strict';

  const KEY = 'optcg-pack-sim:v1';
  const HISTORY_LIMIT = 60;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // Cards every profile starts with. Each is given once per profile (tracked in p.gifts),
  // so removing it later sticks, and existing profiles get it the next time they load.
  const STARTING_CARDS = { 'P-999': 1 }; // rainbow promo Monkey.D.Luffy Leader

  function newProfile(name) {
    return normalize({
      id: uid('p'),
      name: name || 'New profile',
      created: Date.now(),
      collection: {}, // printKey ("OP01-001" or "OP01-001~p1") -> count
      decks: {},
      bans: {}, // card id -> true: cards this player has banned from their decks
      unbans: {}, // card id -> true: officially banned cards this player allows in their decks
      stats: { packs: 0, boxes: 0, starters: 0, bySet: {} },
      history: [], // [{ t, set, kind, cards: [printKey] }]
    });
  }

  function load() {
    let state = null;
    try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { state = null; }
    if (!state || !state.profiles || !Object.keys(state.profiles).length) {
      const p = newProfile('Player 1');
      state = { activeId: p.id, profiles: { [p.id]: p }, settings: { animate: true } };
    }
    if (!state.profiles[state.activeId]) state.activeId = Object.keys(state.profiles)[0];
    state.settings = Object.assign({ animate: true }, state.settings || {});
    for (const id in state.profiles) normalize(state.profiles[id]);
    return state;
  }

  // Card ids that changed; saved data using the old id is moved to the new one on load.
  const RENAMED_IDS = { 'P-LUFFY': 'P-999' }; // rainbow promo Luffy Leader

  function renameKeys(obj, merge) {
    for (const oldId in RENAMED_IDS) {
      const newId = RENAMED_IDS[oldId];
      for (const k of Object.keys(obj)) {
        if (k !== oldId && k.indexOf(oldId + '~') !== 0) continue;
        const nk = newId + k.slice(oldId.length);
        obj[nk] = obj[nk] && merge ? merge(obj[nk], obj[k]) : obj[k];
        delete obj[k];
      }
    }
  }

  function migrateIds(p) {
    renameKeys(p.collection, (a, b) => a + b);
    renameKeys(p.gifts);
    renameKeys(p.bans);
    renameKeys(p.unbans);
    renameKeys(p.limits);
    for (const d of Object.values(p.decks)) {
      if (d.leader && RENAMED_IDS[d.leader]) d.leader = RENAMED_IDS[d.leader];
      if (d.cards) renameKeys(d.cards, (a, b) => a + b);
    }
    for (const h of p.history) {
      if (Array.isArray(h.cards)) h.cards = h.cards.map((k) => { const o = {}; o[k] = 1; renameKeys(o); return Object.keys(o)[0]; });
    }
  }

  function normalize(p) {
    p.collection = p.collection || {};
    p.decks = p.decks || {};
    p.bans = p.bans && typeof p.bans === 'object' ? p.bans : {};
    p.unbans = p.unbans && typeof p.unbans === 'object' ? p.unbans : {}; // officially banned cards this player allows anyway
    p.limits = p.limits && typeof p.limits === 'object' ? p.limits : {}; // card id -> max copies, from ban list history (js/banlist-history.js)
    p.pairRules = p.pairRules && typeof p.pairRules === 'object' ? p.pairRules : {}; // 'A|B' -> true (pair banned) / false (pair lifted)
    p.stats = Object.assign({ packs: 0, boxes: 0, starters: 0, bySet: {} }, p.stats || {});
    p.history = p.history || [];
    p.gifts = p.gifts || {};
    migrateIds(p);
    for (const k in STARTING_CARDS) {
      if (p.gifts[k]) continue;
      p.gifts[k] = 1;
      p.collection[k] = Math.max(p.collection[k] || 0, STARTING_CARDS[k]);
    }
    return p;
  }

  let saveTimer = null;
  function save(state, now) {
    const write = () => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); }
      catch (e) { console.error(e); alertOnce('Could not save: browser storage is full or blocked. Export a backup from Profiles.'); }
    };
    clearTimeout(saveTimer);
    if (now) write(); else saveTimer = setTimeout(write, 150);
  }
  let alerted = false;
  function alertOnce(msg) { if (!alerted) { alerted = true; window.dispatchEvent(new CustomEvent('store-error', { detail: msg })); } }

  const printKey = (id, variant) => (variant ? id + '~' + variant : id);
  const parseKey = (k) => { const i = k.indexOf('~'); return i === -1 ? { id: k, variant: '' } : { id: k.slice(0, i), variant: k.slice(i + 1) }; };

  function addPulls(profile, pulls, meta) {
    const keys = [];
    for (const p of pulls) {
      const k = printKey(p.id, p.variant);
      profile.collection[k] = (profile.collection[k] || 0) + 1;
      keys.push(k);
    }
    profile.history.unshift({ t: Date.now(), set: meta.set, kind: meta.kind, cards: keys });
    if (profile.history.length > HISTORY_LIMIT) profile.history.length = HISTORY_LIMIT;
  }

  // card id -> total copies owned across all prints
  function ownedById(profile) {
    const out = {};
    for (const k in profile.collection) {
      const n = profile.collection[k];
      if (!n) continue;
      const id = parseKey(k).id;
      out[id] = (out[id] || 0) + n;
    }
    return out;
  }

  /* ---- IndexedDB for downloaded card data ---- */
  function idb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('optcg-pack-sim', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbGet(key) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const r = db.transaction('kv').objectStore('kv').get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function idbSet(key, val) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbDel(key) {
    const db = await idb();
    return new Promise((resolve) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  function isHouseBanned(profile, id) { return !!(profile && profile.bans && profile.bans[id]); }
  function setHouseBan(profile, id, on) {
    profile.bans = profile.bans || {};
    if (on) profile.bans[id] = true; else delete profile.bans[id];
  }
  // Lift an official ban for this profile only.
  function isHouseUnbanned(profile, id) { return !!(profile && profile.unbans && profile.unbans[id]); }
  function setHouseUnban(profile, id, on) {
    profile.unbans = profile.unbans || {};
    if (on) profile.unbans[id] = true; else delete profile.unbans[id];
  }
  // Ban or unban a card for one profile, the same way the card's "Ban from my decks" button does.
  // officiallyBanned: the card is on the official ban list (card.banned).
  function setCardBan(profile, id, on, officiallyBanned) {
    if (officiallyBanned) setHouseUnban(profile, id, !on); // official ban: put it back or lift it
    setHouseBan(profile, id, on && !officiallyBanned);
  }

  window.Store = { isHouseBanned, setHouseBan, isHouseUnbanned, setHouseUnban, setCardBan, load, save, newProfile, normalize, uid, printKey, parseKey, addPulls, ownedById, idbGet, idbSet, idbDel };
})();
