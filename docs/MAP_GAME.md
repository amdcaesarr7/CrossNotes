# Map Lab (/map-game)

## How to use
- Learn: pick India or Brazil, choose a name, see it on the map.
- Practice: tap where the asked place is. Wrong ones come back later.
- Exam: pick a board paper (six items), answer any four, score out of 4. Skip moves an item to the end.
- Diagrams: textbook pages with maps, graphs and diagrams (view only).
- Zoom with - and +, then scroll the map.

## XP (login needed)
- Correct mark: 2 XP, once per item per day, at most 100 a day.
- Vault: 5 XP per 5 visible minutes, at most 60 a day. PDFs read in another tab do not count.
- XP is counted in the browser, so it is not cheat-proof.

## How it works
- Items: src/data/mapItems.ts. Maps: public/data/map, rebuilt with scripts/build-map.py (Natural Earth, India point of view).
- Points and lines accept a tap within a small radius, areas need a tap inside, state items need the right state.

## Check before trusting
- Rivers, ranges and natural regions are simplified, hand-placed shapes. Compare them with the textbook.
- Choices to confirm with a teacher: dense north, coffee, coal, pampas states, and lowest urban state (Maranhao).

## Game layout (current; replaces the Learn, Practice and Exam tabs above)
- Levels of up to six places: three hearts, wrong places return at the end, "Show me" reveals the answer and costs a star.
- Board boss: a past paper, any four, score out of 4.
- Diagram book: textbook pages one at a time, tap to enlarge.
- Sound and vibration (device permitting); stars are stored on the device, XP in the database.
