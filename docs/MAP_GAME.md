# Map Lab

Play: https://cross-notes-crossnotes-i2u7.vercel.app/map-game
Or open the red **Play Map Lab** card on the home page or the Geography page.

## How to play
1. Pick **India**, **Brazil** or **Board boss**.
2. Open a level and tap the place asked on the map. Use + and - to zoom.
3. **Levels:** 3 hearts, wrong places come back at the end, "Show me" reveals the answer but costs a star.
4. **Board boss:** places from a past paper, answer any 4, score out of 4. Skip the ones you do not want.
5. **Diagram book:** maps and graphs cropped from the textbook. Tap one to enlarge it.

## Stars and XP
- Up to 3 stars per level, saved on this device.
- Log in for XP: 2 per clean correct answer (once per place per day, 100 a day).
- Vault: 5 XP per 5 visible minutes, 60 a day.

## How it works
- Places and book list: `src/data/mapItems.ts`
- Game: `src/pages/MapLab.tsx`; sounds: `src/lib/mapSfx.ts`; XP: `src/hooks/useGameXp.ts`
- Maps: `public/data/map`, rebuilt with `scripts/build-map.py` (Natural Earth, India point of view)

## Check before trusting
- Rivers, ranges and natural regions are simplified. Compare them with the textbook.
- Confirm with a teacher: the dense north, coffee, coal, pampas and lowest-urban-population states.
