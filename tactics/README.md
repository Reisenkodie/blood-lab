# Blood Tactics (v3)

A seeded *Into the Breach*-style roguelike tactical grid skirmish game written in **Blood 0.0.20**, compiled to both a native ANSI terminal binary and a **zero-import WebAssembly (`cdylib`)** browser build.

## What's new in v3: AI & threat overhaul

Enemies used to spend a whole turn either moving *or* attacking, so a careful player could kite them and win without taking damage. Now every enemy **moves and locks a new telegraph in the same enemy phase**:

- **Move + Telegraph:** After locked attacks resolve, each surviving enemy repositions (Grunt/Lancer/Warden up to 2 tiles, Brute/Bomber 1) using BFS pathing around walls, pits and hazards, then immediately locks its attack for your next turn. Enemies prefer tiles that let them attack now, cover escape squares other enemies don't already threaten, and approach from a different side (flanking).
- **Wider attack patterns:** Grunt melee (2 dmg); **Lancer 3-tile piercing line** (2); **Brute 3-wide frontal cleave** (3); **Bomber `+` cross-blast** centered on your tile (2); Warden 3-tile charge line (3) plus 2-dmg flanking shockwave.
- **Iron Warden Phase 2:** At 6 HP or less the boss (now 12 HP) enrages once and summons a Grunt or Lancer reinforcement. Undo restores the enrage flag.
- **Tougher encounters:** Room 2 always has a Brute, Room 4 adds a second Brute, the boss room adds a Grunt; Lancers have 3 HP.
- **Readable telegraphs:** CLI shows the total incoming damage per tile; the browser shows total incoming damage and highlights tiles with 4+ damage with an orange ring. Enemy panels name each pattern (MELEE / LINE BEAM / CLEAVE / CROSS-BLAST / CHARGE-SLAM).

Measured with the WASM build (Node): an idle player dies on 30/30 seeds within 4 turns, and every enemy phase left telegraphed threats on the board.

## Carried over from v2

- **Seeded 5-Room Ascent + Boss:** Deterministic SplitMix64 procedural generation (with BFS connectivity checks) builds Rooms 1–4 from any `u64` seed, culminating in **Room 5: Sanctum of the Iron Warden** (boss with 3-tile charge line + flanking shockwave, plus Lancer, Bomber & Grunt minions).
- **6 Abilities + Undo Turn:**
  - **Move** (1 AP), **Strike** (1 AP, 2 dmg — also detonates barrels), **Shove** (1 AP, 1 dmg + knockback into hazards/barrels/enemies), **Leap** (2 AP, jump 2 tiles over pits/spikes/barrels/enemies).
  - **Grapple** (1 AP, range 3 orthogonal LoS): pulls an enemy 1–2 tiles toward you (into pits, spikes, or barrels!) or yanks/detonates a barrel.
  - **Guard** (1 AP): +2 Shield until next turn and **counter-shoves** adjacent melee attackers back 1 tile.
  - **Undo Turn** (0 AP): rewinds to the exact start-of-turn snapshot before `End Turn`.
- **Interactive Terrain Combos:**
  - **Explosive Barrels (`*`):** Detonate in a 3×3 blast (2 dmg + radial knockback) and **chain-react** into adjacent barrels via a bounded worklist.
  - **Cracked Floors (`~`):** Collapse into **Pits (`O`)** when vacated or blasted!
- **5 Enemy Archetypes:** Grunt, Lancer, Brute, **Bomber**, and **The Iron Warden** (boss); see the v3 patterns above.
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
node web/test_wasm.mjs  # verifies seeded runs, abilities, undo & v3 move+telegraph AI in Node.js
python3 -m http.server -d web 8080
# open http://localhost:8080
```

## Verification & Metrics (v1 vs v2 vs v3, Blood 0.0.20, Linux x86_64)

| Metric | v1 (3 static rooms) | v2 (5-room roguelike + boss) | v3 (AI & threat overhaul) |
|---|---:|---:|---:|
| `blood check` (cold, fresh DB) | 1,285 ms | **1,307 ms** | 1,278 ms |
| `blood lint` (local `tactics/`) | 0 findings | **0 findings** | 0 findings |
| `blood test` total | 1,371 ms (12 tests) | **664 ms (13 tests)** | 1,487 ms (17 tests) |
| Property tests (`std.Tape`) | 120 trials (4 ms) | **220 seeds (28 ms) + 150 runs (10 ms)** | — |
| `pkg/verify` model checking | 4×4 core (1 ms) | **4×4 v2: barrels, chains, cracked, guard, grapple, undo (1 ms)** | — |
| Native release binary (`tactics-cli`) | 178,376 B (174.2 KB) · 1,945 ms | **215,608 B (210.6 KB) · 2,900 ms** | 229,448 B (224.1 KB) · 2,109 ms |
| WASM `cdylib` (`web/tactics.wasm`) | 66,542 B raw / 24,427 B gz · 0 imports | **90,841 B raw / 33,197 B gz · 0 imports** | 95,974 B raw / 36,065 B gz · 0 imports |
