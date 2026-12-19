/* Progression Pack Simulator: "Available sets" on Home.
   Lists the booster sets and starter decks that were out in English by the series' current set,
   so players can see which products they may use. Booster sets follow the series order
   (Series.setOrder); starter decks are counted as out if they came out on or before the
   current set's English release date. Clicking a set opens it on Open packs. */
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = () => window.__app;

  // English release dates, from en.onepiece-cardgame.com/products (checked 2026-12-19).
  // Add new sets here; a starter deck without a date is treated as the newest product.
  const RELEASE_DATES = {
    OP01: '2022-12-02', OP02: '2023-03-10', OP03: '2023-06-30', OP04: '2023-09-22', OP05: '2023-12-08',
    OP06: '2024-03-15', EB01: '2024-05-03', OP07: '2024-06-28', OP08: '2024-09-13', PRB01: '2024-11-08',
    OP09: '2024-12-13', OP10: '2025-03-21', EB02: '2025-05-09', OP11: '2025-06-06', OP12: '2025-08-22',
    PRB02: '2025-10-03', OP13: '2025-11-07', OP14: '2026-01-16', EB04: '2026-01-16', EB03: '2026-02-20',
    OP15: '2026-04-03', OP16: '2026-06-12', OP17: '2026-08-28', EB05: '2026-10-30', OP18: '2026-11-20',
    ST01: '2022-12-02', ST02: '2022-12-02', ST03: '2022-12-02', ST04: '2022-12-02',
    ST05: '2023-02-03', ST06: '2023-03-10', ST07: '2023-06-30', ST08: '2023-08-11', ST09: '2023-08-11',
    ST10: '2023-11-10', ST11: '2024-02-02', ST12: '2024-03-15', ST13: '2024-04-19', ST14: '2024-08-16',
    ST15: '2024-10-25', ST16: '2024-10-25', ST17: '2024-10-25', ST18: '2024-10-25', ST19: '2024-10-25',
    ST20: '2024-10-25', ST21: '2025-03-14', ST22: '2025-09-05',
    ST23: '2025-06-06', ST24: '2025-06-06', ST25: '2025-06-06', ST26: '2025-06-06', ST27: '2025-06-06',
    ST28: '2025-06-06', ST29: '2026-01-16', ST30: '2026-06-12',
    ST31: '2026-07-31', ST32: '2026-07-31', ST33: '2026-07-31', ST34: '2026-07-31', ST35: '2026-07-31',
    ST36: '2026-07-31', ST37: '2026-12-18', ST38: '2026-12-18',
  };

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  // { boosters: [set], starters: [set], date } for a series on `code` with booster order `order`.
  function available(code, order) {
    const DB = A().DB;
    const idx = Math.max(0, order.indexOf(code));
    const last = idx === order.length - 1;
    const date = RELEASE_DATES[code] || '';
    const boosters = order.slice(0, idx + 1).map((c) => DB.sets[c]).filter(Boolean);
    const starters = Object.values(DB.sets)
      .filter((s) => s.kind === 'starter')
      .filter((s) => {
        const d = RELEASE_DATES[s.code];
        if (!d) return last; // undated: newer than anything we know
        return !date || d <= date;
      })
      .sort((a, b) => (RELEASE_DATES[a.code] || '9999').localeCompare(RELEASE_DATES[b.code] || '9999') || a.code.localeCompare(b.code));
    return { boosters, starters, date };
  }

  function item(s, current, preview) {
    const DB = A().DB;
    const usable = s.openable || s.starter;
    const d = RELEASE_DATES[s.code];
    const kind = s.kind === 'starter' ? '' : `<span class="av-kind">${esc(DB.KIND_LABEL[s.kind])}</span>`;
    const tag = s.code === current ? `<span class="av-now">${preview ? 'First set' : 'Current'}</span>`
      : !usable ? `<span class="av-part" title="Only some of this deck's cards are in the card list, so it can't be added as a whole deck yet.">${s.ids.length} cards</span>` : '';
    const inner = `<span class="av-code">${esc(s.label)}</span>
      <span class="av-name">${esc(s.name)}</span>
      <span class="av-meta">${kind}${d ? `<span class="av-date">${esc(fmtDate(d))}</span>` : ''}${tag}</span>`;
    const cls = `av-item kind-${esc(s.kind)}${s.code === current ? ' now' : ''}`;
    return usable
      ? `<li><button type="button" class="${cls}" data-av-set="${esc(s.code)}" title="Open ${esc(s.label)} on Open packs">${inner}</button></li>`
      : `<li><div class="${cls} off">${inner}</div></li>`;
  }

  // Panel HTML for Home. `current` is the series' set (or the chosen first set on the start screen).
  function panel(current, order, opts) {
    if (!A() || !A().DB || !current) return '';
    const a = available(current, order);
    const DB = A().DB;
    const cur = DB.sets[current];
    const when = a.date ? ` (${esc(fmtDate(a.date))})` : '';
    const intro = opts && opts.preview
      ? `What players may use if the series starts at <b>${esc(cur.label)}</b>${when}.`
      : `Out in English by <b>${esc(cur.label)}</b>${when}. Click a set to open it.`;
    return `<section class="sr-panel av-panel" id="avPanel">
      <div class="sr-panel-head"><h2>Available sets</h2><span class="muted small">${a.boosters.length} booster set${a.boosters.length === 1 ? '' : 's'} · ${a.starters.length} starter deck${a.starters.length === 1 ? '' : 's'}</span></div>
      <p class="muted small">${intro}</p>
      <div class="av-group">
        <h3>Booster sets</h3>
        <ul class="av-list">${a.boosters.map((s) => item(s, current, opts && opts.preview)).join('')}</ul>
      </div>
      <div class="av-group">
        <h3>Starter decks</h3>
        ${a.starters.length ? `<ul class="av-list">${a.starters.map((s) => item(s, current, opts && opts.preview)).join('')}</ul>` : '<p class="muted small">No starter decks yet.</p>'}
      </div>
    </section>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-av-set]');
    if (!b || !A() || !A().DB || !A().DB.sets[b.dataset.avSet]) return;
    A().ui.packSet = b.dataset.avSet;
    const tab = document.querySelector('#tabs button[data-tab="packs"]');
    if (tab) tab.click();
  });

  window.AvailableSets = { RELEASE_DATES, available, panel };
})();
