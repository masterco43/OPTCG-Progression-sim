/* Progression Pack Simulator: "View set" on Open packs.
   A modal that lists every card in the chosen set, grouped by rarity the same way packs are filled
   (CardDB.openPack): Leaders, Commons, Uncommons, Rares, Super Rares, Secret Rares, then the alt-art
   parallels, SP and Treasure Rare prints. Clicking a card opens it big with its stats and effect text
   (same layout as the prize-wheel card preview) with Add to pool / Remove 1 / Ban buttons;
   "Back to set" returns to the list where you were. */
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;
  const $ = (sel, root) => (root || document).querySelector(sel);

  const GROUPS = [
    ['L', 'Leader'], ['C', 'Common'], ['UC', 'Uncommon'], ['R', 'Rare'], ['SR', 'Super Rare'], ['SEC', 'Secret Rare'],
    ['ALT', 'Alt art'], ['SP', 'SP'], ['TR', 'Treasure Rare'], ['P', 'Promo'],
  ];
  const TYPE_LABELS = { LEADER: 'Leader', CHARACTER: 'Character', EVENT: 'Event', STAGE: 'Stage', DON: 'DON!!' };
  const sv = { code: null, scroll: 0, preview: null };

  // { key: [{ id, variant }] } for a set, mirroring the pack buckets in carddb.js.
  function groupsFor(code) {
    const DB = A().DB;
    const set = DB.sets[code];
    const g = {};
    const push = (k, id, variant) => (g[k] = g[k] || []).push({ id, variant: variant || '' });
    if (!set) return g;
    const prints = set.prints || {};
    for (const id of set.ids) {
      const c = DB.cards[id];
      if (!c) continue;
      if (set.kind === 'starter') { push(c.rarity || 'P', id, prints[id]); continue; }
      const special = c.specialRarity && c.specialSet === code;
      if (special) push(c.specialRarity, id, c.specialKey);
      if (special && c.homeSet !== code) continue;
      push(c.rarity || 'P', id, '');
      if (['L', 'R', 'SR', 'SEC'].indexOf(c.rarity) !== -1) {
        for (const v of c.variants) if (v.key !== c.specialKey) push('ALT', id, v.key);
      }
    }
    return g;
  }

  function label(key) { const f = GROUPS.find((x) => x[0] === key); return f ? f[1] : key; }
  function order() {
    return GROUPS.map((x) => x[0]);
  }
  function badge(key, c, variant) {
    if (variant && key === 'ALT') return '<span class="rar rar-Alt">Alt</span>';
    if (variant && (key === 'SP' || key === 'TR')) return `<span class="rar rar-${key}">${key}</span>`;
    return `<span class="rar rar-${esc(c.rarity)}">${esc(c.rarity)}</span>`;
  }

  function tile(key, x) {
    const app = A();
    const c = app.DB.cards[x.id];
    const n = app.profile().collection[Store.printKey(x.id, x.variant)] || 0;
    return `<button type="button" class="tile has-foot sv-card ${n ? '' : 'sv-missing'}" data-sv="card" data-id="${esc(x.id)}" data-variant="${esc(x.variant)}" title="${esc(x.id)} ${esc(c.name)}">
      <div class="tile-art">${app.cardFace(c, { variant: x.variant })}</div>
      <div class="tile-foot"><span class="tile-name">${esc(c.name)}</span><div class="tile-tags">${badge(key, c, x.variant)}<span class="pw-why">${esc(c.id)}</span>${n ? `<span class="qty">×${n}</span>` : ''}</div></div>
    </button>`;
  }

  function open(code) {
    const app = A();
    const set = app && app.DB.sets[code];
    if (!set) return;
    if (sv.code !== code) sv.scroll = 0;
    sv.code = code;
    sv.preview = null;
    const g = groupsFor(code);
    const keys = order().filter((k) => g[k] && g[k].length).concat(Object.keys(g).filter((k) => order().indexOf(k) === -1));
    const total = keys.reduce((a, k) => a + g[k].length, 0);
    app.openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <h3>${esc(set.label)} ${esc(set.name)}</h3>
      <p class="muted small">${set.ids.length} cards${total > set.ids.length ? `, ${total} prints counting alt arts` : ''}. Click a card to read it up close. Dimmed cards aren't in this profile's pool yet.</p>
      <div class="chips sv-jump" role="navigation" aria-label="Jump to rarity">
        ${keys.map((k) => `<button type="button" class="chip" data-sv="jump" data-key="${esc(k)}">${esc(label(k))} <span class="sv-n">${g[k].length}</span></button>`).join('')}
      </div>
      <div class="sv-sections">
        ${keys.map((k) => `<section class="sv-sec" id="sv-${esc(k)}">
          <h4><span class="rar rar-${k === 'ALT' ? 'Alt' : esc(k)}">${k === 'ALT' ? 'Alt' : esc(k)}</span> ${esc(label(k))} <span class="muted small">${g[k].length}</span></h4>
          <div class="card-grid small">${g[k].map((x) => tile(k, x)).join('')}</div>
        </section>`).join('')}
      </div>`, 'wide sv-modal');
    const body = $('#modal .modal-body');
    if (body) body.scrollTop = sv.scroll;
  }

  function preview(id, variant, focus) {
    const app = A();
    const c = app.DB.cards[id];
    if (!c) return;
    const body = $('#modal .modal-body');
    if (body && !sv.preview) sv.scroll = body.scrollTop;
    sv.preview = { id, variant };
    const n = app.profile().collection[Store.printKey(id, variant)] || 0;
    const stat = (l, v) => (v == null || v === '' ? '' : `<div class="stat"><span>${l}</span><b>${esc(v)}</b></div>`);
    const rar = (r) => (r ? `<span class="rar rar-${esc(r)}">${esc(r)}</span>` : '');
    const alt = variant ? `<span class="rar rar-Alt">${variant === c.specialKey && c.specialRarity ? esc(c.specialRarity) : 'Alt art'}</span>` : '';
    const p = app.profile();
    const houseBan = Store.isHouseBanned(p, id);
    const lifted = c.banned && Store.isHouseUnbanned(p, id);
    const banned = c.banned && !lifted;
    const banNote = banned ? '<p class="warn">Banned in official play. The deckbuilder won\'t let it into a deck unless you unban it for this profile.</p>'
      : lifted ? '<p class="ok-note">Banned in official play, but you\'ve unbanned it for this profile\'s decks.</p>'
      : houseBan ? '<p class="warn">On your ban list. The deckbuilder won\'t let it into a deck.</p>' : '';
    const isBanned = banned || houseBan;
    app.openModal(`<button class="close" data-action="close-modal" aria-label="Close">×</button>
      <div class="detail pw-preview sv-preview">
        <div class="detail-img tile big">${app.cardFace(c, { variant })}</div>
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
          ${banNote}
          <p class="muted small">${n ? `You have ${n} of this print in ${esc(p.name)}'s pool.` : `Not in ${esc(p.name)}'s pool yet.`}</p>
          <div class="pw-preview-actions">
            <button class="btn primary" data-sv="add" data-id="${esc(id)}" data-variant="${esc(variant)}">+ Add to pool</button>
            ${n ? `<button class="btn" data-sv="remove" data-id="${esc(id)}" data-variant="${esc(variant)}">− Remove 1</button>` : ''}
            <button class="btn ${isBanned ? '' : 'danger'}" data-sv="ban" data-id="${esc(id)}" data-variant="${esc(variant)}">${isBanned ? '✓ Unban this card' : '⛔ Ban this card'}</button>
            <button class="btn" data-sv="back">← Back to set</button>
          </div>
        </div>
      </div>`, 'wide');
    const b = $(focus ? `[data-sv="${focus}"]` : '[data-sv="back"]') || $('[data-sv="back"]');
    if (b) b.focus();
  }

  // Add / remove one copy of this print in the current profile's pool.
  function changePool(id, variant, delta) {
    const app = A();
    const c = app.DB.cards[id];
    if (!c) return;
    const coll = app.profile().collection;
    const k = Store.printKey(id, variant);
    const n = Math.max(0, (coll[k] || 0) + delta);
    if (n) coll[k] = n; else delete coll[k];
    app.persist();
    app.render();
    preview(id, variant, delta > 0 ? 'add' : (n ? 'remove' : 'add'));
    app.toast(delta > 0 ? `Added ${c.name} to ${app.profile().name}'s pool (×${n}).` : `Removed one ${c.name}. ${n ? `×${n} left.` : 'None left.'}`);
  }

  // Ban or unban for this profile's decks, same as "Ban from my decks" in the card pool.
  function toggleBan(id, variant) {
    const app = A();
    const c = app.DB.cards[id];
    if (!c) return;
    const p = app.profile();
    const banned = (c.banned && !Store.isHouseUnbanned(p, id)) || Store.isHouseBanned(p, id);
    const on = !banned;
    Store.setCardBan(p, id, on, !!c.banned);
    const inDecks = Object.values(p.decks || {}).filter((d) => d.leader === id || (d.cards && d.cards[id])).length;
    app.persist();
    app.render();
    preview(id, variant, 'ban');
    app.toast(on ? `${c.name} banned from decks.${inDecks ? ` It's still in ${inDecks} deck${inDecks > 1 ? 's' : ''}, flagged until you remove it.` : ''}` : `${c.name} unbanned.`, 3500);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-sv]');
    if (!a || !A()) return;
    const act = a.dataset.sv;
    if (act === 'open') open(a.dataset.set || A().ui.packSet);
    else if (act === 'card') preview(a.dataset.id, a.dataset.variant || '');
    else if (act === 'back') { if (sv.code) open(sv.code); }
    else if (act === 'add') changePool(a.dataset.id, a.dataset.variant || '', 1);
    else if (act === 'remove') changePool(a.dataset.id, a.dataset.variant || '', -1);
    else if (act === 'ban') toggleBan(a.dataset.id, a.dataset.variant || '');
    else if (act === 'jump') {
      const body = $('#modal .modal-body');
      const sec = document.getElementById('sv-' + a.dataset.key);
      const bar = $('.sv-jump', body);
      if (sec && body) body.scrollTo({ top: sec.offsetTop - (bar ? bar.offsetHeight : 0) - 24, behavior: 'smooth' });
    }
  });
  // Escape from a card goes back to the set list instead of closing everything.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('#modal').hidden || !$('#modal .sv-preview')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open(sv.code);
  }, true);

  window.SetView = { open, groupsFor };
})();
