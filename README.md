# CHOICE: CURSED DRAFT

Fan-made challenge companion for Pokémon Champions. Give luck the team-building job, then compete in Pokémon Champions.

Production: https://choice-cursed-draft.vercel.app

## V2 development branch (not production)

- Compact retro arena header; existing mode styling and rules remain.
- Seven main modes: Cursed, Shadow, Gym Leader (Rotation/Clash), Color, Double Cursed, Gift Sack, Wild Field.
- Double Cursed two-type slots: 25% per slot, at most 2 per team, no repeated pair. Pairs come from `DUAL_SRC` in `index.html` (Pokémon Champions Regulation M-D, base forms). Update that list and `DUAL_REG` when the roster changes.
- Ranked Challenge uses the existing Solo quick draw / Madame Jinx modes (Cursed, Gym, Color).
- Automatically saves a finished Solo team, including color or types and applicable items, in local storage.
- Choose Single, Best of 3, Five Battles, or Win Streak in the Solo mode picker before drawing. Record each result manually after playing in Pokémon Champions.
- Choose **Best of 3 · New team each match** to draw a fresh team after each recorded result. The series ends on two wins or two losses. Resume from Ranked history and save a 4:5 or 9:16 recap of up to three teams, or save each team separately.
- **Pre-match card 16:9** exports a 1920 × 1080 PNG of the team, match number and score going into that match for use in a video.
- Save Ranked team PNGs in 4:5 for social feeds, 9:16 for Stories, 1:1 or 16:9. Export history as JSON and continue recording later on the same browser.
- Completed mode switches archive the original round then reset transient state without erasing cumulative scores.

## Creator Studio (Menu → 🎬 Creator Studio)

- **Recording mode**: hides menus and pop-ups, lays the game out for 16:9 with a top bar (names, score, team code) and an optional camera box. Keys: Space draw/next, W win, L lose, R retake, C camera, G green camera box, Esc exit. `/?stream=1` opens straight into it.
- **Dramatic reveal**: slots land one at a time with a drum roll; on by default in recording mode.
- **Team codes (seeds)**: every draw gets a code such as `CUQ-7K3QXA` (mode, solo style, 6 characters). The same code with the same choices draws the same team. Retake redraws the current team until a result is recorded.
- **OBS overlay**: `/?ov=CODE&lay=bar|side` is a transparent page fed by `api/overlay.js` (Upstash, 30-day feeds). `/?ov=local` reads the same browser without the server.
- **Auto Shorts**: records a 1080×1920 clip (~15 s) of the finished team on a canvas with its sound (MP4 where the browser can, otherwise WebM).

## Soundtrack

`/music` holds the soundtrack made with Suno (Pro plan, commercial use; YouTube Content ID check passed for 01–13; 14–16 not checked yet). Files are loudness-normalized to −16 LUFS, 112 kbps MP3, and stream only when played. The music button cycles: soundtrack (follows the game) → Main Theme → chiptune auto → each chiptune track → off. The curse stinger and the win/lose jingles replace the chiptune jingles while the soundtrack is on. Color Draft and Wild Field have their own tracks; `/sfx` holds recorded effects that replace synth ones by name (`SFX_SAMPLES`). Auto Shorts can use the soundtrack (Creator Studio → music choice).

## Development checks

```sh
node tests/ranked-v2.js
node tests/mode-transition.js
```

The scripts cover Ranked result logic and mode transitions. To try local play, run `python3 -m http.server 3000` from the checkout and open `http://localhost:3000`. Link Battle and global trainer totals require the API handlers and an Upstash Redis connection.

## Architecture

- `index.html`: existing game, UI, local persistence and V2 ranked interface.
- `pc.js`: box side of PC Box Draft, loaded on first use. Cuts box screenshots into single Pokémon in the browser (IndexedDB, never uploaded); the round runs in the main engine, where each Pokémon is a negative "type" (`PCT`).
- `api/room.js`: Link Battle rooms using Upstash Redis.
- `api/stats.js`: aggregate counts using Upstash Redis.
- `api/plays.js` + `owner.html`: anonymous daily play log, readable only with the owner's key (its SHA-256 is in the code, the key is not).
- `api/invite.js`: room invitation metadata.
- `vercel.json`: invite routing.

Local ranked records are stored separately under `choiceRankedV2`; do not clear browser storage unless you intend to remove local history. JSON is an export, not yet an import or cloud backup.

Unofficial fan-made content; not affiliated with Nintendo, Creatures, GAME FREAK, or The Pokémon Company.
