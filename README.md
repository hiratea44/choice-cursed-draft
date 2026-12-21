# CHOICE: CURSED DRAFT

Fan-made challenge companion for Pokémon Champions. Give luck the team-building job, then compete in Pokémon Champions.

Production: https://choice-cursed-draft.vercel.app

## V2 development branch (not production)

- Compact retro arena header; existing mode styling and rules remain.
- Seven main modes: Cursed, Shadow, Gym Leader (Rotation/Clash), Color, Double Cursed, Gift Sack, Wild Field.
- Ranked Challenge uses the existing Solo quick draw / Madame Jinx modes (Cursed, Gym, Color).
- Automatically saves a finished Solo team, including color or types and applicable items, in local storage.
- Choose Single, Best of 3, Five Battles, or Win Streak in the Solo mode picker before drawing. Record each result manually after playing in Pokémon Champions.
- Choose **Best of 3 · New team each match** to draw a fresh team after each recorded result. The series ends on two wins or two losses. Resume from Ranked history and save a 4:5 or 9:16 recap of up to three teams, or save each team separately.
- **Pre-match card 16:9** exports a 1920 × 1080 PNG of the team, match number and score going into that match for use in a video.
- Save Ranked team PNGs in 4:5 for social feeds, 9:16 for Stories, 1:1 or 16:9. Export history as JSON and continue recording later on the same browser.
- Completed mode switches archive the original round then reset transient state without erasing cumulative scores.

## Development checks

```sh
node tests/ranked-v2.js
node tests/mode-transition.js
```

The scripts cover Ranked result logic and mode transitions. To try local play, run `python3 -m http.server 3000` from the checkout and open `http://localhost:3000`. Link Battle and global trainer totals require the API handlers and an Upstash Redis connection.

## Architecture

- `index.html`: existing game, UI, local persistence and V2 ranked interface.
- `api/room.js`: Link Battle rooms using Upstash Redis.
- `api/stats.js`: aggregate counts using Upstash Redis.
- `api/invite.js`: room invitation metadata.
- `vercel.json`: invite routing.

Local ranked records are stored separately under `choiceRankedV2`; do not clear browser storage unless you intend to remove local history. JSON is an export, not yet an import or cloud backup.

Unofficial fan-made content; not affiliated with Nintendo, Creatures, GAME FREAK, or The Pokémon Company.
