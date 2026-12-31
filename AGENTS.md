# Blue Story

> Built with Arc Studio - money-powered apps in minutes

Project memory for future agents and humans.

---

## What This App Does

Voxel-style top-down zombie defense across three connected zones (Blue Street, Sunny Block, Violet Lane). Free to play. Players claim small USDC rewards for waves cleared and post best scores to an onchain leaderboard (best score, USDC earned, saved colors). Scores and waves are self-reported by the browser, so rewards are protected only by caps (see below).

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, canvas, WebAudio
- Web3: wagmi v2, viem v2, ConnectKit (injected wallet)
- Contracts: Solidity 0.8.28 + Foundry. `contracts/BlueStory.sol` (OpenZeppelin ReentrancyGuard, SafeERC20). No owner: nobody can withdraw the pool.
- Chain: Arc Testnet (5042002). Token: USDC `0x3600000000000000000000000000000000000000` (ERC-20 view, 6 decimals)

## Deployments

- BlueStory v2 on Arc Testnet: `0xd4a2cb600b0da37f0d9628daa928547eed9d49b3`. Read by the frontend from `VITE_BLUE_STORY_ADDRESS`.
- Rewards: 0.05 USDC per wave, max 6 waves per claim, each zone once per UTC day, 0.30 USDC per wallet per UTC day. Claims revert with PoolEmpty until the pool has USDC. Pool is funded by `fundPool` (anyone) and the 0.05 USDC fee on each new personal best.
- Earlier deployments with no frontend: BlueStory v1 `0xe9a600d7938dc1a497318cff58aed429f6aa0748`, Arc Duel `0xfbb7f4c03ea25ae6e4489baa86a23c3e8d911993`.

## Key Files

- `src/blue/layout.ts` - the oval neighborhood (2100x1700, viewport 960x600): 3 streets, a central avenue, 6 side alleys, 6 rows of fenced houses (28 per zone), spawn points on street ends and alley ends, zone exits at the ends of the main street. Pure geometry, shared by all zones.
- `src/blue/nav.ts` - 16px walkability grid and BFS distance fields (per door, and one for the player). Zombies walk straight when the line is clear, otherwise follow the field through alleys and gates.
- `src/blue/zones.ts` - the three zone definitions (themes, house palettes, generated trees, lamps, parked cars, extras, neighbors), collision `resolve`, lazy ground layer (`zoneBackground`, at most two cached). Moving any obstacle means re-running a pathing check: every spawn point and every door must stay reachable.
- `src/blue/houseArt.ts`, `propArt.ts` - per-theme house sprites, props and the world-size ground layer (oval, streets, alleys, tree line)
- `src/blue/render.ts`, `overlay.ts`, `radar.ts` - follow-camera drawing, iris zone transition, HUD, spawn markers, and the round minimap drawn inside the game view
- `src/blue/engine.ts` - game loop: camera, zones and transitions, per-zone waves, zombies targeting houses or the player (stuck sidestep), `snapshot()`
- `src/blue/characters.ts` - Team Arc characters (Sam, Bobbilee, Tim; Tim keeps the internal id `silence` so saved looks still load): `drawPlayer`, name tag, default colors, what each color dresses. Faces come from written descriptions only; skin and hair tones are the `SKIN` and `HAIR` tables at the top. The chosen character is `Look.character`, stored in localStorage only (the contract stores just the 3 colors).
- `src/blue/hub/` - the Blue Night Hub, lazy-loaded (`HubView.tsx` is the overlay, `HubEngine.ts` the walkable world, `hubMap.ts` layout/colliders/areas, `hubGround.ts` + `buildings.ts` + `hubArt.ts` art, `hubRender.ts` drawing and minimap, `hubNpcs.ts` where everyone stands, `cinemaRoom.ts` ARC CINEMA interior (seats, screen, popcorn, exit; scene switch lives in `HubEngine.scene`), `HubView.tsx` `ScreenPlayer` puts the one Arc video on the big screen once seated: YouTube video `eEqN6T0vhOc` through the IFrame Player API (controls hidden, our own Play, Pause, seek, mute, Fullscreen, Leave), created on sit and destroyed on stand-up, `citizen.ts` + `citizenArt.ts` unique townsfolk (9 hair styles, patterns, accessories, heights, idle animations, one name each; any two differ in at least 5 of 11 traits), `../menu.ts` stall menus and buffs (paid with run Score), `../foodIcons.ts` item icons, `cosmetics.ts` shop catalog unlocked by best score kept in localStorage). Opening it holds the run (`Engine.openHub` / `closeHub`); wave, score and rewards logic are untouched. Hub rules: no weapons (`drawPlayer(..., armed=false)`), no tokens, no payments, drink is animation only. `Look.hat` and `Look.outfit` are local cosmetics.
- `src/blue/audio.ts` - music per zone, sound effects, mute (persisted)
- `src/blue/Minimap.tsx` - zone route strip and status line; `Rewards.tsx` - rewards earned, claim, fund pool
- `src/blue/hooks.ts`, `lib.ts` - contract reads/writes, look storage (`bluestory:look`), palettes
- `src/blue/Customizer.tsx`, `GameView.tsx`, `BlueLeaderboard.tsx`, `BlueStory.tsx` - UI
- `src/lib/chain.ts` - chain id, USDC address, formatting helpers; `src/components/Header.tsx` - wallet, balance, network banner

## Share links

- Shared helpers live in `src/lib/share.ts`; keep `installShareSync()` in `src/main.tsx`.
- Never put secrets in URL paths or queries.

## To Run

```bash
bun install
bun run dev
```

## Shop (Part of the shop update)
- `contracts/ArcShop.sol` deployed on Arc Testnet at `0x06420e6151b1ef6c23866b325d9210ecab6ab786` (tx `0x52f05468d3397548d7891bf42b785a1394612750c0d9db5bd8cfcd8bacb7bbf8`). No owner. Each `buy` sends the USDC straight to the BlueStory pool (`0xd4a2cb600b0da37f0d9628daa928547eed9d49b3`) and records cumulative purchases per wallet. Use of consumables is counted in localStorage (`bluestory:shopUsed:<address>`), guns are permanent.
- `src/blue/shop/`: `shopLib.ts` (ABI, items, onchain inventory and buy hooks), `UsdcShop.tsx` (panel used by the Shop tab, the title button and the Hub kiosk), `inventory.ts` (plain inventory type the engine reads).
- Player HP is 100 (`MAX_HP`). Shooter Zombies and boss fire `EnemyShot`s (10 damage). HP 0 calls `waveFailed()`: safety -1, back to Blue Street start, Score kept.

## Landing page
- `src/App.tsx` shows `src/blue/Landing.tsx` first (`LandingHeroes.tsx` draws Sam, Bobbilee and Tim with the in-game characters). Only PLAY (and, once unlocked, the Enter Hub button on the Hub card) leaves it. No Hub or trailer button, nothing plays or loads on its own. The old big title panel on the game map is gone; in title mode the game shows only a small "Defend the street" button.
- The Hub and ARC CINEMA are locked until the connected wallet clears Wave 1. The unlock is per wallet: `src/blue/unlock.ts` saves it in localStorage (key `bluestory:hub:<address>`, plus a cookie backup) the moment Wave 1 is cleared, and `src/blue/progress.ts` also keeps it onchain in `contracts/ArcProgress.sol` (deployed at `0xcd5b6a4e9d231e644bf792ff1164d24ab5ef211e`, tx `0x6b12f78cf60900fd1f7ef60a68ab36ab734bf67e5f5fcbd31cde55c4bab2175a`; `unlockHub()` is gas only, no owner, the clear is reported by the browser). `useHubUnlock` is unlocked when any of: this browser's wallet key, the onchain record, or a reward claim for Blue Street today. `GameView.tsx` shows the unlock notice, saves it onchain automatically a moment later, and `HomeCards` has a "Save unlock to wallet" button if that was skipped.
- Wallet gate: `src/hooks/useWalletReady.ts` (connected + Arc Testnet) drives `src/blue/WalletGate.tsx` over the map, `Engine.locked` freezes the game, and Play, Hub, Cinema, Shop and the Shop tab all check it first.
- `src/blue/media/YouTubeScreen.tsx` is the one YouTube player (video `eEqN6T0vhOc`), used only by the ARC CINEMA screen.

## Custom character and DJ Mode
- Create My Character: `src/blue/CharacterCreator.tsx` (editor in Customize), `customChar.ts` (data model, drawing, onchain byte format), `faceTool.ts` (photo to 16x16 posterized face, all in the browser), `customChain.ts` (save and read). Saved locally under `bluestory:customLook`; onchain in `contracts/ArcCharacters.sol` at `0x3b0cf1962feeef64010c0fbcae78d65f7d984421` (tx `0x3e55c83f32e2b3321f47c6ca6008e850ea17ef098ab74a43403603d01407eb36`): `save(bytes)`, `get(address)`, gas only, no owner, blob max 1024 bytes.
- Sound: `src/blue/audio.ts` has separate Hub and game levels (`volHub`, `volGame`, saved in localStorage), tense game tracks, groan, footstep and warning sirens, Hub ambience, and `setDj`. `AudioSettings.tsx` holds the two sliders. DJ Mode lives in `hub/HubEngine.ts` (`dj`, `djBoost`, `discoClock`), the DJ citizen "DJ Neon" is made in `hub/hubNpcs.ts`, and it turns itself off when the player leaves the disco zone.
- Planned next (not built): Tournament (Part 2) and the shared multiplayer Hub (Part 4), both waiting on the signing game server and a host for the realtime server.

## Game server
- `server/server.mjs` plus `render.yaml` (Render free plan, rootDir `server`). `/health` shows the signer address; `/hub` is the WebSocket path for the shared Hub. The signing key is derived from `SIGNER_SECRET` (generated by Render), so the key never appears in code or chat. `.gitignore` keeps `.env` and keys out of Git.
- Not deployed yet: the user is setting up Render. Next: the Tournament contract (needs the signer address from `/health`) and the shared Hub (Part 4).

## Tournament, Raid, shared Hub
- Contract `contracts/ArcTournament.sol` at `0x505175b74f68747cb7eb6dd711c357f71b73eac0` (tx `0x7fc82106a745e6bfdaa9fcc1389ef08570f762958234367c6902d638aa200c16`), signer `0x73777B758bE028caA65bc2370fD183beA1cdBC4E` (the Render server). No owner. 57 Foundry tests in `contracts/test/ArcTournament.t.sol`. Scores are EIP-712 `Score` messages signed by the server; weekly top 10 is an EIP-712 `Result`. `finalize` carries unfilled prize shares to the open week at once; `rollover` moves expired unclaimed prizes after 21 days; a rolled week cannot be finalized.
- Server (`server/`, deployed on Render at https://blue-story-server.onrender.com): `attest.mjs` plausibility checks and caps, `sign.mjs`, `board.mjs` (leaderboard and result, stateless: everything is recomputed from the contract), `presence.mjs` (shared Hub and cinema clock), `raid.mjs` (weekend raid room, 1000 HP, 4 players), `chain.mjs` (read-only chain access). Push the repo to GitHub again after server changes; Render redeploys on commit.
- Client: `src/blue/tournament/` (`tLib`, `tHooks`, `pending` queue of signed points per wallet, `tracker` for daily quests and events, `pass` Battle Pass, `TournamentTab`, `PassBar`, `serverApi`), `src/blue/hub/multiplayer.ts` + `remoteDraw.ts` (shared Hub), `hub/minigames.ts` (Disco Dance, Arcade Shooting), `src/blue/raidNet.ts` and `Engine.startRaid` (Boss Raid).
- Points signed by the server are only valid on the UTC day they were earned (the contract checks the day), so the Tournament tab asks players to Sync before midnight UTC.
