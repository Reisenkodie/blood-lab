import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const wasmBytes = await readFile(join(here, "tactics.wasm"));
const mod = new WebAssembly.Module(wasmBytes);

// 1. Verify zero external imports (completely self-contained WASM cdylib)
const imports = WebAssembly.Module.imports(mod);
assert.deepEqual(imports, [], "Expected zero WASM imports");

const exportNames = WebAssembly.Module.exports(mod).map((x) => x.name);
console.log("WASM exports:", exportNames.join(", "));
for (const req of ["memory", "blood_alloc", "blood_free", "game_new", "game_free", "game_reset", "game_action", "game_snapshot", "game_log"]) {
  assert.ok(exportNames.includes(req), `Missing export: ${req}`);
}

const instance = await WebAssembly.instantiate(mod, {});
const e = instance.exports;

// Allocate scratch buffers via Blood's WASM allocator
const SNAP_WORDS = 256;
const snapPtr = e.blood_alloc(SNAP_WORDS * 4, 16) >>> 0;
const LOG_CAP = 2048;
const logPtr = e.blood_alloc(LOG_CAP, 16) >>> 0;
assert.ok(snapPtr > 0 && logPtr > 0, "Allocations must return non-null pointers");

const decoder = new TextDecoder("utf-8");

function readSnap(handle) {
  const words = e.game_snapshot(handle, snapPtr, SNAP_WORDS);
  assert.ok(words >= 139, `Expected >= 139 snapshot words, got ${words}`);
  const view = new Int32Array(e.memory.buffer, snapPtr, words);
  const enemyCount = view[138];
  const enemies = [];
  for (let i = 0; i < enemyCount; i++) {
    const b = 139 + i * 9;
    enemies.push({
      id: view[b],
      kind: view[b + 1],
      x: view[b + 2],
      y: view[b + 3],
      hp: view[b + 4],
      maxHp: view[b + 5],
      alive: view[b + 6] === 1,
      intentDir: view[b + 7],
      intentActive: view[b + 8] === 1,
    });
  }
  return {
    px: view[0],
    py: view[1],
    hp: view[2],
    maxHp: view[3],
    ap: view[4],
    room: view[5],
    turn: view[6],
    kills: view[7],
    score: view[8],
    status: view[9],
    tiles: Array.from(view.slice(10, 74)),
    telegraph: Array.from(view.slice(74, 138)),
    enemies,
  };
}

function readLog(handle) {
  const len = e.game_log(handle, logPtr, LOG_CAP);
  return decoder.decode(new Uint8Array(e.memory.buffer, logPtr, len));
}

// 2. Create a game and verify Room 1 initial snapshot
const h = e.game_new();
assert.ok(h !== 0n, "game_new must return non-zero handle");

const s0 = readSnap(h);
assert.equal(s0.room, 1);
assert.equal(s0.px, 3);
assert.equal(s0.py, 5);
assert.equal(s0.hp, 6);
assert.equal(s0.ap, 3);
assert.equal(s0.status, 0);
assert.equal(s0.enemies.length, 3);
assert.ok(readLog(h).includes("The Pitfall Hall"));

// 3. Move North (0, dir=0) -> (3, 4), AP 3 -> 2
assert.equal(e.game_action(h, 0, 0), 1);
const s1 = readSnap(h);
assert.equal(s1.px, 3);
assert.equal(s1.py, 4);
assert.equal(s1.ap, 2);

// 4. Illegal move North into Pit at (3, 3) -> rejected (0), AP unchanged
assert.equal(e.game_action(h, 0, 0), 0);
const s2 = readSnap(h);
assert.equal(s2.px, 3);
assert.equal(s2.py, 4);
assert.equal(s2.ap, 2);

// 5. Leap North over Pit (3, 3) -> lands at (3, 2), AP 2 -> 0
assert.equal(e.game_action(h, 3, 0), 1);
const s3 = readSnap(h);
assert.equal(s3.px, 3);
assert.equal(s3.py, 2);
assert.equal(s3.ap, 0);

// 6. End Turn (kind=4) -> enemies move & lock telegraphs, turn -> 2, AP -> 3
assert.equal(e.game_action(h, 4, 0), 1);
const s4 = readSnap(h);
assert.equal(s4.turn, 2);
assert.equal(s4.ap, 3);

// 7. Reset game -> back to Room 1 Turn 1
assert.equal(e.game_reset(h), 1);
const s5 = readSnap(h);
assert.equal(s5.room, 1);
assert.equal(s5.turn, 1);
assert.equal(s5.px, 3);
assert.equal(s5.py, 5);
assert.equal(s5.ap, 3);

// 8. Free handle and scratch buffers cleanly
assert.equal(e.game_free(h), 1);
assert.equal(e.game_free(h), 0); // double-free safely returns false
e.blood_free(snapPtr, SNAP_WORDS * 4, 16);
e.blood_free(logPtr, LOG_CAP, 16);

console.log("ALL WASM ABI TESTS PASSED (0 imports, 0 traps)!");
