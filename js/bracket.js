/* Progression Pack Simulator: Bracket tab.
   Single-elimination tournament bracket. Enter the players, they are placed at random, then
   click a player to mark them the winner of a match: the loser greys out and the winner
   slides along the bracket line into the next round. Saved in localStorage, so a refresh
   keeps the bracket. Self-contained: app.js only toggles the #view-bracket section. */
(function () {
  'use strict';

  const KEY = 'optcg-pack-sim:bracket:v1';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 32;

  // Board layout, in px
  const TOP = 40; // room for the round labels
  const SLOT_H = 40;
  const SLOT_GAP = 6; // between the two players of a match
  const UNIT = 108; // vertical pitch of a first-round match
  const COL_W = 196;
  const GAP_X = 64;
  const BYE = -1;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- state ---------------- */
  // setup: names being typed before the bracket exists
  // bracket: { names: [..], rounds: [[{ a, b, w }]], history: [[r, m]] }
  //   a / b: player index, BYE, or null (still to be decided); w: 0 (a won), 1 (b won) or null
  let setup = { count: 4, names: [] };
  let bracket = null;
  let busy = false;

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved && saved.setup) setup = Object.assign(setup, saved.setup);
      if (saved && saved.bracket && Array.isArray(saved.bracket.rounds)) bracket = saved.bracket;
    } catch (e) { /* start fresh */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ setup, bracket })); } catch (e) { /* storage full or blocked */ }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Random draw. The bracket is the next power of two; byes are spread so that no first-round
  // match is bye against bye, and a player with a bye goes straight through.
  function build(names) {
    const n = names.length;
    let size = 2;
    while (size < n) size *= 2;
    const matches = size / 2;
    const byes = size - n;
    const order = shuffle(names.map((_, i) => i));
    const byeMatch = new Set(shuffle([...Array(matches).keys()]).slice(0, byes));
    const r0 = [];
    let k = 0;
    for (let m = 0; m < matches; m++) {
      if (byeMatch.has(m)) {
        const p = order[k++];
        r0.push(Math.random() < 0.5 ? { a: p, b: BYE, w: null } : { a: BYE, b: p, w: null });
      } else {
        r0.push({ a: order[k++], b: order[k++], w: null });
      }
    }
    const rounds = [r0];
    for (let c = matches / 2; c >= 1; c /= 2) rounds.push(Array.from({ length: c }, () => ({ a: null, b: null, w: null })));
    const b = { names: names.slice(), rounds, history: [] };
    r0.forEach((mt, m) => { if (mt.a === BYE || mt.b === BYE) setWinner(b, 0, m, mt.a === BYE ? 1 : 0); });
    return b;
  }

  function setWinner(b, r, m, side) {
    const mt = b.rounds[r][m];
    mt.w = side;
    const next = b.rounds[r + 1];
    if (next) next[m >> 1][m & 1 ? 'b' : 'a'] = side ? mt.b : mt.a;
  }

  function champion(b) {
    const fin = b.rounds[b.rounds.length - 1][0];
    return fin.w == null ? null : (fin.w ? fin.b : fin.a);
  }

  /* ---------------- geometry ---------------- */
  const colX = (r) => r * (COL_W + GAP_X);
  const matchCY = (r, m) => TOP + (m + 0.5) * UNIT * Math.pow(2, r);
  const slotTop = (r, m, side) => side ? matchCY(r, m) + SLOT_GAP / 2 : matchCY(r, m) - SLOT_GAP / 2 - SLOT_H;
  const slotCY = (r, m, side) => slotTop(r, m, side) + SLOT_H / 2;

  // Where the winner of slot (r, m, side) travels: right, down/up the bracket line, right.
  function pathPoints(b, r, m, side) {
    const R = b.rounds.length;
    const x0 = colX(r) + COL_W;
    const y0 = slotCY(r, m, side);
    const xm = x0 + GAP_X / 2;
    const y1 = r + 1 < R ? slotCY(r + 1, m >> 1, m & 1) : matchCY(r, m);
    const x1 = colX(r + 1);
    return [[x0, y0], [xm, y0], [xm, y1], [x1, y1]];
  }
  const pathD = (pts) => 'M' + pts.map((p) => p.join(' ')).join(' L');

  function roundName(r, R) {
    const left = R - r;
    if (left === 1) return 'Final';
    if (left === 2) return 'Semifinals';
    if (left === 3) return 'Quarterfinals';
    return 'Round ' + (r + 1);
  }

  /* ---------------- render ---------------- */
  function render() {
    const root = document.getElementById('view-bracket');
    if (!root) return;
    root.innerHTML = bracket ? boardHTML() : setupHTML();
  }

  function profileNames() {
    const st = window.__app && window.__app.state;
    if (!st || !st.profiles) return [];
    return Object.values(st.profiles).sort((a, b) => a.created - b.created).map((p) => p.name);
  }

  function setupHTML() {
    const count = setup.count;
    const fromProfiles = profileNames();
    let inputs = '';
    for (let i = 0; i < count; i++) {
      inputs += `<label class="bk-name"><span class="bk-seat">${i + 1}</span>
        <input type="text" maxlength="40" data-bk-name="${i}" value="${esc(setup.names[i] || '')}" placeholder="Player ${i + 1}"></label>`;
    }
    return `
      <div class="bk-page">
        <section class="bk-head">
          <div>
            <div class="bk-kicker">Progression series · single elimination</div>
            <h1>Tournament bracket</h1>
            <p class="bk-lede">Enter the players and they are placed in the bracket at random. Odd numbers are fine: some players get a bye into round 2.</p>
          </div>
        </section>
        <section class="bk-setup">
          <div class="bk-count">
            <span class="bk-label">Players</span>
            <div class="bk-stepper">
              <button type="button" class="btn small" data-bk="count-down" ${count <= MIN_PLAYERS ? 'disabled' : ''} aria-label="One less player">−</button>
              <input type="number" min="${MIN_PLAYERS}" max="${MAX_PLAYERS}" value="${count}" data-bk-count aria-label="Number of players">
              <button type="button" class="btn small" data-bk="count-up" ${count >= MAX_PLAYERS ? 'disabled' : ''} aria-label="One more player">+</button>
            </div>
            ${fromProfiles.length ? `<button type="button" class="btn small" data-bk="use-profiles">Use profile names (${fromProfiles.length})</button>` : ''}
          </div>
          <div class="bk-names">${inputs}</div>
          <div class="bk-actions">
            <button type="button" class="btn primary" data-bk="create">🎲 Shuffle and create bracket</button>
          </div>
        </section>
      </div>`;
  }

  function slotHTML(b, r, m, side) {
    const mt = b.rounds[r][m];
    const p = side ? mt.b : mt.a;
    const top = slotTop(r, m, side);
    const style = `left:${colX(r)}px;top:${top}px;width:${COL_W}px;height:${SLOT_H}px`;
    if (p === BYE) return `<div class="bk-slot bye" style="${style}"><span class="bk-pname">Bye</span></div>`;
    if (p == null) return `<div class="bk-slot tbd" style="${style}"><span class="bk-pname">To be decided</span></div>`;
    const other = side ? mt.a : mt.b;
    const decided = mt.w != null;
    const won = decided && mt.w === side && other !== BYE; // a bye is not a win
    const lost = decided && mt.w !== side;
    const playable = !decided && other != null && other !== BYE;
    const cls = ['bk-slot', won ? 'won' : '', lost ? 'out' : '', playable ? 'playable' : ''].join(' ');
    const inner = `<span class="bk-seed">${p + 1}</span><span class="bk-pname">${esc(b.names[p])}</span>${won ? '<span class="bk-tick" aria-hidden="true">✓</span>' : ''}`;
    if (playable) {
      return `<button type="button" class="${cls}" style="${style}" data-bk-win="${r},${m},${side}" title="Mark ${esc(b.names[p])} as the winner">${inner}<span class="bk-hint">Winner</span></button>`;
    }
    return `<div class="${cls}" style="${style}" data-bk-slot="${r},${m},${side}">${inner}</div>`;
  }

  function boardHTML() {
    const b = bracket;
    const R = b.rounds.length;
    const width = colX(R) + COL_W;
    const height = TOP + UNIT * b.rounds[0].length + 8;
    const champ = champion(b);
    let lines = '';
    let slots = '';
    let labels = '';
    for (let r = 0; r < R; r++) {
      labels += `<div class="bk-round" style="left:${colX(r)}px;width:${COL_W}px">${roundName(r, R)}</div>`;
      b.rounds[r].forEach((mt, m) => {
        for (const side of [0, 1]) {
          const lit = mt.w === side && (side ? mt.b : mt.a) !== BYE;
          lines += `<path class="bk-line${lit ? ' lit' : ''}" d="${pathD(pathPoints(b, r, m, side))}"/>`;
          slots += slotHTML(b, r, m, side);
        }
      });
    }
    labels += `<div class="bk-round gold" style="left:${colX(R)}px;width:${COL_W}px">Champion</div>`;
    const cTop = matchCY(R - 1, 0) - SLOT_H / 2;
    slots += champ == null
      ? `<div class="bk-slot champ tbd" style="left:${colX(R)}px;top:${cTop}px;width:${COL_W}px;height:${SLOT_H}px"><span class="bk-pname">🏆 ?</span></div>`
      : `<div class="bk-slot champ won" style="left:${colX(R)}px;top:${cTop}px;width:${COL_W}px;height:${SLOT_H}px"><span class="bk-pname">🏆 ${esc(b.names[champ])}</span></div>`;

    const played = b.history.length;
    const total = b.rounds.reduce((s, rd) => s + rd.filter((mt) => mt.a !== BYE && mt.b !== BYE).length, 0);
    return `
      <div class="bk-page">
        <section class="bk-head">
          <div>
            <div class="bk-kicker">${b.names.length} players · ${played} of ${total} matches played</div>
            <h1>Tournament bracket</h1>
            <p class="bk-lede">${champ == null ? 'Click a player to mark them the winner of their match.' : `<strong>${esc(b.names[champ])}</strong> wins the tournament!`}</p>
          </div>
          <div class="bk-tools">
            <button type="button" class="btn" data-bk="undo" ${played ? '' : 'disabled'}>↶ Undo last result</button>
            <button type="button" class="btn" data-bk="reshuffle">🎲 Reshuffle</button>
            <button type="button" class="btn danger" data-bk="new">New bracket</button>
          </div>
        </section>
        ${champ != null ? `<section class="bk-champion"><span class="bk-trophy" aria-hidden="true">🏆</span><div><div class="bk-kicker">Champion</div><div class="bk-champ-name">${esc(b.names[champ])}</div></div></section>` : ''}
        <section class="bk-scroll">
          <div class="bk-board" style="width:${width}px;height:${height}px">
            <svg class="bk-lines" width="${width}" height="${height}" aria-hidden="true">${lines}</svg>
            ${labels}${slots}
          </div>
        </section>
      </div>`;
  }

  /* ---------------- actions ---------------- */
  async function confirmBox(title, text, confirmText) {
    // The app's themed SweetAlert confirm, when it's there.
    if (window.__app && window.__app.confirmModal) return window.__app.confirmModal(title, text, confirmText);
    if (window.Swal && window.Swal.fire) {
      const res = await window.Swal.fire({ title, text, icon: 'warning', showCancelButton: true, confirmButtonText: confirmText, cancelButtonText: 'Cancel', reverseButtons: true });
      return !!res.isConfirmed;
    }
    return window.confirm(title + '\n\n' + text);
  }

  function readNames() {
    $$('[data-bk-name]').forEach((inp) => { setup.names[+inp.dataset.bkName] = inp.value; });
  }
  function $$(sel) { return Array.from(document.querySelectorAll(sel)); }

  function setCount(n) {
    readNames();
    setup.count = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.round(n) || MIN_PLAYERS));
    save();
    render();
  }

  function finalNames() {
    readNames();
    const out = [];
    for (let i = 0; i < setup.count; i++) out.push((setup.names[i] || '').trim() || 'Player ' + (i + 1));
    return out;
  }

  // Mark a winner: grey out the loser, slide a copy of the winner's chip along the bracket line,
  // then drop them into their next match.
  function markWinner(r, m, side) {
    if (busy || !bracket) return;
    const mt = bracket.rounds[r][m];
    if (mt.w != null) return;
    const board = document.querySelector('#view-bracket .bk-board');
    const src = board && board.querySelector(`[data-bk-win="${r},${m},${side}"]`);
    const commit = () => {
      setWinner(bracket, r, m, side);
      bracket.history.push([r, m]);
      save();
      busy = false;
      render();
      const winner = side ? mt.b : mt.a;
      const loser = side ? mt.a : mt.b;
      window.dispatchEvent(new CustomEvent('bracket-result', { detail: { round: r, match: m, winner: bracket.names[winner], loser: bracket.names[loser], champion: r === bracket.rounds.length - 1 } }));
    };
    if (!src || reduceMotion() || !src.animate) { commit(); return; }

    busy = true;
    board.classList.add('animating');
    const loserEl = board.querySelector(`[data-bk-win="${r},${m},${side ? 0 : 1}"]`);
    if (loserEl) loserEl.classList.add('out');
    src.classList.add('won');

    const pts = pathPoints(bracket, r, m, side);
    // light the line as the chip travels it
    const svg = board.querySelector('.bk-lines');
    const trail = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    trail.setAttribute('class', 'bk-line lit');
    trail.setAttribute('d', pathD(pts));
    svg.appendChild(trail);
    const len = trail.getTotalLength();
    trail.style.strokeDasharray = len;

    const ghost = src.cloneNode(true);
    ghost.removeAttribute('data-bk-win');
    ghost.classList.add('bk-ghost');
    ghost.classList.remove('playable');
    board.appendChild(ghost);

    // the chip's left edge starts at the slot's left; it follows the line's turns and ends
    // with its left edge on the next column's left edge
    const sx = pts[0][0];
    const sy = pts[0][1];
    const moves = pts.map((p, i) => [i === pts.length - 1 ? colX(r + 1) - colX(r) : p[0] - sx, p[1] - sy]);
    let total = 0;
    const dist = moves.map((mv, i) => (total += i ? Math.abs(mv[0] - moves[i - 1][0]) + Math.abs(mv[1] - moves[i - 1][1]) : 0));
    const frames = moves.map((mv, i) => ({ transform: `translate(${mv[0]}px, ${mv[1]}px)`, offset: total ? dist[i] / total : i / (moves.length - 1) }));
    const duration = 650 + Math.min(900, total * 1.1);
    const opts = { duration, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' };
    trail.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], opts);
    const anim = ghost.animate(frames, opts);
    anim.onfinish = commit;
    anim.oncancel = commit;
  }

  function undo() {
    if (busy || !bracket || !bracket.history.length) return;
    const [r, m] = bracket.history.pop();
    bracket.rounds[r][m].w = null;
    const next = bracket.rounds[r + 1];
    if (next) next[m >> 1][m & 1 ? 'b' : 'a'] = null;
    save();
    render();
  }

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('#view-bracket')) return;
    const win = e.target.closest('[data-bk-win]');
    if (win) { const [r, m, s] = win.dataset.bkWin.split(',').map(Number); markWinner(r, m, s); return; }
    const btn = e.target.closest('[data-bk]');
    if (!btn || busy) return;
    const act = btn.dataset.bk;
    if (act === 'count-down') setCount(setup.count - 1);
    else if (act === 'count-up') setCount(setup.count + 1);
    else if (act === 'use-profiles') {
      const names = profileNames().slice(0, MAX_PLAYERS);
      setup.count = Math.max(MIN_PLAYERS, names.length);
      setup.names = names;
      save(); render();
    } else if (act === 'create') {
      bracket = build(finalNames());
      save(); render();
    } else if (act === 'undo') undo();
    else if (act === 'reshuffle') {
      if (bracket.history.length && !(await confirmBox('Reshuffle the bracket?', 'Every result so far is cleared and the players are drawn again at random.', 'Reshuffle'))) return;
      bracket = build(bracket.names);
      save(); render();
    } else if (act === 'new') {
      if (!(await confirmBox('Start a new bracket?', 'This bracket and its results are cleared. The player names are kept so you can edit them.', 'New bracket'))) return;
      setup.names = bracket.names.slice();
      setup.count = bracket.names.length;
      bracket = null;
      save(); render();
    }
  });

  document.addEventListener('change', (e) => {
    const c = e.target.closest && e.target.closest('#view-bracket [data-bk-count]');
    if (c) setCount(+c.value);
  });
  document.addEventListener('input', (e) => {
    const n = e.target.closest && e.target.closest('#view-bracket [data-bk-name]');
    if (n) { setup.names[+n.dataset.bkName] = n.value; save(); }
  });
  document.addEventListener('keydown', (e) => {
    const n = e.target.closest && e.target.closest('#view-bracket [data-bk-name]');
    if (n && e.key === 'Enter') { e.preventDefault(); bracket = build(finalNames()); save(); render(); }
  });

  // Profiles can change while the tab is hidden; refresh the "Use profile names" count on open.
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('#tabs button[data-tab="bracket"]');
    if (tab && !busy) render();
  });

  load();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
