/* Progression Pack Simulator: Rules tab.
   The progression rules, after the late Alex Cimo's (Cimoooooooo) Yu-Gi-Oh! Progression Series
   format, carried over to the One Piece Card Game. Players write their own house rules in the
   House rules box on the page; it is saved in this browser (localStorage). */
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // **bold** in rule text becomes <strong>
  const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  const FILTERS = [
    { id: 'all', label: 'All rules' },
    { id: 'packs', label: 'Set progression' },
    { id: 'pool', label: 'Deck & pool' },
    { id: 'match', label: 'Matches & rewards' },
  ];

  // tone: which accent the section uses (gold, teal, red)
  const RULES = [
    {
      cat: 'packs', tone: 'gold', icon: '📦',
      title: '1. Set by set, in release order',
      sub: 'One booster box per player for every set',
      items: [
        'Start at **OP-01 Romance Dawn** and move through the sets in English release order. Extra Boosters (EB) and Premium Boosters are side sets that come in where they were released.',
        'For each set, every player opens **1 booster box (24 packs)** and adds the pulls to their profile\'s Card pool.',
        'Each player starts the series with **3 redo tickets**. Spend one to throw away an opening and open it again (the **Reroll** button). Save them for the sets that matter.',
        'Once you choose **Add to pool**, the pulls are final. Everything you keep stays in your pool for the rest of the series.',
      ],
    },
    {
      cat: 'pool', tone: 'teal', icon: '🗂️',
      title: '2. Build only from your own pool',
      sub: 'Your pulls are your card pool',
      items: [
        'Build a legal **1 Leader + 50-card deck** using only cards you own: **4 copies** at most per card number (except cards whose effect allows any number, such as Pacifista, Biscuit Warrior, Prisoner of Impel Down and Sleeptids), and every card must match your Leader\'s colors. The Deckbuilder checks this for you.',
        'Use the **ban list that applied when the current set came out**. A card that was banned later is still legal until the series reaches that date. Open the card and use **Unban for my decks** to allow it, or **Ban from my decks** to put one back.',
        'Use **+ Add cards** only for rewards won in the series (wheel prizes, loser packs, promos). It is not for buying singles.',
        'Netdecking won\'t help much: build around what you actually pulled.',
      ],
    },
    {
      cat: 'match', tone: 'red', icon: '⚔️',
      title: '3. Matches and rewards',
      sub: 'Best of 3 after every set',
      items: [
        'After each set, players face off in a **best-of-3 match** with their updated decks.',
        'The **winner** spins the **prize wheel once** to boost their deck.',
        'The **loser** gets **3 extra packs** to catch up. Cimo\'s series gave 3 Tournament Packs; One Piece has none, so open 3 packs of the current set.',
        'A player who loses **3 sets in a row** gets a **free ban ticket**. It counts whole sets, not single games: a set is lost when you finish it with more losses than wins. Home adds the ticket when you move to the next set, and you use it on the **Prize wheel** page.',
        'Two players is the minimum. With 4 or more, play a bracket or a league each set.',
      ],
    },
  ];

  const LOOP = [
    { step: 'Step 1', text: 'Open 1 box (24 packs)' },
    { step: 'Step 2', text: 'Redo with a ticket, or add to pool' },
    { step: 'Step 3', text: 'Build your deck and play a best of 3' },
    { step: 'Step 4', text: 'Winner spins the wheel' },
    { step: 'Step 5', text: 'Loser opens 3 extra packs' },
    { step: 'Then', text: 'Move on to the next set' },
  ];

  const RARITIES = [
    ['L', 'Leader', 'teal'], ['C', 'Common', ''], ['UC', 'Uncommon', ''], ['R', 'Rare', 'tealtext'],
    ['SR', 'Super Rare', 'gold'], ['SEC', 'Secret Rare', 'red'], ['SP', 'Special card', 'gold'], ['TR', 'Treasure Rare', 'red'],
  ];

  let filter = 'all';

  // House rules: free text the players type on the page, kept in this browser.
  const HOUSE_KEY = 'optcg-pack-sim:house-rules';
  let houseSavedTimer = null;
  function loadHouse() { try { return localStorage.getItem(HOUSE_KEY) || ''; } catch (e) { return ''; } }
  function saveHouse(text) {
    try { localStorage.setItem(HOUSE_KEY, text); return true; } catch (e) { return false; }
  }

  function render() {
    const root = document.getElementById('view-rules');
    if (!root) return;
    root.innerHTML = `
      <div class="rules-page">
        <section class="rules-head">
          <div>
            <div class="rules-kicker">One Piece TCG progression series · format and house rules</div>
            <h1>Rules</h1>
            <p class="rules-tribute">Based on the progression series format of the late <strong>Alex Cimo (Cimoooooooo)</strong>, carried over from Yu-Gi-Oh! to the One Piece Card Game.</p>
          </div>
          <button class="btn primary" data-rules-go="packs">Open this set's box</button>
        </section>

        <section class="rules-filters" aria-label="Rule categories">
          ${FILTERS.map((f) => `<button type="button" class="rules-filter${f.id === filter ? ' on' : ''}" data-rules-filter="${f.id}">${esc(f.label)}</button>`).join('')}
        </section>

        <section class="rules-grid">
          <div class="rules-main">
            ${RULES.map((r) => `
              <article class="rules-card tone-${r.tone}" data-cat="${r.cat}" ${filter !== 'all' && filter !== r.cat ? 'hidden' : ''}>
                <header>
                  <div class="rules-icon" aria-hidden="true">${r.icon}</div>
                  <div><h2>${esc(r.title)}</h2><div class="rules-sub">${esc(r.sub)}</div></div>
                </header>
                <ul>${r.items.map((t) => `<li><span class="rules-check" aria-hidden="true">✓</span><span>${fmt(t)}</span></li>`).join('')}</ul>
              </article>`).join('')}

            <article class="rules-card rules-house tone-gold">
              <header>
                <div class="rules-icon" aria-hidden="true">🏴‍☠️</div>
                <div><h2>House rules</h2><div class="rules-sub">Your group's own rules and changes. Saved automatically.</div></div>
              </header>
              <textarea id="houseRules" class="rules-house-text" rows="6" spellcheck="true"
                placeholder="Type your group's house rules here, one per line. For example:&#10;Each player starts with 5 redo tickets instead of 3.&#10;The loser of the final picks the next set's first player.">${esc(loadHouse())}</textarea>
              <div class="rules-house-foot"><span class="rules-sub" id="houseRulesStatus" aria-live="polite"></span></div>
            </article>
          </div>

          <aside class="rules-side">
            <div class="rules-box">
              <div class="rules-box-head"><h2>Each set</h2><span class="rules-tag">24 packs</span></div>
              <p class="rules-sub">The loop you repeat for every set:</p>
              <div class="rules-steps">
                ${LOOP.map((s, i) => `<div class="rules-step"><span class="rules-step-n${i >= 3 ? ' teal' : ''}">${esc(s.step)}</span><span>${esc(s.text)}</span></div>`).join('')}
              </div>
            </div>

            <div class="rules-box">
              <h2>Rarity key</h2>
              <div class="rules-rarities">
                ${RARITIES.map(([code, name, tone]) => `<div class="rules-rarity"><span class="rules-code ${tone}">${code}</span><span>${name}</span></div>`).join('')}
              </div>
            </div>

            <div class="rules-box rules-note">
              <h2>Starting kit</h2>
              <ul>
                <li>3 redo tickets</li>
                <li>The rainbow promo Luffy Leader (P-999)</li>
                <li>A clean ban list for the first set</li>
              </ul>
            </div>
          </aside>
        </section>
      </div>`;
  }

  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-rules-filter]');
    if (f) { filter = f.dataset.rulesFilter; render(); return; }
    const go = e.target.closest('[data-rules-go]');
    if (go) {
      const tab = document.querySelector(`#tabs button[data-tab="${go.dataset.rulesGo}"]`);
      if (tab) tab.click();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id !== 'houseRules') return;
    const status = document.getElementById('houseRulesStatus');
    const ok = saveHouse(e.target.value);
    if (!status) return;
    status.textContent = ok ? 'Saved' : 'Could not save in this browser';
    clearTimeout(houseSavedTimer);
    if (ok) houseSavedTimer = setTimeout(() => { status.textContent = ''; }, 1500);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
