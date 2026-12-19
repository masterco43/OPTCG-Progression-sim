/* Card database: turns the raw card list into cards, sets and pack rules. */
(function () {
  'use strict';

  const RAW_URL = 'https://raw.githubusercontent.com/nemesis312/OnePieceTCGEngCardList/main/';
  const COLOR_ORDER = ['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow'];
  const RARITY_ORDER = ['L', 'C', 'UC', 'R', 'SR', 'SEC', 'SP', 'TR', 'P'];
  const TYPE_ORDER = ['LEADER', 'CHARACTER', 'EVENT', 'STAGE'];
  const SET_NAME_FALLBACK = { EB04: 'EGGHEAD CRISIS' };

  // Cards missing from the community card list, added here so they survive "Check for new sets".
  // The six-color "rainbow" Monkey.D.Luffy Leader: a participation prize at Bandai's 5/8 PACKS BATTLE
  // events. The card shows no number beyond "P"; the app uses P-999, the number the Batsu sim uses
  // for it (it was P-LUFFY before; Store.normalize moves old saves over).
  // Every profile gets one copy by default (see Store.normalize). Picture: the official English
  // print, from the English site's Sealed Battle 2024 Vol.2 page.
  const EXTRA_CARDS = [{
    CardNum: '#P-999',
    Rarity: 'P',
    CardType: 'LEADER',
    Name: 'Monkey.D.Luffy',
    Img: 'https://en.onepiece-cardgame.com/images/events/2024/sealed_battle_vol2/card_01.png',
    Images: ['https://en.onepiece-cardgame.com/images/events/2024/sealed_battle_vol2/card_01.png'],
    Cost: '5', // Leaders keep their Life here
    Attribute: 'Strike',
    Power: '5000',
    Counter: '-',
    Color: 'Red/Green/Blue/Purple/Black/Yellow',
    Block: '',
    Type: 'Straw Hat Crew',
    Effect: 'This Leader can only be used in designated events according to the rules. ' +
      'This Leader is treated as a card with all card names, types, and attributes according to the rules.',
    CardSets: 'Pack Battle participation prize (rainbow promo Leader)',
  }];

  function kindOf(code) {
    if (/^OP\d/.test(code)) return 'booster';
    if (/^EB\d/.test(code)) return 'extra';
    if (/^PRB\d/.test(code)) return 'premium';
    if (/^ST\d/.test(code)) return 'starter';
    return 'promo';
  }
  const KIND_LABEL = { booster: 'Booster Pack', extra: 'Extra Booster', premium: 'Premium Booster', starter: 'Starter Deck', promo: 'Promo' };

  function num(v) {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : null;
  }

  function cleanSetName(s) {
    return s
      .replace(/^Card Set\(s\)/i, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/^\s*(BOOSTER PACK|EXTRA BOOSTER|STARTER DECK|PREMIUM BOOSTER)\s*/i, '')
      .replace(/^[\s\-–]+|[\s\-–]+$/g, '')
      .replace(/’/g, "'")
      .trim();
  }

  function variantKey(url) {
    const m = /_([a-z]\d+)\.(?:png|jpg|webp)/i.exec(url || '');
    return m ? m[1] : '';
  }

  // Normal-print rarity of cards that also have an SP or TR print. The card data
  // only lists the special print's rarity for these, so their own rarity comes
  // from the official card list (en.onepiece-cardgame.com/cardlist, checked 2026-12-18).
  // Cards not listed here (newer releases) fall back to R.
  const BASE_RARITY = {
    'EB04-007': 'SR', 'EB04-054': 'R', 'OP01-035': 'R', 'OP01-073': 'R', 'OP02-085': 'SR',
    'OP02-120': 'SEC', 'OP03-078': 'SR', 'OP03-092': 'SR', 'OP03-112': 'R', 'OP03-114': 'SR',
    'OP04-024': 'SR', 'OP04-064': 'SR', 'OP04-119': 'SEC', 'OP05-051': 'SR', 'OP05-067': 'R',
    'OP05-093': 'SR', 'OP06-050': 'R', 'OP06-093': 'SR', 'OP06-101': 'R', 'OP07-046': 'R',
    'OP07-051': 'SR', 'OP07-085': 'SR', 'OP07-111': 'SR', 'OP08-052': 'R', 'OP08-106': 'SR',
    'OP09-013': 'R', 'OP09-015': 'R', 'OP09-037': 'SR', 'OP09-051': 'R', 'OP09-118': 'SEC',
    'OP09-119': 'SEC', 'OP10-030': 'SR', 'OP10-045': 'R', 'OP10-063': 'R', 'OP10-065': 'R',
    'OP10-082': 'SR', 'OP11-058': 'UC', 'OP11-067': 'SR', 'OP11-106': 'R', 'OP12-014': 'SR',
    'OP12-030': 'SR', 'OP12-056': 'SR', 'OP12-108': 'R', 'OP13-012': 'R', 'OP13-028': 'SR',
    'OP13-031': 'R', 'OP13-037': 'R', 'OP13-042': 'SR', 'OP13-113': 'R', 'OP14-029': 'R',
    'OP14-033': 'SR', 'OP14-084': 'SR', 'OP14-108': 'R', 'OP16-098': 'SR', 'OP17-040': 'R',
    'OP17-081': 'R', 'OP17-109': 'R', 'P-084': 'P', 'P-105': 'P', 'P-107': 'P', 'ST01-007': 'C',
    'ST03-004': 'C', 'ST03-009': 'SR', 'ST06-006': 'C', 'ST12-012': 'C', 'ST13-011': 'SR',
    'ST14-003': 'SR', 'ST15-005': 'SR', 'ST17-004': 'SR', 'ST18-004': 'SR', 'ST18-005': 'SR',
    'ST24-004': 'SR', 'ST26-005': 'SR', 'ST27-005': 'SR', 'ST31-004': 'SR', 'ST32-002': 'SR',
    'ST34-004': 'SR',
  };

  function build(raw, restrictionsRaw, version) {
    const cards = {};
    const sets = {};
    const ensureSet = (code) => {
      if (!sets[code]) sets[code] = { code, name: '', kind: kindOf(code), ids: [], label: '' };
      return sets[code];
    };
    const list = ((raw && raw.Cards) || []).slice();
    for (const x of EXTRA_CARDS) if (!list.some((c) => c && c.CardNum === x.CardNum)) list.push(x);

    for (const c of list) {
      if (!c || !c.CardNum) continue;
      const id = String(c.CardNum).replace('#', '').trim();
      const prefix = id.split('-')[0];
      const bracket = /\[([^\]]+)\]/.exec(c.CardSets || '');
      const tokens = bracket ? Array.from(bracket[1].matchAll(/([A-Z]+)-?(\d+)/g)).map((m) => m[1] + m[2]) : [];
      let rarity = (c.Rarity || '').trim();
      if (rarity === 'SP CARD') rarity = 'SP';
      const special = rarity === 'SP' || rarity === 'TR';

      const imgs = Array.isArray(c.Images) && c.Images.length ? c.Images.slice() : [c.Img];
      if (c.Img && imgs.indexOf(c.Img) === -1) imgs.unshift(c.Img);
      const baseImg = imgs.find((u) => !variantKey(u)) || c.Img || imgs[0];
      const variants = [];
      for (const u of imgs) {
        const k = variantKey(u);
        if (k && !variants.some((v) => v.key === k)) variants.push({ key: k, img: u });
      }
      const specialKey = special ? variantKey(c.Img) : '';

      const colors = String(c.Color || '').split('/').map((s) => s.trim()).filter(Boolean)
        .sort((a, b) => COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b));
      const type = String(c.CardType || '').toUpperCase();

      const card = {
        id,
        name: c.Name || id,
        rarity: special ? (BASE_RARITY[id] || 'R') : rarity, // rarity of the normal print
        specialRarity: special ? rarity : '', // SP / TR print exists
        specialKey,
        type,
        colors,
        cost: type === 'LEADER' ? null : num(c.Cost),
        life: type === 'LEADER' ? num(c.Cost) : null,
        power: num(c.Power),
        counter: num(c.Counter),
        attribute: c.Attribute || '',
        traits: String(c.Type || '').split('/').map((s) => s.trim()).filter(Boolean),
        effect: c.Effect && c.Effect !== '-' ? c.Effect : '',
        block: c.Block || '',
        img: baseImg,
        variants,
        sets: [],
        banned: false,
        pairBan: null,
      };
      // Rarity for normal-print Leaders is "L"
      // (promo Leaders keep P, as on the official card list)
      if (type === 'LEADER' && !special && rarity !== 'P') card.rarity = 'L';

      let membership;
      if (!tokens.length) membership = [prefix];
      else if (tokens.indexOf(prefix) !== -1) {
        // e.g. EB04 cards printed inside the English OP14-EB04 boosters also appear in OP14
        membership = prefix === tokens[0] ? [prefix] : [prefix, tokens[0]];
      }
      else membership = [prefix].concat(tokens);
      card.sets = membership;
      card.homeSet = prefix;
      card.specialSet = special ? (tokens.find((t) => t !== prefix) || prefix) : '';

      const nm = cleanSetName(c.CardSets || '');
      if (tokens.length === 1 && nm) {
        const s = ensureSet(tokens[0]);
        if (!s.name) s.name = nm;
      } else if (tokens.length > 1 && tokens.indexOf(prefix) !== -1 && nm && prefix === tokens[0]) {
        const s = ensureSet(prefix);
        if (!s.name) s.name = nm;
      } else if (!tokens.length && nm && kindOf(prefix) !== 'promo') {
        const s = ensureSet(prefix);
        if (!s.name) s.name = nm;
      }
      for (const code of membership) ensureSet(code).ids.push(id);
      cards[id] = card;
    }

    // restrictions
    const rl = (restrictionsRaw && restrictionsRaw.Restrictions) || [];
    const pairs = {};
    for (const r of rl) {
      const id = String(r.CardNum || '').replace('#', '');
      if (!cards[id]) continue;
      if (r.Banned) cards[id].banned = true;
      if (r.MaxCount != null) cards[id].maxCount = r.MaxCount;
      if (r.BanCategory === 'Banned Pair Cards') {
        const k = r.EffectiveDate;
        (pairs[k] = pairs[k] || []).push({ id, sub: r.BanSubCategory });
      }
    }
    const pairList = [];
    for (const k in pairs) {
      const a = pairs[k].filter((p) => p.sub === 'Card A').map((p) => p.id);
      const b = pairs[k].filter((p) => p.sub === 'Card B').map((p) => p.id);
      for (const x of a) for (const y of b) pairList.push([x, y]);
    }

    for (const code in sets) {
      const s = sets[code];
      s.ids = Array.from(new Set(s.ids)).sort();
      if (!s.name) s.name = SET_NAME_FALLBACK[code] || (s.kind === 'promo' ? 'Promotion Cards' : code);
      s.label = code.replace(/^([A-Z]+)(\d+)$/, '$1-$2');
      s.openable = (s.kind === 'booster' || s.kind === 'extra' || s.kind === 'premium') && s.ids.length >= 20;
      s.starter = s.kind === 'starter' && s.ids.some((id) => cards[id].type === 'LEADER' && cards[id].homeSet === code) && s.ids.length >= 8;
    }

    return { version: version || 'unknown', cards, sets, pairBans: pairList, COLOR_ORDER, RARITY_ORDER, TYPE_ORDER, KIND_LABEL };
  }

  function setSortKey(s) {
    const order = { booster: 0, extra: 1, premium: 2, starter: 3, promo: 4 };
    const n = parseInt(s.code.replace(/\D/g, ''), 10) || 0;
    return [order[s.kind], -n];
  }
  function sortedSets(db, filter) {
    return Object.values(db.sets).filter(filter || (() => true)).sort((a, b) => {
      const ka = setSortKey(a), kb = setSortKey(b);
      return ka[0] - kb[0] || ka[1] - kb[1];
    });
  }

  /* ---------- Pack generation ---------- */
  // Approximates English booster distribution: 12 cards, 24 packs per box.
  const PACK_RULES = {
    cardsPerPack: 12,
    packsPerBox: 24,
    commons: 7,
    uncommons: 3,
    leaderChance: 0.5, // slot 11: Leader instead of a Rare
    secChance: 1 / 24, // slot 12
    srChance: 8 / 24,
    parallelChance: 1 / 12, // alt-art of a Leader/R/SR/SEC replaces a common
    spChance: 1 / 144,
    trChance: 1 / 288,
  };

  function pick(arr, rng, exclude) {
    if (!arr.length) return null;
    for (let i = 0; i < 8; i++) {
      const x = arr[Math.floor(rng() * arr.length)];
      if (!exclude || !exclude.has(x)) return x;
    }
    return arr[Math.floor(rng() * arr.length)];
  }

  function buckets(db, code) {
    const set = db.sets[code];
    const b = { L: [], C: [], UC: [], R: [], SR: [], SEC: [], SP: [], TR: [], parallel: [] };
    for (const id of set.ids) {
      const c = db.cards[id];
      if (c.specialRarity && c.specialSet === code && c.homeSet !== code) {
        b[c.specialRarity].push(id);
        continue;
      }
      if (c.specialRarity && c.specialSet === code) b[c.specialRarity].push(id);
      const r = c.rarity;
      if (b[r]) b[r].push(id);
      if (['L', 'R', 'SR', 'SEC'].indexOf(r) !== -1 && c.variants.some((v) => v.key !== c.specialKey)) b.parallel.push(id);
    }
    return b;
  }

  function firstNonEmpty(b, keys) {
    for (const k of keys) if (b[k] && b[k].length) return { key: k, list: b[k] };
    return null;
  }

  // Returns an array of pulls: { id, variant: '' | 'p1' ..., rarity, special: '' | 'parallel' | 'SP' | 'TR' }
  function openPack(db, code, rng) {
    rng = rng || Math.random;
    const cacheKey = db.version + '|' + code;
    openPack._cache = openPack._cache || {};
    const b = openPack._cache[cacheKey] || (openPack._cache[cacheKey] = buckets(db, code));
    const R = PACK_RULES;
    const used = new Set();
    const out = [];
    const add = (keys, special) => {
      const src = firstNonEmpty(b, keys);
      if (!src) return null;
      const id = pick(src.list, rng, used);
      used.add(id);
      const pull = { id, variant: '', rarity: src.key, special: special || '' };
      out.push(pull);
      return pull;
    };
    for (let i = 0; i < R.commons; i++) add(['C', 'UC', 'R']);
    for (let i = 0; i < R.uncommons; i++) add(['UC', 'C', 'R']);
    if (b.L.length && rng() < R.leaderChance) add(['L']);
    else add(['R', 'UC']);
    const roll = rng();
    if (roll < R.secChance) add(['SEC', 'SR', 'R']);
    else if (roll < R.secChance + R.srChance) add(['SR', 'R']);
    else add(['R', 'UC']);

    // Specials replace commons (front of the pack)
    let replaceIdx = 0;
    const replaceCommon = (pull) => {
      if (replaceIdx < R.commons && out[replaceIdx]) { out[replaceIdx] = pull; replaceIdx++; }
    };
    if (b.parallel.length && rng() < R.parallelChance) {
      const id = pick(b.parallel, rng, used);
      const c = db.cards[id];
      const vs = c.variants.filter((v) => v.key !== c.specialKey);
      const v = vs[Math.floor(rng() * vs.length)];
      replaceCommon({ id, variant: v.key, rarity: c.rarity, special: 'parallel' });
    }
    if (b.SP.length && rng() < R.spChance) {
      const id = pick(b.SP, rng);
      replaceCommon({ id, variant: db.cards[id].specialKey, rarity: 'SP', special: 'SP' });
    }
    if (b.TR.length && rng() < R.trChance) {
      const id = pick(b.TR, rng);
      replaceCommon({ id, variant: db.cards[id].specialKey, rarity: 'TR', special: 'TR' });
    }
    // Move replaced specials to the end so the reveal ends on the hits.
    const normal = out.filter((p) => !p.special);
    const specials = out.filter((p) => p.special);
    return normal.concat(specials);
  }

  // Starter deck: the leader(s) once, every other card 4 times (real lists vary).
  function openStarter(db, code) {
    const set = db.sets[code];
    const out = [];
    for (const id of set.ids) {
      const c = db.cards[id];
      const n = c.type === 'LEADER' ? 1 : 4;
      for (let i = 0; i < n; i++) out.push({ id, variant: '', rarity: c.rarity, special: '' });
    }
    return out;
  }

  async function fetchLatest() {
    const get = async (f) => {
      const r = await fetch(RAW_URL + f, { cache: 'no-store' });
      if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
      return r.json();
    };
    const manifest = await get('manifest.json');
    const [cards, restrictions] = await Promise.all([get('CardDb3.json'), get('Restrictions.json')]);
    if (!cards || !Array.isArray(cards.Cards) || cards.Cards.length < 100) throw new Error('Card list looks incomplete');
    return { version: manifest.cardDbVersion || new Date().toISOString().slice(0, 10), cards, restrictions };
  }

  window.CardDB = { EXTRA_CARDS, build, sortedSets, openPack, openStarter, fetchLatest, PACK_RULES, kindOf, KIND_LABEL };
})();
