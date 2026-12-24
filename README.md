# <img src="img/logo.png" alt="" width="48" height="48" align="center"> Progression Pack Simulator

A local pack-opening simulator and deckbuilder for the One Piece Card Game.
Open booster packs, keep what you pull in a card pool, and build decks only
from cards you own. Each profile keeps its own pool, decks and pull history.

![Home page with a progression series running](img/screenshots/home.jpg)

## Run it

1. Click "code" on github above and then "Download ZIP"
2. Unzip the folder anywhere.
3. Double-click `start.html`. It opens in your browser (Chrome, Edge or Firefox).

Nothing to install, no server. Card text is built in, so it works offline.
When you're online, card pictures and pack/deck box pictures come from the
official card site. That site blocks its pictures from showing on other pages,
so they are passed through the free wsrv.nl image relay (see `js/art.js`).
Official card pictures carry Bandai's "SAMPLE" watermark. If a picture can't
load, the card shows a text version and the pack shows a colored block.

## What's in it

- **Home**: where the app opens. Start a progression series for the active
  profile: choose how many reroll tickets to start with and the first set. Home
  then shows the set you're on (with a button to open its packs), a **Next set**
  button, your reroll tickets, and a win/loss tracker for each set with the whole
  series record. While a series runs, each **Reroll** on Open packs uses one
  ticket, and Reroll is turned off at 0. Sets follow English release order
  (`RELEASE_ORDER` in `js/series.js`).
- **Official ban list history**: starting a series offers to set the profile's
  ban list to the official English list as it was when the first set came out.
  Moving to a set during which Bandai changed the list (bans, unbans, limits,
  banned pairs) opens a dialog to apply those changes, each with a checkbox.
  Home shows the set's updates with a **Review / change** link, where any
  applied change can be unticked (undone) or a skipped one applied later. Dates and changes live in
  `js/banlist-history.js` (`SET_DATES`, `HISTORY`).
- **Open packs**: every English booster (OP-01 to OP-18), the extra boosters
  (EB-01 to EB-05) and the two Premium Boosters. Open 1, 5, or a 24-pack box.
  Single packs flip card by card. Starter decks can be added too: all 38
  English starter decks (ST-01 to ST-38), including the reprint decks (ST-11,
  ST-15 to ST-20, ST-23 to ST-28, ST-31 to ST-36), whose full card lists live in
  `STARTER_LISTS` in `js/carddb.js`.
  After opening, choose **Add to pool** to keep the cards or **Reroll** to
  throw them away and open the same number of packs again. Nothing is added
  until you choose (starter decks are added right away).
- **Card pool**: everything the active profile owns, with search, set, color,
  type and rarity filters, set completion, and missing-card view.
- **Add cards by hand**: the **+ Add cards** button on the Card pool tab searches
  every card by name, number or type and adds (or removes) copies of any print,
  regular or alt art. **Paste a list** adds lines like `4x OP01-016` in one go.
  Each card's detail window also has Add 1 / Remove 1.
- **Deckbuilder**: pick a Leader you own, then add cards you own (up to 4 copies,
  and never more than you've pulled). Checks the 50-card count, leader colors,
  the official ban list and banned pairs. Shows a cost curve. Copy the list as
  `4xOP01-016` lines or paste one in.
- **Rainbow promo Leader**: every profile starts with one six-color promo
  Monkey.D.Luffy Leader (`P-999`, the Pack Battle event prize). It can lead a
  deck of any color. Existing profiles get it the next time the app opens; if
  you remove it, it stays removed.
- **Prize wheel**: spin for prizes. The default wheel has one slice for each
  rarity (Common / Leader, Uncommon, Rare, Super Rare, Secret Rare), a starter
  deck card (you pick any card from a starter deck), Mane Mane No Mi (copy a card you or an opponent owns, or any card via "Other"), and Ban, Unban and Reroll
  tickets. A rarity prize doesn't reveal a card: you choose any card of that
  rarity or a lower one (search, rarity chips, and a searchable set dropdown) when you claim it. Starter deck cards only come from the starter deck prize. Tickets are saved to the profile until used: a ban
  ticket bans a card from your own decks, an unban ticket lifts a ban for your
  decks, and a reroll ticket respins a prize. Each profile also has its own custom
  wheel: rename slices, change their prize, make them bigger, add or remove them.
  The wheel ticks as each slice passes the pointer (slowing down with the wheel)
  and plays a short fanfare when it stops. **Sound on / Sound off** next to Spin
  mutes it, and the setting is remembered on that computer (`js/wheel-sound.js`).
- **Rules**: the progression series rules, based on the late Alex Cimo's
  (Cimoooooooo) progression series format, carried over to One Piece: a box per
  set, redo tickets, best-of-3 matches, winner's wheel spin, loser's packs and
  a free ban ticket after three sets lost in a row. Type your group's own rules in the
  **House rules** box on that page; they're saved in the browser.
- **Bracket**: a single-elimination tournament for any number of players (2 to 32).
  Enter the names (or use the profile names), and they are placed at random; odd
  numbers get byes. Click a player to mark them the winner: the loser greys out and
  the winner slides along the bracket into the next round. Undo, reshuffle or start
  a new bracket at any time; the bracket is saved in the browser. When the final
  is won, confetti bursts across the screen (`js/confetti.js`).
- **Profiles**: click the profile name in the top right to open it. Create, rename, switch, reset or delete profiles. Export a profile
  to a .json backup and import it again (also how you move to another computer).
- **Check for new sets** (Profiles page): downloads the latest card list when new
  sets come out.

## Screenshots

**Open packs**: single packs flip card by card, then the whole box waits for
**Add to pool** or **Reroll**.

![Opening a pack card by card](img/screenshots/packs-flip.jpg)
![A box opened, waiting to be kept or rerolled](img/screenshots/packs-results.jpg)

**Card pool**, the **+ Add cards** search, and a set's full card list.

![Card pool](img/screenshots/pool.jpg)
![Adding cards by hand](img/screenshots/add-cards.jpg)
![Viewing a set](img/screenshots/set-view.jpg)

**Deckbuilder**: build from what you own, with the cost curve and deck checks.

![Deckbuilder](img/screenshots/deckbuilder.jpg)

**Official ban list history**: applying the list as it was when the first set
came out.

![Ban list changes when a series starts](img/screenshots/banlist.jpg)

**Prize wheel**, **Rules** and **Bracket**.

![Prize wheel after a spin](img/screenshots/wheel-prize.jpg)
![Rules page](img/screenshots/rules.jpg)
![Tournament bracket](img/screenshots/bracket.jpg)

## Pull rates (approximate English booster)

12 cards a pack: 7 Common, 3 Uncommon, 1 Rare-or-Leader (Leader about half the
time), 1 hit slot (SR about 1 in 3 packs, SEC about 1 per box, otherwise Rare).
About 2 alt-art parallels per box; a pack with an alt art always has a Rare in the
hit slot, never an SR or SEC. Packs only give prints that really came in that set's
packs, from the official card list (`js/pack-prints.js`); alt arts sold separately
(promos, starter decks, prizes, box toppers) can still be added by hand.
SP cards about 1 per 6 boxes, TR rarer still.
Edit `PACK_RULES` in `js/carddb.js` to change them.

Starter decks add the leader once, 2 copies of each Rare and Super Rare, and 4 of
each lower-rarity card, since Bandai doesn't publish exact starter decklists.
Edit `starterCopies` in `js/carddb.js` to change this.

## Where data is saved

Profiles are saved in your browser's local storage for this file. Clearing site
data or using a different browser starts fresh, so export backups now and then.

## Credits

Progression series format: the late Alex Cimo (Cimoooooooo). The series and
the Rules page are based on his Yu-Gi-Oh! progression series format, carried
over to the One Piece Card Game. Thank you, Cimoooooooo.

Card data: the MIT-licensed community dataset at
github.com/nemesis312/OnePieceTCGEngCardList. One Piece and the One Piece Card
Game belong to their owners; this is an unofficial fan tool for personal use.
