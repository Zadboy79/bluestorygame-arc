# Blue Story

A colorful voxel-style neighborhood defense game on Arc Testnet with three connected zones: Blue Street, Sunny Block and Violet Lane. Each zone is a large oval neighborhood with a main street, a central avenue and side alleys between the houses, plus its own house style, fences, trees, lamps, cars and atmosphere. The camera follows you, and a round minimap in the corner of the game shows the whole neighborhood, you and the zombies. Move with WASD or arrows, aim and shoot with the mouse (touch controls on mobile), and stop waves of zombies before they reach the front doors. Clear waves to unlock the next zone and walk through the road exit to reach it. Customize your character's colors, claim small USDC rewards, and post your best score to an onchain leaderboard.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Three large themed neighborhoods you can explore freely, a follow camera, a round minimap built into the game, and a circular iris transition between zones
- Zombies find their way through streets and alleys, and arrive from street ends and alley mouths (marked on the map)
- Waves from different directions in every zone (marked on the map edges), three zombie types, a street safety meter, and health pickups
- Music that shifts with the zone, sound effects for shooting, hits, defeats and waves, and a mute button
- USDC rewards: 0.05 USDC per wave cleared (up to 6 waves per zone claim), each zone claimable once per day, 0.30 USDC per wallet per day. Rewards are paid from a shared pool that anyone can top up; new personal-best submissions (0.05 USDC) also feed the pool
- Team Arc characters in the Customize screen: Sam, Bobbilee and Tim, in the game's voxel style, each with their own outfit. Your Primary, Secondary and Accent colors dress them, and the chosen character appears in the game with a name tag
- Create My Character (Customize): upload a PNG or JPG photo up to 5 MB, crop it to a square and turn it into a 16 by 16 pixel face on a voxel head, then choose skin tone, hair, outfit (jacket, hoodie, suit), accessory (Arc cap, glasses, none), a name and your colours. Your photo stays in your browser; saving onchain keeps only the small pixel face and your look for your wallet (gas only). It appears as the fifth Team Arc character in the game, the Hub, ARC CINEMA and the leaderboard.
- Sound: the Blue Night Hub has upbeat synthesized disco with crowd chatter and food stall sizzle; the three street zones have tense, quieter music with zombie groans, footsteps and a warning siren. Hub music and game music have separate volume sliders (gear button next to the speaker), and nothing plays until you press Play. In Architects Disco, click the DJ or press E near the booth for DJ Mode: louder music with stronger bass, a faster beat, faster lights and dancers.
- Weekly Tournament (Tournament tab): join each week (Monday 00:00 to Sunday 23:59 UTC) for 0.10 TEST USDC. All entry fees form one Prize Pool, shown live with the number of players. You earn Tournament Score by playing: cleared Waves, the three daily quests (+10 each, +50 for all three in a day, +100 for three full days in a row), Boss Raid damage and rank bonuses, and the Hub mini-games (Disco Dance and Arcade Shooting, +1 per hit, up to +20 a day each and +40 in all). A game server checks every award and signs it, the contract caps it per day, and you press Sync to save the signed points. At the end of the week the server works out the top 10 once and the contract pays 40%, 25%, 15% and 20% shared by ranks 4 to 10. Winners press Claim prize; unclaimed prizes and empty places stay in the Pool for the next week. Testnet only, test USDC has no real value.
- Boss Raid (weekends, UTC): one giant boss with 50 times the HP and one shared HP bar for up to four players, free to join. The server counts everyone's damage. Normal Wave combat stays solo.
- Battle Pass: 30-day seasons with 10 levels. Season Points come from playing, never from the Shop. Levels unlock hats, outfits, neon bullets and a sparkle trail (Outfit Shop in the Hub). Progress is kept in your browser.
- Shared Hub: other real players appear in Blue Night Hub with their characters, names and emotes, there is a player count and list, and everyone in ARC CINEMA watches the same moment of the video. If nobody else is online it is the townsfolk as before.
- The site opens on a landing page: the Blue Story logo, Sam, Bobbilee and Tim, a big PLAY button and a Connect button. PLAY starts a run on the Blue Street map at once, with no panel on top of it. You need a connected wallet on Arc Testnet to play: without one the map is greyed out and paused, and PLAY, Hub, Cinema and Shop open the wallet flow instead. The Blue Night Hub and ARC CINEMA are locked until your wallet clears Wave 1 on Blue Street (the unlock is saved for the wallet, in your browser and onchain); then "Hub unlocked!" and "ARC CINEMA unlocked!" appear and the Hub buttons open.
- Shop (testnet only, test USDC): Health Pack, Ammo Pack, Big Ammo Pack, Shield, Damage Boost, Speed Boost, and the Double Shot and Fast Gun unlocks. Payments go into the reward pool and purchases are saved onchain. Keys 5 and 6 use Health and Ammo; they are also used automatically when needed. A Shop kiosk stands next to the food stalls in the Hub.
- You have 100 HP. Bites and goo balls from Shooter Zombies (wave 2 and later: 2, 4, then 6 per wave) take 10 HP. At 0 HP the wave fails: Street safety -1, back to the start of Blue Street, nothing you earned is lost. Bosses fire two goo balls at once.
- Every wave ends with a boss zombie and its health bar. Zombies and bosses drop ammo, coins, safety and a double-score star. Food bought in the Hub gives one-wave buffs, extra lives and power ammo.
- Blue Night Hub (66 townsfolk, each with a unique look and name): a walkable neon seaside city (beach, bridge, Sun Wheel, Civic Towers, Architects Disco, Night Market, Outfit Shop, ARC CINEMA) reached from the Hub button on the title screen, or from the "Go to Hub to celebrate" prompt after clearing a wave. It is purely for fun: dance, cheer, say hi, wave, order a drink (animation only), and dress up with hats, outfits and shirt colors unlocked by your best score. No combat, no payments, no tokens. Ten food stalls (noodles, tacos, boba, desserts, pops, waffles, juice, dumplings, arcade, cafe) sell buffs for the next wave, paid with Score from your current run only. ARC CINEMA, south of the Arcade and Cafe: press E at the doors to go inside, E near a free seat to sit down: the camera moves in on the big screen and the Circle video "Arc Mainnet is Live Drone Show" from YouTube plays on it (free, with Play, Pause, a seek bar, Fullscreen and Leave; it only loads once you sit and stops when you stand up), the popcorn counter for a snack animation, and Esc to leave. Zoom, day/night and mute controls included
- Color customizer with palettes, saved in your browser or onchain (gas only; onchain stores the three colors)
- Onchain leaderboard showing each player's best score, USDC earned and colors
- Mobile-friendly layout with touch controls

## Tech stack

- React, Vite, TypeScript, Tailwind CSS, HTML canvas
- wagmi, viem, ConnectKit
- Solidity (Foundry) smart contract on Arc Testnet

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev
```

Other commands:

```bash
bun run check            # lint and typecheck
bun run contracts:build  # compile contracts
bun run contracts:test   # run contract tests
```

### Environment variables

- `VITE_BLUE_STORY_ADDRESS`: address of the deployed Blue Story leaderboard contract on Arc Testnet.
- `VITE_BLUE_STORY_DEPLOY_TX`: deployment transaction hash (informational).
- `VITE_ARC_SHOP_ADDRESS`: address of the deployed Shop contract on Arc Testnet. Every Shop payment goes into the Blue Story reward pool.
- `VITE_ARC_SHOP_DEPLOY_TX`: Shop deployment transaction hash (informational).
- `VITE_ARC_PROGRESS_ADDRESS`: address of the deployed progress contract on Arc Testnet. It keeps each wallet's Hub unlock onchain so it survives a new browser.
- `VITE_ARC_PROGRESS_DEPLOY_TX`: progress contract deployment transaction hash (informational).
- `VITE_ARC_CHARACTERS_ADDRESS`: address of the deployed character contract on Arc Testnet. It lets a wallet keep its custom character in any browser.
- `VITE_ARC_CHARACTERS_DEPLOY_TX`: character contract deployment transaction hash (informational).
- `VITE_ARC_TOURNAMENT_ADDRESS`: the weekly Tournament contract on Arc Testnet.
- `VITE_ARC_TOURNAMENT_DEPLOY_TX`: Tournament deployment transaction hash (informational).
- `VITE_GAME_SERVER_URL`: web address of the game server (for example the Render service). Without it the Tournament cannot sign points and the Hub stays solo.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio, optional outside it.

Posting a score needs a wallet with Arc Testnet USDC (it is also used for gas).

## Game server (Render)

`server/` is a small Node server for the Tournament scores and the shared Hub (testnet only). `render.yaml` describes it for Render's free plan. It answers `/health`, signs Tournament scores (`/api/attest`), serves the weekly leaderboard and the end-of-week result (`/api/leaderboard`, `/api/result`), and accepts WebSocket connections on `/hub` (shared Hub) and `/raid` (Boss Raid).

- Environment variables: `SIGNER_SECRET` (created by Render, never shown or committed), `TOURNAMENT_ADDRESS` (set in `render.yaml`), `PORT` (set by Render) and optionally `RPC_URL`. For local tests only: `BS_TEST=1`, `FORCE_RAID=1`, `RAID_HP`.
- Run locally: `cd server && bun install && SIGNER_SECRET=any-long-test-phrase node server.mjs`.
- A free Render service sleeps after 15 minutes without traffic and takes about a minute to wake up, so the server keeps no data of its own.
