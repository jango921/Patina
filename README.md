<div align="center">

<img src="web/home/art/banner.svg" alt="Patina: a copper planet with a ring, turning green" width="760">

# Patina

**An emulation project for Clone Wars Adventures on the web.**

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-7fd6c1)](LICENSE)
![Emulation project](https://img.shields.io/badge/type-emulation%20project-e39a6a)
![Non-commercial](https://img.shields.io/badge/non--commercial-always-7fd6c1)
![Node 22 or newer](https://img.shields.io/badge/node-22%2B-e39a6a)
[![Research: Oxide](https://img.shields.io/badge/research-Oxide-7fd6c1)](https://github.com/soir20/oxide)

[Why "Patina"?](#why-patina) · [How it works](#how-it-works) · [Setup](#setup) · [Project rules](#project-rules) · [Credits](#credits) · [Use of AI](#use-of-ai) · [License](#license)

</div>

---

> [!IMPORTANT]
> **Patina is a fan-made, non-commercial emulation project.** It is a reimplementation: both the server (Node.js) and the client (JavaScript and WebGL, in the browser) are newly written. The original game client is not run, patched or required.
>
> Patina loads converted **game assets** such as models, textures, audio and UI. They are **not included** in this repository, and we do not distribute them.
>
> Patina is unofficial. It is neither affiliated with nor supported by The Walt Disney Company, Lucasfilm, or Daybreak Game Company, formerly Sony Online Entertainment.

## How it works

| Component | Technology | What it does |
|---|---|---|
| **Server** (`server/`) | Node.js, MongoDB, WebSocket (`ws`) | Serves the client and assets over HTTP, handles accounts and sessions, stores characters, and synchronizes players in real time |
| **Web client** (`web/`) | JavaScript (ES modules), [Three.js](https://threejs.org), WebGL | Renders the 3D world, runs the minigames and draws the user interface on HTML canvases |
| **Asset pipeline** (`tools/`) | Node.js, ImageMagick | Converts game assets to web formats: models to glTF (`.glb`), textures to PNG or DDS, and SWF interfaces and minigames, including their ActionScript, to JavaScript and image data, so no Flash player is needed |

Patina does not implement the original network protocol, so the original game client cannot connect to it. If you want a server for the original client, see [Oxide](https://github.com/soir20/oxide).

## Why "Patina"?

- **It is what happens to old metal.** Patina is the green layer that copper and bronze grow over the years. It doesn't ruin them: it protects what is underneath. This project tries to do that for an old game.
- **It is a thank-you to Oxide.** A patina forms when metal oxidizes. This one formed on top of [Oxide](https://github.com/soir20/oxide), the server project whose research it builds on.
- **It is a name of its own.** It contains no trademarked words or phrases.

## Setup

> [!NOTE]
> This repository contains source code only. Without converted game assets in `web/assets` and `web/art`, the server and the website run, but the game itself does not load.
> Patina has been tested on Linux only.

**Requirements**

- [Node.js](https://nodejs.org) 22 or newer
- [Podman](https://podman.io) or [Docker](https://www.docker.com), which runs the MongoDB container
- A browser with WebGL 2

**1. Clone the repository and install its dependencies**

```bash
git clone https://github.com/jango921/Patina.git
cd Patina
npm install
```

**2. Start the database and the server**

```bash
npm start
```

**3. Open <http://localhost:8080>**

Create an account and press **Play now**. The first start generates the database credentials and writes them to `.env`. Never share that file, and keep a backup: without it, the accounts in the database cannot be accessed.

<details>
<summary><b>After pulling an update</b></summary>

Git brings only code. What is made from the game's files (`web/assets`, `web/art`) has to be built again on each computer where a tool changed. This needs ImageMagick and the folders `extracted` and `client_original`, which are never in git. The commands below are for a computer on which the whole game has been built before (`web/Runtime` and `web/art` are there); on a new one, run the whole pipeline with `npm run build` instead.

```bash
git pull
npm install
npm run build:cards               # Card Assault, from tools/local/cards.mjs
node tools/build-namefont.mjs     # the emblem beside the names of members
npm run build:sr                  # the boost pads of the speeder bike tracks
npm run test:cards
npm start
```

Card Assault appears in the games portal once `web/assets/cards/cards.json` has been built. If it is missing there, run `npm run build:cards` again and reload the page. The database updates itself when the server starts.

</details>

<details>
<summary><b>More commands</b></summary>

| Command | What it does |
|---|---|
| `npm run offline` | The game alone, without accounts or a database |
| `npm run test:auth` | Attacks the account system, using a test database |
| `npm run test:rooms` | Checks that players see each other correctly |
| `npm run test:houses` | Checks that houses are kept, and only as their owner left them |
| `npm run test:duel` | Checks the duel rules, alone and between two accounts |
| `npm run test:cards` | Plays the decks of Card Assault against each other and checks the rules |
| `npm run test:combat` | Checks the rules of the ground battles and that every enemy has a place to stand |
| `npm run sim:sr` | Rides every speeder bike track without a browser and checks that each can be finished |
| `npm run player -- <name>` | Shows a player, or gives a title or administrator role |

</details>

<details>
<summary><b>Letting other people in</b></summary>

1. Put an HTTPS proxy such as Caddy or nginx in front. It has to pass on WebSocket connections.
2. In `.env`, set `PUBLIC_ORIGIN=https://your.address` and `TRUST_PROXY=1`. The server refuses to open itself to a network without HTTPS.
3. **Offer your source code.** If you changed Patina, the AGPL requires you to offer the changed source to everybody who uses your server. Point the "Source code" link in `web/home/index.html` at it.

</details>

## Project rules

These apply to this project, its website, its videos and any server we run.

- 📜 **AGPL.** All of Patina's code stays under the AGPL-3.0, with its source available to everybody who plays.
- 🏷️ **No borrowed branding.** No Star Wars names, logos or artwork in the project's name, website or promotion. The original is named only where it is needed to say what Patina works with.
- 💸 **No money.** No paid items, no donations, and no advertisements for commercial products.
- 🪙 **Credits only.** See below.
- 📦 **No game assets.** No models, textures, audio, game text or original binaries in this repository, its issues or its releases. One exception: the card table of Card Assault (`tools/local/cards.mjs`) has the original names and numbers of cards, and the text of one, beside our own rules and decks.
- 🤝 **Give back to Oxide.** New features are written so that they can be contributed to Oxide: see [CONTRIBUTING.md](CONTRIBUTING.md).
- 📣 **Mention Oxide** on the website and in every video.

These are the rules of this project, not extra license terms: the AGPL alone decides what you may do with the code. If you run your own server, we ask you to follow them too.

### Credits only

Patina has one currency: credits, earned by playing. The original's premium currency (Station Cash) is **not supported in any form**, not even as something to earn. Please don't ask for it, and don't send changes that add it.

The filter that keeps it out of the converted windows is not public for now, so that it cannot serve as a guide to the opposite. We want to settle this together with Oxide. Until then, the asset pipeline stops with an error instead of converting UI windows without the filter.

## Credits

### 🦀 Oxide

**[Oxide](https://github.com/soir20/oxide)** is an open source server emulator, written in Rust, for the original game client. Patina would not be what it is without the research of its authors and contributors. **Thank you!**

What comes from Oxide's settings and research, adapted for Patina:

| From Oxide | Where it is here |
|---|---|
| Item names and prices, item sets, minigame stages, credit rates | `tools/build-oxide.mjs`, `tools/build-sets.mjs`, `tools/oxide-items.json` |
| Duel rules, stages and opponents | `web/src/duel/rules.js`, `tools/duel-stages.json` |
| Who stands where in the rooms, passing ships | `web/src/people.js`, `web/src/flybys.js` |
| One lot's build area, furniture sizes | `web/src/house.js`, `tools/housing.mjs` |
| Speech bubble colours | `web/src/bubbles.js` |

Oxide is licensed under the AGPL-3.0, and so is everything adapted from it here. The adaptations were made in December 2026. Patina is a separate project: Oxide's authors have not endorsed it and are not responsible for its mistakes.

### Others

- [Three.js](https://threejs.org) r160, in `web/lib/three`, under the [MIT license](web/lib/three/LICENSE)
- The players who recorded the original game and wrote its fan wiki

## Use of AI

In the interest of transparency: Patina was developed with the help of AI. **Claude Opus 5.6** by Anthropic, used through [Claude Code](https://claude.com/claude-code), helped write the code, the tests, the documentation, and the website with its logo.

The project's direction, rules and decisions come from its maintainer. AI-generated code can contain mistakes: if you find one, please open an issue.

## License

Patina is free software under the **GNU Affero General Public License, version 3** ([LICENSE](LICENSE)). It comes without any warranty.

In short: you may use, change and share it. If you share it, or **let others use a changed version over a network**, you must offer them its complete source code under the same license.

The license covers Patina's code only. The original game, its characters, names and artwork belong to their owners.
