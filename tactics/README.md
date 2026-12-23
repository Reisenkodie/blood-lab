# Blood Tactics (v2)

A seeded *Into the Breach*-style roguelike tactical grid skirmish game written in **Blood 0.0.20**, compiled to both a native ANSI terminal binary and a **zero-import WebAssembly (`cdylib`)** browser build.

## What's in v2

- **Seeded 5-Room Ascent + Boss:** Deterministic SplitMix64 procedural generation (with BFS connectivity checks) builds Rooms 1–4 from any `u64` seed, culminating in **Room 5: Sanctum of the Iron Warden** (10 HP boss with 2-tile charge-slam + flanking shockwave, plus Lancer & Bomber minions).
- **6 Abilities + Undo Turn:**
  - **Move** (1 AP), **Strike** (1 AP, 2 dmg — also detonates barrels), **Shove** (1 AP, 1 dmg + knockback into hazards/barrels/enemies), **Leap** (2 AP, jump 2 tiles over pits/spikes/barrels/enemies).
  - **Grapple** (1 AP, range 3 orthogonal LoS): pulls an enemy 1–2 tiles toward you (into pits, spikes, or barrels!) or yanks/detonates a barrel.
  - **Guard** (1 AP): +2 Shield until next turn and **counter-shoves** adjacent melee attackers back 1 tile.
  - **Undo Turn** (0 AP): rewinds to the exact start-of-turn snapshot before `End Turn`.
- **Interactive Terrain Combos:**
  - **Explosive Barrels (`*`):** Detonate in a 3×3 blast (2 dmg + radial knockback) and **chain-react** into adjacent barrels via a bounded worklist.
  - **Cracked Floors (`~`):** Collapse into **Pits (`O`)** when vacated or blasted!
- **5 Enemy Archetypes:** Grunt, Lancer (2-tile piercing line), Brute (3-dmg slam), **Bomber** (telegraphed `+` cross-blast for friendly-fire setups), and **The Iron Warden** (boss).
- **Between-Room Relic Upgrades (Choose 1 of 3):** *Heavy Boots* (Shove 2 tiles), *Bloodthirst* (+1 AP on first kill each turn), *Spring Coil* (Leap costs 1 AP), *Long Chain* (Grapple range 5), *Blast Master* (+1 collision & barrel dmg), *Iron Plating* (+2 Max HP & heal +3).

## How to Run & Play

### Terminal (Native)
```bash
cd tactics
blood build tactics.main --release -o tactics-cli
./tactics-cli
```
Commands: `w/a/s/d` (Move), `fw..d` (Strike), `pw..d` (Shove), `lw..d` (Leap), `gw..d` (Grapple), `b` (Guard), `u` (Undo), `e` (End Turn), `1/2/3` (Relic Pick), `seed N`, `r` (Restart), `q` (Quit).

### Browser (WebAssembly `cdylib`)
```bash
cd tactics
./web/build.sh          # builds web/tactics.wasm (0 external imports)
node web/test_wasm.mjs  # verifies seeded runs, abilities, undo & invariants in Node.js
python3 -m http.server -d web 8080
# open http://localhost:8080
```

## Verification & Metrics (v1 vs v2, Blood 0.0.20, Linux x86_64)

| Metric | v1 (3 static rooms) | v2 (5-room roguelike + boss) |
|---|---:|---:|
| `blood check` (cold, fresh DB) | 1,285 ms | **1,307 ms** |
| `blood lint` (local `tactics/`) | 0 findings | **0 findings** |
| `blood test` total | 1,371 ms (12 tests) | **664 ms (13 tests)** |
| Property tests (`std.Tape`) | 120 trials (4 ms) | **220 seeds (28 ms) + 150 runs (10 ms)** |
| `pkg/verify` model checking | 4×4 core (1 ms) | **4×4 v2: barrels, chains, cracked, guard, grapple, undo (1 ms)** |
| Native release binary (`tactics-cli`) | 178,376 B (174.2 KB) · 1,945 ms | **215,608 B (210.6 KB) · 2,900 ms** |
| WASM `cdylib` (`web/tactics.wasm`) | 66,542 B raw / 24,427 B gz · 0 imports | **90,841 B raw / 33,197 B gz · 0 imports** |
