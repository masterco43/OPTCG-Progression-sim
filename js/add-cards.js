/* Add cards by hand: search any card and add (or remove) copies in the active profile's pool.
   Self-contained: talks to the app only through window.__app. */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;
  const MAX_RESULTS = 60;

  const st = { q: '', set: '', rarity: '', mode: 'search', paste: '', limit: MAX_RESULTS };

  // Rarity filter. SP and TR match the card's special print; ALT matches cards with an alt-art (parallel) print.
  const RARITIES = [
    { key: 'L', label: 'Leader (L)' },
    { key: 'C', label: 'Common (C)' },
    { key: 'UC', label: 'Uncommon (UC)' },
    { key: 'R', label: 'Rare (R)' },
    { key: 'SR', label: 'Super Rare (SR)' },
    { key: 'SEC', label: 'Secret Rare (SEC)' },
    { key: 'P', label: 'Promo (P)' },
    { key: 'SP', label: 'SP card (SP)' },
    { key: 'TR', label: 'Treasure Rare (TR)' },
    { key: 'ALT', label: 'Alt art (parallel)' },
  ];
  function altVariants(card) {
    return card.variants.filter((v) => !(v.key === card.specialKey && card.specialRarity));
  }
  function matchesRarity(card, r) {
    if (!r) return true;
    if (r === 'SP' || r === 'TR') return card.specialRarity === r;
    if (r === 'ALT') return altVariants(card).length > 0;
    return card.rarity === r;
  }
  // The print to preselect in a result row, so picking SP / TR / Alt art lines up with what gets added.
  function preferredPrint(card) {
    if ((st.rarity === 'SP' || st.rarity === 'TR') && card.specialRarity === st.rarity) return card.specialKey;
    if (st.rarity === 'ALT') { const a = altVariants(card)[0]; return a ? a.key : ''; }
    return '';
  }

  function printOptions(card) {
    const opts = [{ key: '', label: 'Regular print' }];
    for (const v of card.variants) {
      const special = v.key === card.specialKey && card.specialRarity ? card.specialRarity : v.special;
      opts.push({ key: v.key, label: (special || 'Alt art') + ' (' + v.key + ')' });
    }
    return opts;
  }

  function ownedOf(id, variant) {
    return A().profile().collection[Store.printKey(id, variant)] || 0;
  }
  function ownedTotal(id) {
    return Store.ownedById(A().profile())[id] || 0;
  }

  // Change the count of one print. Returns the new count.
  function adjust(id, variant, delta) {
    const app = A();
    const coll = app.profile().collection;
    const k = Store.printKey(id, variant);
    const n = Math.max(0, (coll[k] || 0) + delta);
    if (n) coll[k] = n; else delete coll[k];
    app.persist();
    return n;
  }

  function search() {
    const DB = A().DB;
    const q = st.q.trim().toLowerCase();
    if (!q && !st.set && !st.rarity) return [];
    const ids = st.set ? DB.sets[st.set].ids : Object.keys(DB.cards);
    const exact = [], starts = [], rest = [];
    for (const id of ids) {
      const c = DB.cards[id];
      if (!matchesRarity(c, st.rarity)) continue;
      if (!q) { rest.push(id); continue; }
      const idl = id.toLowerCase(), nm = c.name.toLowerCase();
      if (idl === q || nm === q) exact.push(id);
      else if (idl.startsWith(q) || nm.startsWith(q)) starts.push(id);
      else if (idl.includes(q) || nm.includes(q) || c.traits.join(' ').toLowerCase().includes(q)) rest.push(id);
    }
    const byId = (a, b) => a.localeCompare(b);
    return exact.sort(byId).concat(starts.sort(byId), rest.sort(byId));
  }

  function row(id) {
    const app = A();
    const c = app.DB.cards[id];
    const opts = printOptions(c);
    const pick = preferredPrint(c);
    const total = ownedTotal(id);
    return `<div class="ac-row" data-id="${esc(id)}">
      <div class="tile ac-thumb" data-action="show-card" data-id="${esc(id)}">${app.cardFace(c)}</div>
      <div class="ac-info">
        <div class="ac-name">${esc(c.name)}</div>
        <div class="muted small">${esc(c.id)} · ${esc(c.type.charAt(0) + c.type.slice(1).toLowerCase())} · ${esc(c.rarity)}${c.specialRarity ? ' / ' + esc(c.specialRarity) : ''} · ${esc(c.colors.join('/'))}</div>
        <div class="small ac-owned">${total ? `Owned: <b>${total}</b>` : '<span class="muted">Not owned</span>'}</div>
      </div>
      <div class="ac-ctl">
        ${opts.length > 1 ? `<select class="ac-print" aria-label="Print">${opts.map((o) => `<option value="${esc(o.key)}" ${o.key === pick ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>` : '<input type="hidden" class="ac-print" value="">'}
        <input class="ac-qty" type="number" min="1" max="99" value="1" aria-label="Copies">
        <button class="btn small primary" data-ac="add">Add</button>
        <button class="btn small" data-ac="remove" title="Remove copies of this print" ${total ? '' : 'disabled'}>Remove</button>
      </div>
    </div>`;
  }

  function renderResults() {
    const box = $('#acResults');
    if (!box) return;
    const ids = search();
    if (!st.q.trim() && !st.set && !st.rarity) { box.innerHTML = '<p class="muted ac-hint">Type a card name, card number (like OP01-016) or type, or pick a set or rarity.</p>'; return; }
    if (!ids.length) { box.innerHTML = '<p class="muted ac-hint">No cards match.</p>'; return; }
    box.innerHTML = ids.slice(0, st.limit).map(row).join('') +
      (ids.length > st.limit ? `<div class="more"><button class="btn small" data-ac="more">Show more (${ids.length - st.limit} left)</button></div>` : '');
  }

  function open() {
    const app = A();
    const sets = CardDB.sortedSets(app.DB);
    app.openModal(`
      <button class="close" data-action="close-modal" aria-label="Close">×</button>
      <h3>Add cards to ${esc(app.profile().name)}'s pool</h3>
      <div class="ac-modes">
        <button class="chip ${st.mode === 'search' ? 'on ac-on' : ''}" data-ac="mode" data-mode="search">Search</button>
        <button class="chip ${st.mode === 'paste' ? 'on ac-on' : ''}" data-ac="mode" data-mode="paste">Paste a list</button>
      </div>
      ${st.mode === 'search' ? `
        <div class="ac-filters">
          <input type="search" id="acQ" placeholder="Search name, number or type" value="${esc(st.q)}" autocomplete="off">
          <select id="acSet"><option value="">All sets</option>${sets.map((s) => `<option value="${esc(s.code)}" ${s.code === st.set ? 'selected' : ''}>${esc(s.label)} · ${esc(s.name)}</option>`).join('')}</select>
          <select id="acRarity" aria-label="Rarity"><option value="">All rarities</option>${RARITIES.map((r) => `<option value="${r.key}" ${r.key === st.rarity ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
        </div>
        <div id="acResults" class="ac-results"></div>`
      : `
        <p class="muted small">One card per line, like <code>4x OP01-016</code> or <code>OP01-016</code>. Adds the regular print. Decklists copied from the Deckbuilder work too.</p>
        <textarea id="acPaste" class="code" rows="10" placeholder="4x OP01-016&#10;2x ST01-012">${esc(st.paste)}</textarea>
        <div class="row end"><button class="btn primary" data-ac="paste-add">Add these cards</button></div>`}
    `, 'wide ac-modal');
    if (st.mode === 'search') { renderResults(); const q = $('#acQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    else $('#acPaste').focus();
  }

  function parseList(text) {
    const DB = A().DB;
    const out = {}, unknown = [];
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*(?:(\d+)\s*x?\s*)?([A-Z]{1,3}\d{0,2}-\d{3})\b/i.exec(line);
      if (!m) { if (line.trim()) unknown.push(line.trim()); continue; }
      const id = m[2].toUpperCase();
      if (!DB.cards[id]) { unknown.push(id); continue; }
      out[id] = (out[id] || 0) + (m[1] ? parseInt(m[1], 10) : 1);
    }
    return { cards: out, unknown };
  }

  function refreshBehind() {
    const app = A();
    if (app.ui.tab === 'pool' || app.ui.tab === 'decks') app.render();
  }

  function updateRow(rowEl) {
    const id = rowEl.dataset.id;
    const total = ownedTotal(id);
    $('.ac-owned', rowEl).innerHTML = total ? `Owned: <b>${total}</b>` : '<span class="muted">Not owned</span>';
    $('[data-ac="remove"]', rowEl).disabled = !total;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ac]');
    if (!b) return;
    const app = A();
    const act = b.dataset.ac;
    if (act === 'open') { st.limit = MAX_RESULTS; open(); return; }
    if (act === 'mode') { st.mode = b.dataset.mode; open(); return; }
    if (act === 'more') { st.limit += MAX_RESULTS; renderResults(); return; }
    if (act === 'add' || act === 'remove') {
      const r = b.closest('.ac-row');
      const id = r.dataset.id;
      const variant = $('.ac-print', r).value;
      const qty = Math.max(1, Math.min(99, parseInt($('.ac-qty', r).value, 10) || 1));
      const c = app.DB.cards[id];
      const label = variant ? ' ' + variant : '';
      if (act === 'add') {
        adjust(id, variant, qty);
        app.toast(`Added ${qty}× ${c.name} (${id}${label}).`);
      } else {
        const have = ownedOf(id, variant);
        if (!have) { app.toast(`You don't own that print of ${c.name}.`); return; }
        const n = Math.min(have, qty);
        adjust(id, variant, -n);
        app.toast(`Removed ${n}× ${c.name} (${id}${label}).`);
      }
      updateRow(r);
      refreshBehind();
      return;
    }
    if (act === 'paste-add') {
      st.paste = $('#acPaste').value;
      const { cards, unknown } = parseList(st.paste);
      const ids = Object.keys(cards);
      if (!ids.length) { app.toast('No card numbers found in that list.', 4000); return; }
      let total = 0;
      for (const id of ids) { adjust(id, '', cards[id]); total += cards[id]; }
      st.paste = '';
      app.closeModal();
      refreshBehind();
      app.toast(`Added ${total} cards (${ids.length} different).` + (unknown.length ? ` Skipped ${unknown.length} line${unknown.length > 1 ? 's' : ''} it couldn't read: ${unknown.slice(0, 3).join(', ')}${unknown.length > 3 ? '…' : ''}` : ''), unknown.length ? 7000 : 3000);
      return;
    }
    // Card detail controls
    if (act === 'detail-add' || act === 'detail-remove') {
      const id = b.dataset.id;
      const sel = $('#acDetailPrint');
      const variant = sel ? sel.value : '';
      adjust(id, variant, act === 'detail-add' ? 1 : -1);
      refreshBehind();
      app.showCard(id, variant);
    }
  });

  let t = null;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'acQ') {
      st.q = e.target.value; st.limit = MAX_RESULTS;
      clearTimeout(t); t = setTimeout(renderResults, 150);
    } else if (e.target.id === 'acPaste') st.paste = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'acSet') { st.set = e.target.value; st.limit = MAX_RESULTS; renderResults(); }
    else if (e.target.id === 'acRarity') { st.rarity = e.target.value; st.limit = MAX_RESULTS; renderResults(); }
  });
  document.addEventListener('keydown', (e) => {
    // Enter in the quantity box adds
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('ac-qty')) {
      const btn = $('[data-ac="add"]', e.target.closest('.ac-row'));
      if (btn) btn.click();
    }
  });

  // Small "add / remove one" block for the card detail window.
  function detailControls(card, variant) {
    const opts = printOptions(card);
    return `<div class="ac-detail">
      ${opts.length > 1 ? `<select id="acDetailPrint" aria-label="Print">${opts.map((o) => `<option value="${esc(o.key)}" ${o.key === (variant || '') ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>` : ''}
      <button class="btn small primary" data-ac="detail-add" data-id="${esc(card.id)}">+ Add 1</button>
      <button class="btn small" data-ac="detail-remove" data-id="${esc(card.id)}" ${ownedOf(card.id, variant || '') ? '' : 'disabled'}>− Remove 1</button>
    </div>`;
  }
  document.addEventListener('change', (e) => {
    if (e.target.id === 'acDetailPrint') {
      const r = e.target.closest('.ac-detail');
      const id = $('[data-ac="detail-add"]', r).dataset.id;
      A().showCard(id, e.target.value);
    }
  });

  window.AddCards = { open, detailControls, parseList, adjust, search, state: st };
})();
