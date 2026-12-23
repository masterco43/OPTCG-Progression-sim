/* Progression Pack Simulator: Home tab, the progression series.
   Each profile runs its own series: the set it is on, its reroll tickets and a win/loss
   record for every set. Reroll tickets are the same ones the prize wheel gives out
   (profile.tickets.reroll); the Reroll button on Open packs spends one while a series runs. */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;

  // English release order. Sets not listed here (newer releases) are added at the end
  // in card-number order. Change this list to change the order the series follows.
  const RELEASE_ORDER = [
    'OP01', 'OP02', 'OP03', 'OP04', 'OP05', 'OP06', 'EB01', 'OP07', 'OP08', 'PRB01',
    'OP09', 'OP10', 'EB02', 'OP11', 'OP12', 'PRB02', 'OP13', 'EB03', 'OP14', 'EB04',
    'OP15', 'OP16', 'EB05', 'OP17', 'OP18',
  ];
  const DEFAULT_TICKETS = 3;
  const MAX_TICKETS = 99;
  const BAN_STREAK = 3; // sets lost in a row that earn a free ban ticket (Rules, section 3)

  let startForm = { tickets: DEFAULT_TICKETS, set: '' };

  function setOrder() {
    const DB = A().DB;
    const openable = CardDB.sortedSets(DB, (s) => s.openable);
    const known = RELEASE_ORDER.filter((c) => DB.sets[c] && DB.sets[c].openable);
    const rest = openable.filter((s) => known.indexOf(s.code) === -1).reverse().map((s) => s.code);
    return known.concat(rest);
  }

  /* ---------------- saved data (per profile) ---------------- */
  function normalize(p) {
    p.tickets = Object.assign({ copy: 0, ban: 0, unban: 0, reroll: 0 }, p.tickets || {});
    const s = p.series && typeof p.series === 'object' ? p.series : {};
    p.series = {
      active: !!s.active,
      set: s.set || '',
      startTickets: s.startTickets != null ? s.startTickets : DEFAULT_TICKETS,
      started: s.started || 0,
      results: Array.isArray(s.results) ? s.results : [], // [{ t, set, r: 'W' | 'L' }]
      banOffers: s.banOffers && typeof s.banOffers === 'object' ? s.banOffers : {}, // set code -> 'applied' | 'skipped' (js/banlist-history.js)
      banTickets: s.banTickets || 0, // free ban tickets already given for lost sets, so going back a set can't give one twice
      banBase: s.banBase || '', // first set: its Review also covers the list as it was at release
    };
    return p;
  }

  function active(p) { return !!(p && p.series && p.series.active); }

  function recordFor(series, setCode) {
    const out = { w: 0, l: 0 };
    for (const x of series.results) if (!setCode || x.set === setCode) { if (x.r === 'W') out.w++; else out.l++; }
    return out;
  }

  // A finished set is lost when it has more losses than wins (the red X on the series road).
  function setLost(rec) { return rec.l > rec.w; }

  // Sets lost in a row, counted over the finished sets (everything before the current one).
  // Every BAN_STREAK of them earns a free ban ticket and the count starts again. A won or tied
  // set also restarts it; a set with no results is skipped.
  function banProgress(series, order) {
    const out = { streak: 0, earned: 0, justEarned: false };
    for (const c of order.slice(0, Math.max(0, order.indexOf(series.set)))) {
      const r = recordFor(series, c);
      if (!r.w && !r.l) continue;
      out.streak = setLost(r) ? out.streak + 1 : 0;
      out.justEarned = out.streak === BAN_STREAK;
      if (out.justEarned) { out.earned++; out.streak = 0; }
    }
    return out;
  }

  // Add the free ban tickets the profile has earned but not been given yet. Returns how many.
  function giveBanTickets(p, order) {
    const n = Math.max(0, banProgress(p.series, order).earned - p.series.banTickets);
    p.series.banTickets += n;
    p.tickets.ban += n;
    return n;
  }

  /* ---------------- hooks used by app.js ---------------- */
  // True while the Reroll button on Open packs should spend a ticket.
  function rerollCosts(p) { return active(normalize(p)); }
  function spendReroll(p) {
    normalize(p);
    if (!active(p)) return true;
    if (p.tickets.reroll < 1) return false;
    p.tickets.reroll -= 1;
    return true;
  }
  function currentSet(p) { return active(normalize(p)) ? p.series.set : ''; }

  /* ---------------- render ---------------- */
  function packArt(set, cls) {
    const src = Art.packSources(set);
    return `<div class="pack-art kind-${esc(set.kind)}${src.length ? ' has-img' : ''} ${cls || ''}" aria-hidden="true">${Art.img(src, 'pack-img', '')}<span>${esc(set.label)}</span></div>`;
  }

  function renderStart(el, p, order) {
    const DB = A().DB;
    if (!startForm.set || order.indexOf(startForm.set) === -1) startForm.set = order[0] || '';
    el.innerHTML = `
      <div class="sr-page">
        <section class="sr-start">
          <div class="sr-start-copy">
            <div class="eyebrow">One Piece TCG progression series</div>
            <h1>Start a progression series</h1>
            <p class="muted">Work through the sets in release order with <b>${esc(p.name)}</b>. Open a box for each set, keep or reroll your pulls, then play your matches and record who won. Move to the next set when everyone is done.</p>
            <form id="srStartForm" class="sr-start-form" autocomplete="off">
              <label class="sr-field">
                <span>Reroll tickets to start with</span>
                <input type="number" id="srTickets" min="0" max="${MAX_TICKETS}" step="1" value="${esc(startForm.tickets)}" inputmode="numeric" required>
                <small class="muted">Each Reroll on Open packs uses one. The Rules suggest ${DEFAULT_TICKETS}.</small>
              </label>
              <label class="sr-field">
                <span>First set</span>
                <select id="srFirstSet">${order.map((c) => `<option value="${esc(c)}" ${c === startForm.set ? 'selected' : ''}>${esc(DB.sets[c].label)} · ${esc(DB.sets[c].name)}</option>`).join('')}</select>
                <small class="muted">Most series start at OP-01.</small>
              </label>
              <div class="sr-start-actions"><button class="btn primary" type="submit">⚓ Start the series</button></div>
            </form>
          </div>
          <div class="sr-start-art">${order.slice(0, 3).map((c) => packArt(DB.sets[c], 'sr-fan')).join('')}</div>
        </section>
        ${window.AvailableSets ? AvailableSets.panel(startForm.set, order, { preview: true }) : ''}
      </div>`;
  }

  function render() {
    const el = $('#view-home');
    if (!el || !A() || !A().DB) return;
    const DB = A().DB;
    const p = normalize(A().profile());
    const order = setOrder();
    if (!active(p)) return renderStart(el, p, order);

    const s = p.series;
    if (order.indexOf(s.set) === -1) s.set = order[0];
    const idx = order.indexOf(s.set);
    const set = DB.sets[s.set];
    const next = DB.sets[order[idx + 1]];
    const rec = recordFor(s, s.set);
    const total = recordFor(s);
    const ban = banProgress(s, order);
    const owned = Store.ownedById(p);
    const have = set.ids.filter((id) => owned[id]).length;
    const opened = p.stats.bySet[s.set] || 0;
    const box = CardDB.PACK_RULES.packsPerBox;
    const visited = order.slice(0, idx + 1);
    const recent = s.results.filter((x) => x.set === s.set).slice(-12);

    el.innerHTML = `
      <div class="sr-page">
        <div class="sr-head">
          <div><div class="eyebrow">${esc(p.name)}'s progression series</div><h1>Home</h1></div>
          <div class="sr-step">Set <b>${idx + 1}</b> of ${order.length}</div>
        </div>

        <section class="sr-hero">
          ${packArt(set, 'sr-hero-art')}
          <div class="sr-hero-info">
            <div class="eyebrow">Current set · ${esc(DB.KIND_LABEL[set.kind])}</div>
            <h2>${esc(set.label)} ${esc(set.name)}</h2>
            <div class="sr-box-progress">
              <div class="progress"><div style="width:${Math.min(100, opened / box * 100).toFixed(1)}%"></div></div>
              <span class="muted small">${opened} of ${box} packs opened · ${have} of ${set.ids.length} cards collected</span>
            </div>
            <div class="sr-hero-actions">
              <button class="btn primary" data-sr="open-set">📦 Open this set's packs</button>
              ${next
                ? `<button class="btn sr-next" data-sr="next">Next set: ${esc(next.label)} →</button>`
                : `<span class="sr-final">🏁 Final set of the series</span>`}
            </div>
            ${banLine(p, s.set)}
            <div class="sr-next-line muted small">${next ? `Up next: <b>${esc(next.label)} ${esc(next.name)}</b>` : 'There are no more sets after this one.'}${idx > 0 ? ` · <button class="linkish" data-sr="prev">Go back to ${esc(DB.sets[order[idx - 1]].label)}</button>` : ''}</div>
          </div>
        </section>

        <div class="sr-grid">
          <section class="sr-panel sr-tickets">
            <div class="sr-panel-head"><h2>Reroll tickets</h2><span class="muted small">Started with ${esc(s.startTickets)}</span></div>
            <div class="sr-ticket-row">
              <button class="btn small sr-round" data-sr="ticket" data-d="-1" aria-label="Remove a ticket" ${p.tickets.reroll > 0 ? '' : 'disabled'}>−</button>
              <div class="sr-ticket-count ${p.tickets.reroll ? '' : 'empty'}" aria-live="polite"><span>🎟️</span><b id="srTicketCount">${p.tickets.reroll}</b></div>
              <button class="btn small sr-round" data-sr="ticket" data-d="1" aria-label="Add a ticket">+</button>
            </div>
            <p class="muted small">Each <b>Reroll</b> on Open packs uses one ticket. Reroll tickets won on the prize wheel land here too.</p>
          </section>

          <section class="sr-panel sr-record">
            <div class="sr-panel-head"><h2>${esc(set.label)} record</h2><span class="muted small">Best of 3 matches</span></div>
            <div class="sr-score">
              <div class="sr-score-box win"><b>${rec.w}</b><span>Wins</span></div>
              <div class="sr-score-dash">–</div>
              <div class="sr-score-box loss"><b>${rec.l}</b><span>Losses</span></div>
            </div>
            <div class="sr-score-actions">
              <button class="btn sr-win" data-sr="result" data-r="W">＋ Win</button>
              <button class="btn sr-loss" data-sr="result" data-r="L">＋ Loss</button>
              <button class="btn small" data-sr="undo" ${s.results.length ? '' : 'disabled'}>Undo last</button>
            </div>
            ${recent.length ? `<div class="sr-pips" aria-label="Results this set">${recent.map((x) => `<span class="sr-pip ${x.r === 'W' ? 'win' : 'loss'}">${x.r}</span>`).join('')}</div>` : ''}
            ${ban.justEarned
              ? `<div class="sr-streak hot">⛔ ${BAN_STREAK} sets lost in a row: you got a free ban ticket. Use it on the Prize wheel page.</div>`
              : ban.streak > 0 ? `<div class="sr-streak">${ban.streak} set${ban.streak > 1 ? 's' : ''} lost in a row. At ${BAN_STREAK} you get a free ban ticket.</div>` : ''}
          </section>
        </div>

        ${window.AvailableSets ? AvailableSets.panel(s.set, order) : ''}

        <section class="sr-panel">
          <div class="sr-panel-head"><h2>Series record</h2><span class="sr-total"><b class="w">${total.w}W</b> – <b class="l">${total.l}L</b></span></div>
          <div class="sr-road" role="list">
            ${order.map((c, i) => {
              const st = i < idx ? 'done' : i === idx ? 'now' : 'todo';
              const r = recordFor(s, c);
              const played = r.w + r.l;
              const lost = st === 'done' && setLost(r); // more losses than wins: red X instead of the green check
              return `<div class="sr-stop ${st}${lost ? ' lost' : ''}" role="listitem" title="${esc(DB.sets[c].label)} ${esc(DB.sets[c].name)}${lost ? ' (lost)' : ''}">
                <span class="sr-stop-dot">${st === 'done' ? (lost ? '✕' : '✓') : i + 1}</span>
                <span class="sr-stop-code">${esc(DB.sets[c].label)}</span>
                <span class="sr-stop-rec">${st === 'todo' ? '' : played ? `${r.w}–${r.l}` : '0–0'}</span>
              </div>`;
            }).join('')}
          </div>
          <table class="sr-table">
            <thead><tr><th>Set</th><th>Wins</th><th>Losses</th><th>Packs opened</th></tr></thead>
            <tbody>${visited.slice().reverse().map((c) => {
              const r = recordFor(s, c);
              return `<tr class="${c === s.set ? 'now' : ''}"><td><b>${esc(DB.sets[c].label)}</b> <span class="muted">${esc(DB.sets[c].name)}</span></td><td>${r.w}</td><td>${r.l}</td><td>${p.stats.bySet[c] || 0}</td></tr>`;
            }).join('')}</tbody>
          </table>
        </section>

        <div class="sr-foot">
          <span class="muted small">Started ${s.started ? new Date(s.started).toLocaleDateString() : ''}. Ending the series keeps your cards, decks and tickets.</span>
          <button class="btn small danger" data-sr="end">End series</button>
        </div>
      </div>`;
  }

  // Official ban list updates made while this set was the newest one (js/banlist-history.js).
  function banLine(p, code) {
    if (!window.BanHistory) return '';
    const b = BanHistory.summary(p, code);
    if (!b.count && !b.base) return '';
    const state = b.status === 'applied' ? 'Applied' : b.status === 'skipped' ? 'Skipped' : 'Not reviewed yet';
    const what = b.count
      ? `Official ban list update${b.dates.length > 1 ? 's' : ''} during this set: <b>${esc(b.dates.join(', '))}</b> · ${b.count} change${b.count === 1 ? '' : 's'}${b.base ? ` · plus the list at release (${b.base})` : ''}`
      : `Official ban list as it was at this set's release · ${b.base} change${b.base === 1 ? '' : 's'}`;
    return `<div class="sr-banline ${b.status || 'new'}">
      <span>⛔ ${what} · <span class="sr-ban-state">${state}</span></span>
      <button class="linkish" data-sr="banlist" title="See and change which ban list updates apply">Review / change</button>
    </div>`;
  }

  /* ---------------- actions ---------------- */
  // Confirmations use the app's SweetAlert dialog (plain text: tags in body are dropped).
  function confirmBox(title, body, okLabel, onOk, danger) {
    const text = String(body).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    A().confirmModal(title, text, okLabel, onOk, { tone: danger ? 'danger' : 'primary' });
  }

  function save() { A().persist(); A().render(); }

  function goTo(p, code) {
    p.series.set = code;
    A().ui.packSet = code;
    save();
  }

  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'srStartForm') return;
    e.preventDefault();
    const raw = Math.floor(Number($('#srTickets').value));
    if (!Number.isFinite(raw) || raw < 0) { A().toast('Enter a number of reroll tickets (0 or more).'); return; }
    const n = Math.min(raw, MAX_TICKETS);
    const p = normalize(A().profile());
    const first = $('#srFirstSet').value;
    p.series = { active: true, set: first, startTickets: n, started: Date.now(), results: [], banOffers: {}, banBase: first };
    p.tickets.reroll = n;
    startForm = { tickets: DEFAULT_TICKETS, set: '' };
    A().ui.packSet = first;
    save();
    A().toast(`Series started with ${n} reroll ticket${n === 1 ? '' : 's'}.`);
    // Offer the official list as it was when the first set came out, plus that set's updates.
    if (window.BanHistory) BanHistory.offer(p, first, true);
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'srTickets') startForm.tickets = e.target.value;
    if (e.target.id === 'srFirstSet') startForm.set = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'srFirstSet') return;
    startForm.set = e.target.value;
    // Refresh the "Available sets" preview for the new first set (js/available-sets.js).
    const box = $('#avPanel');
    if (box && window.AvailableSets) box.outerHTML = AvailableSets.panel(startForm.set, setOrder(), { preview: true });
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-sr]');
    if (!a || a.disabled) return;
    const p = normalize(A().profile());
    const DB = A().DB;
    const order = setOrder();
    const idx = order.indexOf(p.series.set);
    switch (a.dataset.sr) {
      case 'open-set': {
        A().ui.packSet = p.series.set;
        const tab = document.querySelector('#tabs button[data-tab="packs"]');
        if (tab) tab.click();
        break;
      }
      case 'next': {
        const nx = order[idx + 1];
        if (!nx) return;
        const opened = p.stats.bySet[p.series.set] || 0;
        const box = CardDB.PACK_RULES.packsPerBox;
        const warn = opened < box ? ` You've opened ${opened} of ${box} packs from ${esc(DB.sets[p.series.set].label)}.` : '';
        confirmBox('Move to the next set?', `The series moves on to <b>${esc(DB.sets[nx].label)} ${esc(DB.sets[nx].name)}</b>.${warn} Your record for ${esc(DB.sets[p.series.set].label)} is kept.`, 'Next set', () => {
          p.series.set = nx;
          const free = giveBanTickets(p, order); // the set just finished may be the third lost in a row
          goTo(p, nx);
          A().toast(`Now on ${DB.sets[nx].label} ${DB.sets[nx].name}.${free ? ` ${BAN_STREAK} sets lost in a row: you got ${free === 1 ? 'a free ban ticket' : `${free} free ban tickets`}.` : ''}`, free ? 5000 : undefined);
          // A new set: offer the official ban list changes made while it was the newest set (once).
          const seen = p.series.banOffers && p.series.banOffers[nx];
          if (window.BanHistory && !seen) setTimeout(() => BanHistory.offer(p, nx, false), 350);
        });
        break;
      }
      case 'prev': {
        const pv = order[idx - 1];
        if (!pv) return;
        confirmBox('Go back a set?', `The series goes back to <b>${esc(DB.sets[pv].label)} ${esc(DB.sets[pv].name)}</b>. Records for every set are kept.`, 'Go back', () => goTo(p, pv));
        break;
      }
      case 'banlist': {
        if (window.BanHistory) BanHistory.offer(p, p.series.set, p.series.banBase === p.series.set, true);
        break;
      }
      case 'ticket': {
        const d = Number(a.dataset.d);
        p.tickets.reroll = Math.max(0, Math.min(MAX_TICKETS, p.tickets.reroll + d));
        save();
        break;
      }
      case 'result': {
        p.series.results.push({ t: Date.now(), set: p.series.set, r: a.dataset.r === 'W' ? 'W' : 'L' });
        save();
        break;
      }
      case 'undo': {
        const last = p.series.results.pop();
        if (!last) return;
        save();
        A().toast(`Removed a ${last.r === 'W' ? 'win' : 'loss'} from ${DB.sets[last.set] ? DB.sets[last.set].label : last.set}.`);
        break;
      }
      case 'end': {
        confirmBox('End the series?', `${esc(p.name)}'s series and its win/loss record are cleared. Cards, decks and tickets stay.`, 'End series', () => {
          p.series = { active: false, set: '', startTickets: DEFAULT_TICKETS, started: 0, results: [], banOffers: {} };
          save();
        }, true);
        break;
      }
    }
  });

  window.Series = { render, normalize, rerollCosts, spendReroll, currentSet, setOrder, RELEASE_ORDER };
})();
