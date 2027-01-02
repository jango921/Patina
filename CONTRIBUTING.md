# Contributing

Patina is a fan-made, non-commercial emulation project for Clone Wars Adventures on the web. By contributing you agree that your work is published under the [AGPL-3.0](LICENSE).

## Before you send something

- **No game files**, and no texts copied from the game. `.gitignore` allows only code; if git ignores your file, ask before forcing it in.
- **No Star Wars branding** on the website or in anything promotional.
- **Nothing to buy, no donations, no advertisements**, and no second currency of any kind ([README](README.md#credits-only)).
- **Say where a fact comes from**: the game assets, a recording, Oxide, or your own guess. Mark guesses as such in a comment.

## Giving features back to Oxide

[Oxide](https://github.com/soir20/oxide) is written in Rust and implements the original game client's network protocol. Patina is written in JavaScript and has its own web client and its own protocol. Git cannot merge one into the other, so a feature goes back as a **port**. These habits keep ports small and free of conflicts:

1. **Ask first.** Open an issue at Oxide before porting, so that nobody does the work twice and it fits their plans.
2. **Keep rules apart from display.** Game rules go into a module without pictures or browser code, as in `web/src/duel/rules.js`. That is the part that gets ported.
3. **Keep numbers in data.** Prices, stages, waves and positions belong in data, not in the middle of code. Use the original numbers (GUIDs, icon and text ids) wherever they are known: Oxide's YAML files use the same ones.
4. **Write down messages.** If a feature needs a message between client and server, note its fields and their order, and how you know.
5. **One feature, one pull request**, from a fresh branch of Oxide's current main branch. Never mix in reformatting.
6. **Pass their checks:** `cargo test`, `cargo run -- --validate`, `cargo clippy`, `cargo fmt --all --check` and `yamllint --strict config/`.
7. **Mark what is invented.** Values Patina made up because the original ones are lost must be labelled, so that Oxide can decide whether it wants them.

### Where things would go

| Feature | In Patina | In Oxide |
|---|---|---|
| Tower defense: waves, turrets, balance | `web/src/td/stage.js`, `web/src/td/battle.js` | `src/game_server/packets/tower_defense.rs`, `config/minigames.yaml`, `config/enemy_types.yaml` |
| Duels | `web/src/duel/rules.js`, `server/duel.mjs` | `src/game_server/handlers/saber_duel.rs` |
| Houses: lots and build areas | `tools/housing.mjs`, `web/src/houserules.js`, `web/src/house.js` | `src/game_server/handlers/housing.rs`, `config/zones/houses` |
| Item sets and shops | `tools/build-sets.mjs`, `web/src/store.js` | `src/game_server/handlers/store.rs`, `config/items` |
| People in the rooms | `web/src/people.js`, `web/src/visitors.js` | `config/zones/jedi_temple` |
| Chat | `server/rooms.mjs` | `src/game_server/handlers/chat.rs` |
| Space combat, tournaments, accounts | `web/src/sf/`, `web/src/tournament.js`, `server/auth.mjs` | no counterpart found: ask first |

Oxide changes over time, so check that these files still exist before you start.
