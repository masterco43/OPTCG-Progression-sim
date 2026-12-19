/* Progression Pack Simulator: official ban list history, offered set by set.
   While a series runs, each set's Home page knows which official Banned/Restricted list changes
   (English, NA/EU) took effect while that set was the newest one. Moving to that set opens a
   dialog that lists them, so the player can apply them (or skip them) for their own profile.
   Starting a series also offers to roll the list back to what it was when the first set came out.

   Applied changes use the profile's own ban data (Store.setCardBan for bans, profile.limits for
   copy limits, profile.pairRules for banned pairs), so they only affect this profile. */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;

  // English (NA/EU) release dates. A list change belongs to the set that was newest on its date.
  // Sets with no date here (future releases) never get changes.
  const SET_DATES = {
    OP01: '2022-12-02', OP02: '2023-03-10', OP03: '2023-06-30', OP04: '2023-09-22', OP05: '2023-12-08',
    OP06: '2024-03-15', EB01: '2024-05-03', OP07: '2024-06-28', OP08: '2024-09-13', PRB01: '2024-11-08',
    OP09: '2024-12-13', OP10: '2025-03-21', EB02: '2025-05-09', OP11: '2025-06-06', OP12: '2025-08-22',
    PRB02: '2025-10-03', OP13: '2025-11-07', OP14: '2026-01-16', EB04: '2026-01-16', EB03: '2026-02-20',
    OP15: '2026-04-03', OP16: '2026-06-12', OP17: '2026-08-28', EB05: '2026-10-30', OP18: '2026-11-20',
  };

  // Official English Banned/Restricted list changes, oldest first.
  // Sources: en.onepiece-cardgame.com/news/restriction.html and the pages it links
  // (restriction-archive.html, topics/006.php, topics/019.php, topics/029.php, restriction-260501/261001/2611.html),
  // plus the official English account's March 2023 notice for Moby Dick / Cabaji. Checked 2026-12-19.
  //   ban / unban: card ids. limit: { id: copies } (restricted). unlimit: ids. pair: [cardA, [cardB...]].
  const HISTORY = [
    { date: '2023-06-30', note: 'In effect from the OP-03 pre-release events.', ban: ['OP02-024', 'OP02-052'] },
    { date: '2023-07-28', limit: { 'OP01-029': 1, 'OP02-004': 1, 'OP02-018': 1 } },
    { date: '2023-11-10', ban: ['OP01-016', 'OP02-001', 'OP02-005'], limit: { 'OP03-013': 1 } },
    { date: '2023-12-08', note: 'The English list was brought in line with Japan.', unban: ['OP01-016', 'OP02-001', 'OP02-005'], unlimit: ['OP01-029', 'OP02-004', 'OP02-018', 'OP03-013'] },
    { date: '2024-06-21', ban: ['OP05-041', 'ST06-015', 'OP06-116'] },
    { date: '2024-09-06', ban: ['ST10-001', 'OP03-098'] },
    { date: '2025-04-01', ban: ['OP06-086', 'OP07-045', 'OP02-117', 'EB01-059'] },
    { date: '2025-08-30', note: 'First banned pairs.', ban: ['OP03-040'], unban: ['OP05-041', 'OP02-052'], pairs: [['OP11-040', ['OP11-067', 'OP08-069']]] },
    { date: '2026-04-01', ban: ['OP06-047'], unban: ['OP07-045', 'EB01-059', 'ST06-015', 'OP02-024', 'OP03-098', 'OP02-117'] },
    { date: '2026-04-10', pairs: [['OP07-115', ['EB04-058']]] },
    { date: '2026-10-12', ban: ['OP14-020'] },
    { date: '2026-11-27', pairs: [['EB05-001', ['OP13-001', 'OP01-002']]] },
  ];

  const pairKey = (a, b) => `${a}|${b}`;

  // Flatten HISTORY into single changes: { date, note, kind: 'ban'|'unban'|'limit'|'pair', id, n, other }
  function changesOf(entry) {
    const out = [];
    const base = { date: entry.date, note: entry.note || '' };
    for (const id of entry.ban || []) out.push(Object.assign({ kind: 'ban', id, on: true }, base));
    for (const id of entry.unban || []) out.push(Object.assign({ kind: 'ban', id, on: false }, base));
    for (const id in entry.limit || {}) out.push(Object.assign({ kind: 'limit', id, n: entry.limit[id] }, base));
    for (const id of entry.unlimit || []) out.push(Object.assign({ kind: 'limit', id, n: 4 }, base));
    for (const [a, bs] of entry.pairs || []) for (const b of bs) out.push(Object.assign({ kind: 'pair', id: a, other: b, on: true }, base));
    for (const [a, bs] of entry.unpairs || []) for (const b of bs) out.push(Object.assign({ kind: 'pair', id: a, other: b, on: false }, base));
    return out;
  }
  const ALL = [].concat(...HISTORY.map(changesOf));

  // The set (in series order) whose window holds this date: the newest set released on or before it.
  // Ties go to the set that comes first in the order. '' means before every set.
  function setForDate(date, order) {
    let best = '', bestDate = '';
    for (const c of order) {
      const d = SET_DATES[c];
      if (d && d <= date && d > bestDate) { best = c; bestDate = d; }
    }
    return best;
  }

  /* ---------------- what this profile has now ---------------- */
  function card(id) { return A().DB.cards[id]; }
  function bannedFor(p, id) {
    const c = card(id);
    return !!c && ((c.banned && !Store.isHouseUnbanned(p, id)) || Store.isHouseBanned(p, id));
  }
  function limitFor(p, id) {
    const c = card(id);
    if (p.limits && p.limits[id] != null) return p.limits[id];
    return c && c.maxCount != null ? c.maxCount : 4;
  }
  function pairOn(p, a, b) {
    const r = p.pairRules && p.pairRules[pairKey(a, b)];
    if (r != null) return !!r;
    return A().DB.pairBans.some(([x, y]) => x === a && y === b);
  }
  // Banned pairs in force for this profile: today's official pairs, minus lifted ones, plus added ones.
  function activePairs(p) {
    const rules = (p && p.pairRules) || {};
    const out = A().DB.pairBans.filter(([a, b]) => rules[pairKey(a, b)] !== false);
    for (const k in rules) {
      if (!rules[k]) continue;
      const [a, b] = k.split('|');
      if (!out.some(([x, y]) => x === a && y === b)) out.push([a, b]);
    }
    return out;
  }

  function inEffect(p, ch) {
    if (ch.kind === 'ban') return bannedFor(p, ch.id) === ch.on;
    if (ch.kind === 'limit') return limitFor(p, ch.id) === ch.n;
    return pairOn(p, ch.id, ch.other) === ch.on;
  }

  function apply(p, ch) {
    const c = card(ch.id);
    if (!c) return;
    if (ch.kind === 'ban') Store.setCardBan(p, ch.id, ch.on, !!c.banned);
    else if (ch.kind === 'limit') {
      p.limits = p.limits || {};
      const official = c.maxCount != null ? c.maxCount : 4;
      if (ch.n === official) delete p.limits[ch.id]; else p.limits[ch.id] = ch.n;
    } else {
      p.pairRules = p.pairRules || {};
      const official = A().DB.pairBans.some(([x, y]) => x === ch.id && y === ch.other);
      if (ch.on === official) delete p.pairRules[pairKey(ch.id, ch.other)]; else p.pairRules[pairKey(ch.id, ch.other)] = ch.on;
    }
  }

  // The state a change replaced, so it can be undone from the Review dialog.
  //  - list-at-release rows (base): today's official state
  //  - history rows: the opposite ban/pair state, or the copy limit the card had just before
  function inverse(ch) {
    const c = card(ch.id);
    if (ch.base) {
      if (ch.kind === 'ban') return Object.assign({}, ch, { on: !!(c && c.banned) });
      if (ch.kind === 'limit') return Object.assign({}, ch, { n: c && c.maxCount != null ? c.maxCount : 4 });
      return Object.assign({}, ch, { on: A().DB.pairBans.some(([x, y]) => x === ch.id && y === ch.other) });
    }
    if (ch.kind === 'limit') {
      let n = 4;
      for (const x of ALL) if (x.kind === 'limit' && x.id === ch.id && x.date < ch.date) n = x.n;
      return Object.assign({}, ch, { n });
    }
    return Object.assign({}, ch, { on: !ch.on });
  }

  /* ---------------- which changes to offer ---------------- */
  function known(ch) { return !!card(ch.id) && (ch.kind !== 'pair' || !!card(ch.other)); }

  // Changes made while this set was the newest one.
  function changesDuring(code, order) {
    return ALL.filter((ch) => known(ch) && setForDate(ch.date, order) === code);
  }

  // What the official list looked like when this set came out, as changes from what the profile has now.
  function baselineFor(p, code, order) {
    const idx = order.indexOf(code);
    const before = ALL.filter((ch) => {
      if (!known(ch)) return false;
      const s = setForDate(ch.date, order);
      return !s || order.indexOf(s) < idx;
    });
    const want = { ban: {}, limit: {}, pair: {} };
    for (const ch of before) {
      if (ch.kind === 'ban') want.ban[ch.id] = ch.on;
      else if (ch.kind === 'limit') want.limit[ch.id] = ch.n;
      else want.pair[pairKey(ch.id, ch.other)] = ch.on;
    }
    const date = SET_DATES[code] || '';
    const out = [];
    const ids = new Set(ALL.filter((ch) => ch.kind === 'ban').map((ch) => ch.id));
    for (const id in A().DB.cards) if (A().DB.cards[id].banned) ids.add(id);
    for (const id of ids) {
      if (!card(id)) continue;
      out.push({ kind: 'ban', id, on: !!want.ban[id], date, base: true });
    }
    for (const id of new Set(ALL.filter((ch) => ch.kind === 'limit').map((ch) => ch.id))) {
      if (card(id)) out.push({ kind: 'limit', id, n: want.limit[id] != null ? want.limit[id] : 4, date, base: true });
    }
    const pairs = new Map();
    for (const ch of ALL) if (ch.kind === 'pair') pairs.set(pairKey(ch.id, ch.other), [ch.id, ch.other]);
    for (const [a, b] of A().DB.pairBans) pairs.set(pairKey(a, b), [a, b]);
    for (const [k, [a, b]] of pairs) {
      if (card(a) && card(b)) out.push({ kind: 'pair', id: a, other: b, on: !!want.pair[k], date, base: true });
    }
    // Rows where the old list differs from today's official one, plus any that differ from the profile now.
    return out.filter((ch) => !sameAs(ch, inverse(ch)) || !inEffect(p, ch));
  }
  function sameAs(a, b) { return a.kind === 'limit' ? a.n === b.n : a.on === b.on; }

  /* ---------------- dialog ---------------- */
  let pending = null; // { pid, code, review, changes: [] }

  function fmtDate(d) {
    if (!d) return '';
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function label(ch) {
    if (ch.kind === 'ban') return ch.on ? { t: 'Banned', cls: 'ban' } : { t: 'Unbanned', cls: 'unban' };
    if (ch.kind === 'limit') return ch.n < 4 ? { t: `Limited to ${ch.n}`, cls: 'limit' } : { t: 'Limit lifted', cls: 'unban' };
    return ch.on ? { t: 'Banned pair', cls: 'ban' } : { t: 'Pair lifted', cls: 'unban' };
  }

  function rowHtml(p, ch, i, review) {
    const c = card(ch.id);
    const other = ch.kind === 'pair' ? card(ch.other) : null;
    const done = inEffect(p, ch);
    const l = label(ch);
    const name = `<b>${esc(c.name)}</b> <span class="muted">${esc(c.id)}</span>`;
    const what = other
      ? `${name}<span class="bh-with">${ch.on ? "can't share a deck with" : 'may share a deck with'}</span><b>${esc(other.name)}</b> <span class="muted">${esc(other.id)}</span>`
      : name;
    const on = review ? done : true;
    return `<label class="bh-row ${done ? 'live' : ''}">
      <input type="checkbox" data-bh="${i}" data-live="${done ? 1 : 0}" ${on ? 'checked' : ''}>
      <span class="bh-thumbs"><span class="bh-thumb">${A().cardFace(c)}</span>${other ? `<span class="bh-thumb">${A().cardFace(other)}</span>` : ''}</span>
      <span class="bh-what">${what}</span>
      <span class="bh-tag ${l.cls}">${esc(l.t)}</span>
      <span class="bh-already small">${done ? 'In effect' : 'Not applied'}</span>
    </label>`;
  }

  function groupHtml(p, changes, offset, noDates, review) {
    const byDate = [];
    changes.forEach((ch, i) => {
      let g = byDate.find((x) => x.date === ch.date);
      if (!g) byDate.push(g = { date: ch.date, note: ch.note, rows: [] });
      g.rows.push(rowHtml(p, ch, offset + i, review));
    });
    if (noDates) return `<div class="bh-group">${byDate.map((g) => g.rows.join('')).join('')}</div>`;
    return byDate.map((g) => `<div class="bh-group">
      <div class="bh-date">Effective ${esc(fmtDate(g.date))}${g.note ? ` <span class="muted small">· ${esc(g.note)}</span>` : ''}</div>
      ${g.rows.join('')}
    </div>`).join('');
  }

  // Open the dialog for a set. withBaseline: also offer to match the list as of the set's release.
  // review: opened from Home's Review link. Ticks then show what is in effect now, and unticking an
  // applied change undoes it for this profile. Returns false (and opens nothing) when there is nothing to offer.
  function offer(p, code, withBaseline, review) {
    const DB = A().DB;
    const order = Series.setOrder();
    const set = DB.sets[code];
    if (!set) return false;
    const base = withBaseline ? baselineFor(p, code, order) : [];
    const during = changesDuring(code, order);
    if (!base.length && !during.length) return false;
    pending = { pid: p.id, code, review: !!review, changes: base.concat(during) };

    A().openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <h3>⛔ Official ban list: ${esc(set.label)} ${esc(set.name)}</h3>
      <p class="muted small">${review
        ? `Ticked changes are in effect for <b>${esc(p.name)}</b>. Tick or untick any of them and save: unticking an applied change puts that card back how it was before. Only this profile changes.`
        : `Pick the changes to apply to <b>${esc(p.name)}</b>'s decks. They only change this profile. You can change them later from Home with <b>Review</b>.`}</p>
      ${base.length ? `<div class="bh-section">
        <h4>The list when ${esc(set.label)} came out${SET_DATES[code] ? ` (${esc(fmtDate(SET_DATES[code]))})` : ''}</h4>
        <p class="muted small">Today's official list is newer than this set. These changes put ${esc(p.name)}'s list back to how it was then.</p>
        ${groupHtml(p, base, 0, true, review)}
      </div>` : ''}
      ${during.length ? `<div class="bh-section">
        <h4>Updates while ${esc(set.label)} was the newest set</h4>
        ${groupHtml(p, during, base.length, false, review)}
      </div>` : ''}
      <div class="row end bh-actions">
        <button class="btn small linkish-btn" data-bh-all="1">Select all</button>
        <button class="btn small linkish-btn" data-bh-all="0">Select none</button>
        <span class="bh-spacer"></span>
        <button class="btn" data-bh-act="skip">${review ? 'Cancel' : 'Not now'}</button>
        <button class="btn primary" data-bh-act="apply">Apply selected</button>
      </div>`, 'wide bh-modal');
    rowNotes();
    updateCount();
    return true;
  }

  function updateCount() {
    const btn = document.querySelector('[data-bh-act="apply"]');
    if (!btn) return;
    const boxes = Array.from(document.querySelectorAll('input[data-bh]'));
    const add = boxes.filter((x) => x.checked && x.dataset.live !== '1').length;
    const undo = boxes.filter((x) => !x.checked && x.dataset.live === '1').length;
    btn.disabled = !add && !undo;
    btn.textContent = !add && !undo ? (pending && pending.review ? 'No changes' : 'Apply selected')
      : !undo ? `Apply ${add} change${add === 1 ? '' : 's'}`
        : `Save (${[add ? `${add} to apply` : '', `${undo} to undo`].filter(Boolean).join(', ')})`;
  }

  function record(p, code, status) {
    p.series.banOffers = p.series.banOffers || {};
    p.series.banOffers[code] = status;
  }

  // Each row's note follows its tick: In effect / Will be undone / Will be applied / Not applied.
  function rowNotes() {
    document.querySelectorAll('input[data-bh]').forEach((x) => {
      const note = x.closest('.bh-row') && x.closest('.bh-row').querySelector('.bh-already');
      if (!note) return;
      const live = x.dataset.live === '1';
      note.textContent = live ? (x.checked ? 'In effect' : 'Will be undone') : (x.checked ? 'Will be applied' : 'Not applied');
      note.classList.toggle('pending', live !== x.checked);
    });
  }
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('input[data-bh]')) { rowNotes(); updateCount(); } });
  document.addEventListener('click', (e) => {
    const all = e.target.closest('[data-bh-all]');
    if (all) {
      e.preventDefault();
      document.querySelectorAll('input[data-bh]').forEach((x) => { x.checked = all.dataset.bhAll === '1'; });
      rowNotes();
      updateCount();
      return;
    }
    const a = e.target.closest('[data-bh-act]');
    if (!a || !pending) return;
    const p = A().profile();
    if (!p || p.id !== pending.pid) { A().closeModal(); pending = null; return; }
    if (a.dataset.bhAct === 'skip') {
      if (!pending.review) record(p, pending.code, p.series.banOffers && p.series.banOffers[pending.code] === 'applied' ? 'applied' : 'skipped');
      A().closeModal();
      A().persist(); A().render();
      pending = null;
      return;
    }
    let added = 0, undone = 0;
    document.querySelectorAll('input[data-bh]').forEach((x) => {
      const ch = pending.changes[Number(x.dataset.bh)];
      const live = inEffect(p, ch);
      if (x.checked && !live) { apply(p, ch); added++; }
      else if (!x.checked && live) { apply(p, inverse(ch)); undone++; }
    });
    record(p, pending.code, pending.changes.some((ch) => inEffect(p, ch)) ? 'applied' : 'skipped');
    A().closeModal();
    A().persist(); A().render();
    const parts = [added ? `applied ${added}` : '', undone ? `undid ${undone}` : ''].filter(Boolean).join(' and ');
    A().toast(`Ban list for ${p.name}: ${parts} change${added + undone === 1 ? '' : 's'}.`);
    pending = null;
  });

  // For the Home page: how many updates this set has, and whether they were reviewed.
  function summary(p, code) {
    const order = Series.setOrder();
    const during = changesDuring(code, order);
    const status = (p.series && p.series.banOffers && p.series.banOffers[code]) || '';
    const base = p.series && p.series.banBase === code ? baselineFor(p, code, order).length : 0;
    return { count: during.length, base, open: during.filter((ch) => !inEffect(p, ch)).length, status, dates: Array.from(new Set(during.map((ch) => ch.date))).map(fmtDate) };
  }

  window.BanHistory = { offer, summary, activePairs, limitFor, changesDuring, baselineFor, setForDate, SET_DATES, HISTORY };
})();
