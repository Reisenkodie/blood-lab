import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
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
for (const req of [
  "memory", "blood_alloc", "blood_free",
  "game_new", "game_new_seeded", "game_free", "game_reset",
  "game_action", "game_snapshot", "game_log",
  "game_fb_width", "game_fb_height", "game_set_ui_state", "game_tick", "game_render",
]) {
  assert.ok(exportNames.includes(req), `Missing export: ${req}`);
}

const instance = await WebAssembly.instantiate(mod, {});
const e = instance.exports;

const fbW = e.game_fb_width();
const fbH = e.game_fb_height();
assert.equal(fbW, 384);
assert.equal(fbH, 384);
const FB_BYTES = fbW * fbH * 4;

const SNAP_WORDS = 256;
const snapPtr = e.blood_alloc(SNAP_WORDS * 4, 16) >>> 0;
const LOG_CAP = 2048;
const logPtr = e.blood_alloc(LOG_CAP, 16) >>> 0;
const fbPtr = e.blood_alloc(FB_BYTES, 16) >>> 0;
assert.ok(snapPtr > 0 && logPtr > 0 && fbPtr > 0);
const dec = new TextDecoder("utf-8");

function readSnap(handle) {
  const words = e.game_snapshot(handle, snapPtr, SNAP_WORDS);
  assert.ok(words >= 149, `Expected >= 149 snapshot words, got ${words}`);
  const v = new Int32Array(e.memory.buffer, snapPtr, words);
  const enemyCount = v[148];
  const enemies = [];
  for (let i = 0; i < enemyCount; i++) {
    const b = 149 + i * 11;
    enemies.push({
      id: v[b], kind: v[b+1], x: v[b+2], y: v[b+3],
      hp: v[b+4], maxHp: v[b+5], alive: v[b+6] === 1,
      intentDir: v[b+7], intentActive: v[b+8] === 1,
      intentTx: v[b+9], intentTy: v[b+10],
    });
  }
  const seedLo = BigInt(v[14] >>> 0);
  const seedHi = BigInt(v[15] >>> 0);
  return {
    px: v[0], py: v[1], hp: v[2], maxHp: v[3], ap: v[4],
    room: v[5], turn: v[6], kills: v[7], score: v[8], status: v[9],
    shield: v[10], counterShove: v[11] === 1, relics: v[12] >>> 0,
    canUndo: v[13] === 1, seed: (seedHi << 32n) | seedLo,
    upgrades: [v[16], v[17], v[18]], totalRooms: v[19],
    tiles: Array.from(v.slice(20, 84)),
    telegraph: Array.from(v.slice(84, 148)),
    enemies,
  };
}

function readLog(handle) {
  const len = e.game_log(handle, logPtr, LOG_CAP);
  return dec.decode(new Uint8Array(e.memory.buffer, logPtr, len));
}

// 2. Seeded determinism check
const h1 = e.game_new_seeded(4242n);
const h2 = e.game_new_seeded(4242n);
const s1 = readSnap(h1);
const s2 = readSnap(h2);
assert.equal(s1.seed, 4242n);
assert.equal(s1.totalRooms, 5);
assert.deepEqual(s1.tiles, s2.tiles);
assert.equal(s1.px, s2.px);
assert.equal(s1.py, s2.py);
assert.equal(s1.enemies.length, 3);
assert.ok(s1.tiles.includes(2), "Expected pits in procedural room");
assert.ok(s1.tiles.includes(3), "Expected spikes in procedural room");
assert.ok(s1.tiles.includes(4), "Expected cracked floor in procedural room");
assert.ok(s1.tiles.includes(5), "Expected explosive barrels in procedural room");
assert.equal(e.game_free(h2), 1);

// 3. Guard (kind=6) grants +2 shield & enables Undo
assert.equal(s1.canUndo, false);
assert.equal(e.game_action(h1, 6, 0), 1);
const afterGuard = readSnap(h1);
assert.equal(afterGuard.shield, 2);
assert.equal(afterGuard.counterShove, true);
assert.equal(afterGuard.ap, 2);
assert.equal(afterGuard.canUndo, true);

// 4. Undo (kind=7) restores exact pre-turn state
assert.equal(e.game_action(h1, 7, 0), 1);
const afterUndo = readSnap(h1);
assert.equal(afterUndo.shield, 0);
assert.equal(afterUndo.counterShove, false);
assert.equal(afterUndo.ap, 3);
assert.equal(afterUndo.canUndo, false);
assert.ok(readLog(h1).includes("Rewound to start of Turn 1"));

// 5. EndTurn (kind=4) advances turn & clears shield
assert.equal(e.game_action(h1, 6, 0), 1);
assert.equal(e.game_action(h1, 4, 0), 1);
const turn2 = readSnap(h1);
assert.equal(turn2.turn, 2);
assert.equal(turn2.shield, 0);
assert.equal(turn2.ap, 3);

// 6. Reset with a new seed (9999n)
assert.equal(e.game_reset(h1, 9999n), 1);
const sNew = readSnap(h1);
assert.equal(sNew.seed, 9999n);
assert.equal(sNew.turn, 1);
assert.equal(sNew.room, 1);

// 7. Run 40 mixed actions with 0 traps
for (let i = 0; i < 40; i++) {
  const kind = i % 7;
  const dir = i % 4;
  e.game_action(h1, kind, dir);
  const st = readSnap(h1);
  assert.ok(st.ap >= 0 && st.ap <= 4);
  assert.ok(st.hp >= 0 && st.hp <= st.maxHp);
  assert.ok(st.shield >= 0 && st.shield <= 6);
  if (st.status === 3) e.game_action(h1, 8, 0);
  if (st.status === 1 || st.status === 2) break;
}

// 8. Blood RGBA Framebuffer Render Verification & 60-frame Benchmark
{
  const hr = e.game_new_seeded(2026n);
  e.game_set_ui_state(hr, 0, 3, 4);
  e.game_action(hr, 6, 0); // Guard -> spawns cyan shockwave + particles

  // Warmup
  for (let i = 0; i < 5; i++) {
    e.game_tick(hr, 16);
    const n = e.game_render(hr, fbPtr, FB_BYTES);
    assert.equal(n, FB_BYTES);
  }

  const FRAMES = 60;
  const t0 = performance.now();
  for (let i = 0; i < FRAMES; i++) {
    e.game_tick(hr, 16);
    const n = e.game_render(hr, fbPtr, FB_BYTES);
    assert.equal(n, FB_BYTES);
  }
  const elapsedMs = performance.now() - t0;
  const avgMs = elapsedMs / FRAMES;
  const eqFps = 1000 / avgMs;

  // Inspect pixel diversity & opaque alpha
  const pixels = new Uint8Array(e.memory.buffer, fbPtr, FB_BYTES);
  let nonZero = 0;
  const distinct = new Set();
  for (let i = 0; i < FB_BYTES; i += 4) {
    assert.equal(pixels[i + 3], 255, "Expected opaque alpha=255");
    const rgb = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
    if (rgb !== 0) nonZero++;
    if (distinct.size < 2000) distinct.add(rgb);
  }
  assert.ok(nonZero > 140000, `Expected rich non-zero pixels, got ${nonZero}`);
  assert.ok(distinct.size > 150, `Expected rich palette diversity, got ${distinct.size} colors`);
  console.log(`Blood WASM 384x384 render: ${avgMs.toFixed(2)} ms/frame (~${eqFps.toFixed(0)} FPS), ${distinct.size}+ distinct RGB colors`);
  e.game_free(hr);
}

// 9. Clean up
assert.equal(e.game_free(h1), 1);
assert.equal(e.game_free(h1), 0);
e.blood_free(snapPtr, SNAP_WORDS * 4, 16);
e.blood_free(logPtr, LOG_CAP, 16);
e.blood_free(fbPtr, FB_BYTES, 16);

console.log("ALL V4 WASM ABI + RENDERER TESTS PASSED (0 imports, 0 traps)!");
