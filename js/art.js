/* Official card and pack art.
 *
 * The official site (en.onepiece-cardgame.com) sends
 * "Cross-Origin-Resource-Policy: same-site" on every image, so browsers refuse
 * to show its pictures on any other page (including this file opened from
 * disk). Images are therefore loaded through the free wsrv.nl image relay,
 * which fetches the official file and serves it with open headers. If the relay
 * fails, the direct official URL is tried, then the text card is shown.
 */
(function () {
  'use strict';

  const RELAY = 'https://wsrv.nl/?url=';
  const OFFICIAL = 'https://en.onepiece-cardgame.com/';

  function relay(url, params) {
    return RELAY + encodeURIComponent(url) + (params || '');
  }

  // Card picture: relayed and resized (smaller, faster), then the original.
  function cardSources(url) {
    if (!url) return [];
    if (url.indexOf('onepiece-cardgame.com') === -1) return [url];
    return [relay(url, '&w=480&output=webp&q=85'), url];
  }

  // Pack / deck artwork: the illustration only, as large and uncropped as the
  // official site offers it. Each set lists [path on the official site, crop]
  // in order of preference; the first that loads is shown. crop is
  // [x, y, width, height] in the original image's pixels, or none.
  //   .../mv.webp      1200x1200 clean key art (newer sets): shown whole
  //   .../mv_01.jpg    990x556 release banner: crop only drops the black frame,
  //                    the release-date bar and the pack photo on the right
  //   img_item01.webp / img_thumbnail.png: art area of the pack photo, last resort
  // If nothing loads, the colored block is shown.
  const PACKS = {
    OP01: [['images/products/boosters/op01/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op01/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op01/img_thumbnail.png', [64, 55, 120, 75]]],
    OP02: [['images/products/boosters/op02/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op02/img_item01.webp', [192, 176, 202, 126]], ['images/products/boosters/op02/img_thumbnail.png', [69, 57, 110, 69]]],
    OP03: [['images/products/boosters/op03/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op03/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op03/img_thumbnail.png', [64, 56, 120, 75]]],
    OP04: [['images/products/boosters/op04/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op04/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op04/img_thumbnail.png', [64, 54, 120, 75]]],
    OP05: [['renewal/images/products/boosters/op05/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op05/img_thumbnail.png', [64, 56, 120, 75]]],
    OP06: [['images/products/boosters/op06/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op06/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op06/img_thumbnail.png', [64, 54, 120, 75]]],
    OP07: [['images/products/boosters/op07/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op07/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op07/img_thumbnail.png', [63, 51, 112, 70]]],
    OP08: [['images/products/boosters/op08/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op08/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op08/img_thumbnail.png', [64, 55, 120, 75]]],
    OP09: [['images/products/boosters/op09/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op09/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op09/img_thumbnail.png', [64, 54, 120, 75]]],
    OP10: [['images/products/boosters/op10/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op10/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op10/img_thumbnail.png', [64, 55, 120, 75]]],
    OP11: [['images/products/boosters/op11/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op11/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op11/img_thumbnail.png', [64, 55, 120, 75]]],
    OP12: [['images/products/boosters/op12/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op12/img_item01.webp', [178, 172, 222, 139]], ['images/products/boosters/op12/img_thumbnail.png', [64, 55, 120, 75]]],
    OP13: [['images/products/boosters/op13/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/op13/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/op13/img_thumbnail.png', [63, 53, 122, 76]]],
    OP14: [['renewal/images/products/boosters/op14/mv.webp'], ['renewal/images/products/boosters/op14-eb04/img_item01.webp', [178, 169, 222, 139]], ['images/products/boosters/op14-eb04/img_thumbnail.png', [62, 53, 123, 77]]],
    OP15: [['renewal/images/products/boosters/op15-eb04/mv.webp'], ['renewal/images/products/boosters/op15-eb04/img_item01.webp', [178, 172, 222, 139]], ['images/products/boosters/op15-eb04/img_thumbnail.png', [62, 53, 123, 77]]],
    OP16: [['onepiececg/bccard/jp/products/2026/03/19/Ww5cT09vlLE7lIKp/mv.webp'], ['images/products/boosters/op16/img_thumbnail.png', [64, 55, 120, 75]]],
    OP17: [['products/boosters/op17/images/mv/pc/mv.webp', [720, 0, 1200, 876]], ['images/products/boosters/op17/img_thumbnail.png', [64, 49, 120, 75]]],
    OP18: [['onepiececg/bccard/jp/products/2026/09/17/5QaRrm0qPipzIQfF/mv.webp'], ['images/products/boosters/op18/img_thumbnail.png', [64, 52, 120, 75]]],
    EB01: [['images/products/boosters/eb01/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/eb01/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/eb01/img_thumbnail.png', [64, 53, 120, 75]]],
    EB02: [['images/products/boosters/eb02/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/eb02/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/eb02/img_thumbnail.png', [64, 54, 120, 75]]],
    EB03: [['images/products/boosters/eb03/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/eb03/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/eb03/img_thumbnail.png', [63, 55, 121, 75]]],
    // No English EB-04 page: the same key art from the Japanese official site.
    EB04: [['https://www.onepiece-cardgame.com/renewal/images/products/boosters/eb04/pc/mv.webp']],
    EB05: [['onepiececg/bccard/en/product/2026/09/28/Rwr9RimBTlTVbYTt/mv.webp'], ['images/products/boosters/eb05/img_thumbnail.png', [65, 62, 118, 74]]],
    PRB01: [['images/products/boosters/prb01/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/boosters/prb01/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/prb01/img_thumbnail.png', [64, 55, 120, 75]]],
    PRB02: [['renewal/images/products/boosters/prb02/mv.webp'], ['renewal/images/products/boosters/prb02/img_item01.webp', [185, 154, 318, 198]], ['images/products/boosters/prb02/img_thumbnail.png', [65, 55, 119, 74]]],
    ST01: [['renewal/images/products/decks/st01/img_item01.webp', [188, 140, 253, 158]]],
    ST02: [['renewal/images/products/decks/st02/img_item01.webp', [188, 140, 253, 158]]],
    ST03: [['renewal/images/products/decks/st03/img_item01.webp', [188, 140, 253, 158]]],
    ST04: [['renewal/images/products/decks/st04/img_item01.webp', [188, 140, 253, 158]]],
    ST05: [['images/products/decks/st05/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st05/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st05/img_thumbnail.png', [75, 66, 62, 39]]],
    ST06: [['images/products/decks/st06/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st06/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st06/img_thumbnail.png', [69, 60, 69, 43]]],
    ST07: [['images/products/decks/st07/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st07/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st07/img_thumbnail.png', [69, 61, 69, 43]]],
    ST08: [['images/products/decks/st08/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st08/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st08/img_thumbnail.png', [70, 61, 68, 43]]],
    ST09: [['images/products/decks/st09/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st09/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st09/img_thumbnail.png', [70, 62, 68, 43]]],
    ST10: [['images/products/decks/st10/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st10/img_item01.webp', [159, 152, 196, 122]], ['images/products/decks/st10/img_thumbnail.png', [60, 58, 81, 51]]],
    ST11: [['images/products/decks/st11/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st11/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st11/img_thumbnail.png', [71, 63, 67, 42]]],
    ST12: [['images/products/decks/st12/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st12/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st12/img_thumbnail.png', [71, 63, 67, 42]]],
    ST13: [['images/products/decks/st13/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st13/img_item01.webp', [165, 139, 265, 166]], ['images/products/decks/st13/img_thumbnail.png', [64, 62, 77, 48]]],
    ST14: [['images/products/decks/st14/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st14/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st14/img_thumbnail.png', [71, 62, 67, 42]]],
    ST21: [['images/products/decks/st21/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st21/img_item01.webp', [165, 145, 265, 166]], ['images/products/decks/st21/img_thumbnail.png', [64, 62, 77, 48]]],
    ST22: [['images/products/decks/st22/mv_01.jpg', [30, 30, 760, 444]], ['renewal/images/products/decks/st22/img_item01.webp', [188, 140, 253, 158]], ['images/products/decks/st22/img_thumbnail.png', [73, 65, 64, 40]]],
    ST29: [['renewal/images/products/decks/st29/mv.webp'], ['renewal/images/products/decks/st29/img_item01.webp', [181, 156, 167, 105]], ['images/products/decks/st29/img_thumbnail.png', [74, 66, 64, 40]]],
    ST30: [['onepiececg/bccard/jp/products/2026/03/19/LUibCUSboe0NFuOC/mv.webp'], ['images/products/decks/st30/img_thumbnail.png', [72, 65, 66, 41]]],
    ST31: [['onepiececg/bccard/jp/product/2026/06/01/NeTNQ0i5oV0nKNp1/mv.webp'], ['onepiececg/bccard/en/product/2026/07/08/GNjaEnN1nylgLQ0B/img_item01.webp']],
    ST32: [['onepiececg/bccard/jp/products/2026/06/01/Bcjc0CwgyhWX8lo2/mv.webp'], ['onepiececg/bccard/en/products/2026/07/08/OBo5ApiaFqYjXuL9/img_item01.webp']],
    ST33: [['onepiececg/bccard/jp/products/2026/06/01/Wa40kRYXBTojlgQc/mv.webp'], ['onepiececg/bccard/en/products/2026/07/08/nEq2o760PGK6eiey/img_item01.webp']],
    ST34: [['onepiececg/bccard/jp/products/2026/06/01/TBj4Jl9Wxz96rPz9/mv.webp'], ['onepiececg/bccard/en/products/2026/07/08/TBnEnTa0vjjCEWx6/img_item01.webp']],
    ST35: [['onepiececg/bccard/jp/products/2026/06/01/hqr6W0oXIgw2knAo/mv.webp'], ['onepiececg/bccard/en/products/2026/07/08/HtuUKv9pCAGqiFvq/img_item01.webp']],
    ST36: [['onepiececg/bccard/jp/products/2026/06/01/5ePgZUqO53ZH0cNN/mv.webp'], ['onepiececg/bccard/en/products/2026/07/08/e9kPAYzpFy1Ic3Tm/img_item01.webp']],
    ST37: [['onepiececg/bccard/jp/products/2026/10/14/Yk2q5M3hZmbrqHU1/mv.webp']],
    ST38: [['onepiececg/bccard/jp/products/2026/10/14/jroENUbSiSzCxJV3/mv.webp']],
  };

  // Sets not in the table yet (newer releases): try the usual official paths.
  function guess(set) {
    const path = (set.kind === 'starter' ? 'decks/' : 'boosters/') + set.code.toLowerCase();
    const box = set.kind === 'starter' ? [188, 140, 253, 158] : [185, 154, 318, 198];
    return [
      ['renewal/images/products/' + path + '/mv.webp'],
      ['images/products/' + path + '/mv_01.jpg', [30, 30, 760, 444]],
      ['renewal/images/products/' + path + '/img_item01.webp', box],
    ];
  }

  function packSources(set) {
    if (!set) return [];
    let list = PACKS[set.code];
    if (!list) {
      if (set.kind === 'promo') return [];
      list = guess(set);
    }
    return list.map(([path, crop]) => {
      const c = crop ? `&cx=${crop[0]}&cy=${crop[1]}&cw=${crop[2]}&ch=${crop[3]}&precrop` : '';
      return relay(/^https?:/.test(path) ? path : OFFICIAL + path, `${c}&h=360&we&output=webp&q=88`);
    });
  }

  function attr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  // <img> that walks through its sources on error.
  // cls is the img class; the last failure is left for the page's own handler.
  function img(sources, cls, alt, extra) {
    if (!sources.length) return '';
    return `<img class="${attr(cls)}" alt="${attr(alt || '')}" src="${attr(sources[0])}"` +
      ` data-fallback="${attr(JSON.stringify(sources.slice(1)))}" referrerpolicy="no-referrer"${extra || ''}>`;
  }

  // Runs before app.js's own error handler: try the next source first, and only
  // let the error reach app.js (which shows the text card) when none are left.
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.dataset || t.dataset.fallback == null) return;
    let rest = [];
    try { rest = JSON.parse(t.dataset.fallback || '[]'); } catch (_) { rest = []; }
    if (rest.length) {
      e.stopImmediatePropagation();
      t.dataset.fallback = JSON.stringify(rest.slice(1));
      t.src = rest[0];
      return;
    }
    if (t.classList.contains('pack-img')) {
      const box = t.closest('.pack-art');
      if (box) box.classList.remove('has-img');
      t.remove();
    }
  }, true);

  window.Art = { cardSources, packSources, img };
})();
