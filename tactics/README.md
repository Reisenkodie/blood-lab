# Blood Tactics

An *Into the Breach*-inspired turn-based tactical grid skirmish game written in **Blood 0.0.20**, compiled to both a native terminal binary and a zero-import WebAssembly (`cdylib`) module for the browser.

## Gameplay

Battle through **3 escalating 8×8 rooms** (*The Pitfall Hall*, *Spike Gauntlet*, *The Crucible*) with **3 Action Points (AP)** per turn and **6 Max HP** (+2 HP healed between rooms):

| Ability | Cost | Effect |
|---|---:|---|
| **Move** | 1 AP | Move 1 orthogonal tile (blocked by Walls `#`, Pits `O`, and enemies). |
| **Strike** | 1 AP | Melee attack an adjacent enemy for **2 damage**. |
| **Shove** | 1 AP | Hit an adjacent enemy for **1 damage** and knock them back 1 tile: **Pit `O`** = instant kill (+150 pts), **Spikes `^`** = +2 hazard dmg, **Wall `#`** or **Enemy** = +1 collision dmg (damages bumped enemy too). |
| **Leap** | 2 AP | Jump 2 tiles orthogonally over pits, spikes, or enemies onto an open tile (cannot jump through walls). |
| **End Turn** | 0 AP | Enemies execute their locked-in telegraphed attacks from their *current* positions, then advance and lock new telegraphs. |

**Telegraphs & Friendly Fire:** Living enemies lock their attack direction before your turn (Grunts: 2 dmg melee, Lancers: 2 dmg 2-tile piercing line, Brutes: 3 dmg heavy slam). Shoving an enemy shifts their locked attack—letting you dodge or redirect enemy attacks into **friendly fire**!

## How to Run & Play

### Terminal (Native)
```bash
cd tactics
blood build tactics.main --release -o tactics-cli
./tactics-cli
```
Commands: `w/a/s/d` (Move), `fw/fa/fs/fd` (Strike), `pw/pa/ps/pd` (Shove), `lw/la/ls/ld` (Leap), `e` (End Turn), `r` (Restart), `q` (Quit). Works both interactively (with ANSI color) and with piped stdin.

### Browser (WebAssembly `cdylib`)
```bash
cd tactics
./web/build.sh          # builds web/tactics.wasm (zero-import cdylib)
node web/test_wasm.mjs  # verifies exports, memory, actions & invariants in Node.js
python3 -m http.server -d web 8080
# open http://localhost:8080
```

## Blood Features Showcased

- **Typed Effects (`needs` / `provide`):** Simulation logic depends on a custom `EventSink` service (`NullSink` for headless/WASM), and CLI I/O uses `std.sys.Stdio`—verified deterministically via `std.sys.Stdio.Capture` in tests.
- **Property-Based Testing (`verify.property` + `std.Tape`):** 120 randomized multi-step action sequences verify AP bounds, HP non-underflow, terrain legality, non-overlapping entities, and Victory/Defeat exclusivity.
- **Built-in Model Checking (`pkg/verify`):** Exhaustively explores a bounded 4×4 tactical skirmish state machine to prove all safety invariants (`.Proved`), plus a planted pit-survival bug test confirming the checker catches regressions (`.Violated`).
- **Zero-Import WebAssembly `cdylib`:** Uses `@export("game_*")` and `std.hot.box_new<Game>` / `try_box_take` / `box_put` / `try_box_drop` with flat `i32`/`u8` snapshot buffers and `blood_alloc` / `blood_free`.

## Measured Metrics (Blood 0.0.20, Linux x86_64)

| Metric | Value |
|---|---|
| `blood check` (cold, fresh DB) | **1,285 ms** |
| `blood check` (warm cached) | **8 ms** |
| `blood lint` (warm) | **8 ms** (0 findings in `tactics/`) |
| `blood test` (12 tests: unit + 120-trial PBT + `verify` proofs) | **1,371 ms** total (PBT: 4 ms, `verify` proof: 1 ms native) |
| Native release build (`tactics-cli`) | **1,945 ms** · **178,376 bytes** (174.2 KB) |
| WASM `cdylib` build (`web/tactics.wasm`) | **2,031 ms** · **66,542 bytes** raw (65.0 KB) · **24,427 bytes** gzipped (23.9 KB) · **0 imports** |
