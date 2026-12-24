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

  // Cards whose effect lets a deck run any number of copies, so the 4-copy limit doesn't apply.
  // Listed by number, and any other card whose text says so is caught by ANY_NUMBER_RE.
  const ANY_NUMBER_IDS = ['OP01-075', 'OP08-072', 'OP16-042', 'OP18-093']; // Pacifista, Biscuit Warrior, Prisoner of Impel Down, Sleeptids
  const ANY_NUMBER_RE = /you may have any number of this card in your deck/i;

  // Which prints come in each booster set's packs (js/pack-prints.js).
  const PACK_PRINTS = window.PACK_PRINTS || {};
  const tokensOf = (s) => (s ? s.split(' ') : []);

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

  // Starter decks that are mostly reprints. The card data only lists each deck's own new cards
  // (e.g. ST31-001 to ST31-005), so these decks had too few cards to show up as starter decks.
  // Full card lists from the official English card list, filtered by product
  // (en.onepiece-cardgame.com/cardlist/?series=5690NN, checked 2026-12-19). A suffix such as _p2
  // is the alternate-art print that comes in the deck; _r1 (same art, reprint mark) counts as the
  // normal print. Card counts per deck aren't published there, so openStarter keeps its usual
  // 1 Leader + 4 of each other card.
  const STARTER_LISTS = {
    ST11: 'OP02-028_p1 OP02-033_p1 OP02-034_p1 OP02-035_p2 OP02-037_p1 OP02-039_p1 OP02-040_p1 OP02-041_p2 OP02-043_p1 OP02-045_p1 ST11-001 ST11-002 ST11-003 ST11-004 ST11-005',
    ST15: 'OP02-001_p2 OP02-008_r1 OP02-018_r1 OP02-019_r1 OP02-023_r1 OP03-003_r1 OP03-006_r1 OP03-007_r1 OP03-009_r1 OP03-010_r1 ST15-001 ST15-002 ST15-003 ST15-004 ST15-005',
    ST16: 'P-029_r1 P-057_p1 P-058_p1 P-059_p1 P-060_p1 P-061_r1 ST11-001_p1 ST11-003_p2 ST11-004_p2 ST11-005_p2 ST16-001 ST16-002 ST16-003 ST16-004 ST16-005',
    ST17: 'OP01-060_p2 OP01-073_r1 OP01-086_r1 OP02-054_r1 OP02-057_r1 P-030_r1 ST03-002_r1 ST03-004_r1 ST03-005_r1 ST03-008_r1 ST17-001 ST17-002 ST17-003 ST17-004 ST17-005',
    ST18: 'OP05-060_p3 OP05-061_r1 OP05-063_r1 OP05-066_r1 OP05-067_r1 OP05-068_r1 OP05-070_r1 OP05-072_r1 OP05-076_p1 P-041_r1 ST18-001 ST18-002 ST18-003 ST18-004 ST18-005',
    ST19: 'OP02-093_p2 OP02-098_r1 OP02-106_r1 OP02-108_r1 OP02-109_r1 OP02-113_r1 OP02-116_r1 OP02-117_r1 OP03-079_r1 OP03-089_r1 ST19-001 ST19-002 ST19-003 ST19-004 ST19-005',
    ST20: 'OP03-099_p2 OP03-106_r1 OP03-107_r1 OP03-110_r1 OP03-112_r1 OP03-115_r1 OP03-118_r1 OP03-121_r1 ST07-005_r1 ST07-014_r1 ST20-001 ST20-002 ST20-003 ST20-004 ST20-005',
    ST23: 'OP09-001_p2 OP09-006_r1 OP09-010_r1 OP09-011_r1 OP09-012_r1 OP09-013_r1 OP09-014_r1 OP09-015_r1 OP09-016_r1 OP09-020_r1 ST23-001 ST23-002 ST23-003 ST23-004 ST23-005',
    ST24: 'EB01-015_p3 OP07-019_p3 OP07-021_r1 OP07-023_r1 OP07-025_r1 OP07-031_r1 OP07-033_r1 OP07-034_r1 OP07-036_p1 OP07-037_r1 ST24-001 ST24-002 ST24-003 ST24-004 ST24-005',
    ST25: 'OP09-042_p2 OP09-043_r1 OP09-045_r1 OP09-051_r1 OP09-053_r1 OP09-054_r1 OP09-055_r1 OP09-056_r1 OP09-057_r1 P-084 ST25-001 ST25-002 ST25-003 ST25-004 ST25-005',
    ST26: 'OP05-065_r1 OP05-066_r2 OP05-070_r2 OP09-061_p2 OP09-063_r1 OP09-070_r1 OP09-076_r1 OP09-077_r1 OP09-078_p1 ST14-010_r1 ST26-001 ST26-002 ST26-003 ST26-004 ST26-005',
    ST27: 'OP09-081_p2 OP09-083_r1 OP09-086_r1 OP09-088_r1 OP09-089_r1 OP09-090_r1 OP09-091_r1 OP09-095_r1 OP09-099_r1 OP10-084_r1 ST27-001 ST27-002 ST27-003 ST27-004 ST27-005',
    ST28: 'OP06-022_p3 OP06-100_r2 OP06-103_r1 OP06-104_r1 OP06-109_r1 OP06-110_r2 OP06-112_r1 OP07-116_p1 OP09-035_r1 ST13-016_r1 ST28-001 ST28-002 ST28-003 ST28-004 ST28-005',
    ST31: 'OP01-016_p9 OP04-016_p3 OP11-003_r1 OP11-009_r1 OP11-012_r1 OP13-021_r1 OP14-015_r1 P-101_r1 ST21-001_r1 ST23-004_r1 ST31-001 ST31-002 ST31-003 ST31-004 ST31-005',
    ST32: 'OP10-036_r1 OP12-020_p5 OP12-023_r1 OP12-026_r1 OP12-027_r1 OP12-028_r1 OP12-031_r1 OP12-039_p2 OP15-036_r1 ST24-005_r1 ST32-001 ST32-002 ST32-003 ST32-004 ST32-005',
    ST33: 'EB04-026_r1 EB04-028_p2 OP12-040_p2 OP12-043_r1 OP12-045_r1 OP12-046_r1 OP12-047_r1 OP12-050_r1 OP12-052_r1 OP12-057_r1 ST33-001 ST33-002 ST33-003 ST33-004 ST33-005',
    ST34: 'EB03-032_r1 EB03-035_r1 OP11-062_p2 OP11-065_r1 OP11-066_r1 OP11-068_r1 OP11-071_r1 OP11-079_r1 OP11-081_r1 P-090_r1 ST34-001 ST34-002 ST34-003 ST34-004 ST34-005',
    ST35: 'OP12-090_r1 OP12-093_r1 OP12-098_r1 OP13-004_p2 OP13-005_r1 OP13-008_r1 OP13-017_r1 OP13-019_p2 OP13-081_r1 P-105_r1 ST35-001 ST35-002 ST35-003 ST35-004 ST35-005',
    ST36: 'OP10-099_p2 OP10-101_r1 OP10-103_r1 OP10-109_r2 OP10-111_r1 OP10-114_r2 OP12-113_r1 OP13-116_r1 P-085_r2 P-088_r2 ST36-001 ST36-002 ST36-003 ST36-004 ST36-005',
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
      if (ANY_NUMBER_IDS.indexOf(id) !== -1 || ANY_NUMBER_RE.test(card.effect)) {
        card.anyNumber = true;
        card.maxCount = Infinity;
      }
      for (const code of membership) ensureSet(code).ids.push(id);
      cards[id] = card;
    }

    // Booster sets: the card list comes from the official per-set list, and prints that are SP or TR
    // in some set are marked, since the card data only marks one per card.
    for (const code in PACK_PRINTS) {
      if (!sets[code]) continue;
      const known = PACK_PRINTS[code];
      const ids = new Set();
      for (const field of ['cards', 'alt', 'SP', 'TR']) {
        for (const tok of tokensOf(known[field])) {
          const [id, key] = tok.split('_');
          const card = cards[id];
          if (!card) continue;
          ids.add(id);
          const v = key && (field === 'SP' || field === 'TR') && card.variants.find((x) => x.key === key);
          if (v) v.special = field;
        }
      }
      for (const id of sets[code].ids) if (!ids.has(id)) cards[id].sets = cards[id].sets.filter((s) => s !== code);
      for (const id of ids) if (cards[id].sets.indexOf(code) === -1) cards[id].sets.push(code);
      sets[code].ids = Array.from(ids);
    }

    // Add the reprints in each reprint-heavy starter deck to that deck's card list.
    for (const code in STARTER_LISTS) {
      const s = ensureSet(code);
      s.prints = {};
      for (const tok of STARTER_LISTS[code].split(/\s+/)) {
        const [id, key = ''] = tok.split('_');
        const card = cards[id];
        if (!card) continue;
        if (s.ids.indexOf(id) === -1) s.ids.push(id);
        if (card.sets.indexOf(code) === -1) card.sets.push(code);
        if (/^p\d/.test(key) && card.variants.some((v) => v.key === key)) s.prints[id] = key;
      }
    }

    // restrictions
    const rl = (restrictionsRaw && restrictionsRaw.Restrictions) || [];
    const pairs = {};
    for (const r of rl) {
      const id = String(r.CardNum || '').replace('#', '');
      if (!cards[id]) continue;
      if (r.Banned) cards[id].banned = true;
      if (r.MaxCount != null && !cards[id].anyNumber) cards[id].maxCount = r.MaxCount;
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
      s.starter = s.kind === 'starter' && s.ids.some((id) => cards[id].type === 'LEADER' && (cards[id].homeSet === code || STARTER_LISTS[code])) && s.ids.length >= 8;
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
    leaderChance: 0.5, // slot 11: Leader instead of a Rare (less in sets with fewer than 6 Leaders)
    secChance: 1 / 24, // slot 12
    srChance: 8 / 24,
    parallelChance: 1 / 12, // an alt art from the set replaces a common; slot 12 is then always a Rare
    spChance: 1 / 144,
    trChance: 1 / 288,
  };

  function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
  }

  // Every print a set's packs can give: { L, C, UC, R, SR, SEC, P, ALT, SP, TR: [{ id, variant }] }.
  // Known sets use the official per-set list (js/pack-prints.js). A set newer than that list
  // falls back to its own cards and their alt arts.
  function packPrints(db, code) {
    const set = db.sets[code];
    const b = { L: [], C: [], UC: [], R: [], SR: [], SEC: [], P: [], ALT: [], SP: [], TR: [] };
    if (!set) return b;
    const known = PACK_PRINTS[code];
    if (known) {
      for (const id of tokensOf(known.cards)) {
        const c = db.cards[id];
        if (c && b[c.rarity]) b[c.rarity].push({ id, variant: '' });
      }
      for (const [key, field] of [['ALT', 'alt'], ['SP', 'SP'], ['TR', 'TR']]) {
        for (const tok of tokensOf(known[field])) {
          const [id, variant] = tok.split('_');
          const c = db.cards[id];
          if (c && c.variants.some((v) => v.key === variant)) b[key].push({ id, variant });
        }
      }
      return b;
    }
    for (const id of set.ids) {
      const c = db.cards[id];
      if (c.specialRarity && c.specialSet === code) b[c.specialRarity].push({ id, variant: c.specialKey });
      if (c.specialRarity && c.specialSet === code && c.homeSet !== code) continue;
      if (b[c.rarity]) b[c.rarity].push({ id, variant: '' });
      if (c.homeSet !== code || ['L', 'R', 'SR', 'SEC'].indexOf(c.rarity) === -1) continue;
      for (const v of c.variants) if (v.key !== c.specialKey && v.key[0] === 'p') b.ALT.push({ id, variant: v.key });
    }
    return b;
  }

  // The first of these rarities with a card not already in the pack (EB04 has a single Uncommon,
  // for example), or failing that the first with any card.
  function firstNonEmpty(b, keys, used) {
    for (const k of keys) {
      const list = b[k].filter((x) => !used.has(x.id));
      if (list.length) return { key: k, list };
    }
    for (const k of keys) if (b[k].length) return { key: k, list: b[k] };
    return null;
  }

  // Returns an array of pulls: { id, variant: '' | 'p1' ..., rarity, special: '' | 'parallel' | 'SP' | 'TR' }
  function openPack(db, code, rng) {
    rng = rng || Math.random;
    const cacheKey = db.version + '|' + code;
    openPack._cache = openPack._cache || {};
    let b = openPack._cache[cacheKey];
    if (!b) {
      b = openPack._cache[cacheKey] = packPrints(db, code);
      b.R = b.R.concat(b.P); // Premium Boosters also hold a few promo-rarity cards: they share the Rare slots
    }
    const R = PACK_RULES;
    const used = new Set();
    const out = [];
    const add = (keys, special) => {
      const src = firstNonEmpty(b, keys, used);
      if (!src) return null;
      const { id, variant } = pick(src.list, rng);
      used.add(id);
      const pull = { id, variant, rarity: db.cards[id].rarity, special: special || '' };
      out.push(pull);
      return pull;
    };
    for (let i = 0; i < R.commons; i++) add(['C', 'UC', 'R']);
    for (let i = 0; i < R.uncommons; i++) add(['UC', 'C', 'R']);
    if (b.L.length && rng() < R.leaderChance * Math.min(1, b.L.length / 6)) add(['L']);
    else add(['R', 'UC']);
    // A pack with an alt art never has a regular SR or SEC next to it, just a Rare.
    const hasAlt = b.ALT.length > 0 && rng() < R.parallelChance;
    const roll = rng();
    if (hasAlt) add(['R', 'UC']);
    else if (roll < R.secChance) add(['SEC', 'SR', 'R']);
    else if (roll < R.secChance + R.srChance) add(['SR', 'R']);
    else add(['R', 'UC']);

    // Specials replace commons (front of the pack)
    let replaceIdx = 0;
    const replaceCommon = (pull) => {
      if (replaceIdx < R.commons && out[replaceIdx]) { out[replaceIdx] = pull; replaceIdx++; }
    };
    if (hasAlt) {
      const { id, variant } = pick(b.ALT, rng);
      replaceCommon({ id, variant, rarity: db.cards[id].rarity, special: 'parallel' });
    }
    if (b.SP.length && rng() < R.spChance) {
      const { id, variant } = pick(b.SP, rng);
      replaceCommon({ id, variant, rarity: 'SP', special: 'SP' });
    }
    if (b.TR.length && rng() < R.trChance) {
      const { id, variant } = pick(b.TR, rng);
      replaceCommon({ id, variant, rarity: 'TR', special: 'TR' });
    }
    // Move replaced specials to the end so the reveal ends on the hits.
    const normal = out.filter((p) => !p.special);
    const specials = out.filter((p) => p.special);
    return normal.concat(specials);
  }

  // Copies of each card in a starter deck. Bandai's English site doesn't publish per-card
  // counts, so: Leader x1, Rare / Super Rare (and Secret Rare) x2, lower rarities x4.
  function starterCopies(card) {
    if (card.type === 'LEADER') return 1;
    return ['R', 'SR', 'SEC'].indexOf(card.rarity) !== -1 ? 2 : 4;
  }

  // Starter deck: see starterCopies for how many of each card.
  // Reprint decks give the alternate-art prints they come with (set.prints).
  function openStarter(db, code) {
    const set = db.sets[code];
    const prints = set.prints || {};
    const out = [];
    for (const id of set.ids) {
      const c = db.cards[id];
      const n = starterCopies(c);
      const variant = prints[id] || '';
      for (let i = 0; i < n; i++) out.push({ id, variant, rarity: c.rarity, special: variant ? 'parallel' : '' });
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

  window.CardDB = { EXTRA_CARDS, ANY_NUMBER_IDS, build, sortedSets, packPrints, openPack, openStarter, starterCopies, fetchLatest, PACK_RULES, STARTER_LISTS, kindOf, KIND_LABEL };
})();
