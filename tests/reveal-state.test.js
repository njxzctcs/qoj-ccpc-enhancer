import assert from "node:assert/strict";
import { test } from "node:test";
import { clearRevealSnapshot, loadRevealSnapshot, saveRevealSnapshot } from "../src/data/reveal-state.js";

function storage() {
    const entries = new Map();
    return {
        getItem: (key) => entries.get(key) ?? null,
        setItem: (key, value) => entries.set(key, value),
        removeItem: (key) => entries.delete(key),
    };
}

test("reveal states survive same-tab reloads for the same contest and settings", () => {
    const store = storage();
    const settings = { enabled: true, need: 5, percentage: 20 };
    saveRevealSnapshot(store, 4607, settings, [{ id: 11, revealed: false }, { id: 12, revealed: true }], 1_000);
    assert.deepEqual([...loadRevealSnapshot(store, 4607, settings, 2_000)], [[11, false], [12, true]]);
    assert.equal(loadRevealSnapshot(store, 4608, settings, 2_000), null);
    assert.equal(loadRevealSnapshot(store, 4607, { ...settings, need: 6 }, 2_000), null);
    assert.equal(loadRevealSnapshot(store, 4607, { ...settings, enabled: false }, 2_000), null);
    assert.equal(loadRevealSnapshot(store, 4607, settings, 1_000 + 24 * 60 * 60 * 1000 + 1), null);
    clearRevealSnapshot(store, 4607);
    assert.equal(loadRevealSnapshot(store, 4607, settings, 2_000), null);
});

test("unavailable, corrupt, or invalid session storage cannot break the board", () => {
    const settings = { enabled: true, need: 5, percentage: null };
    const blocked = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };
    assert.equal(loadRevealSnapshot(blocked, 1, settings), null);
    assert.doesNotThrow(() => saveRevealSnapshot(blocked, 1, settings, []));
    assert.doesNotThrow(() => clearRevealSnapshot(blocked, 1));
    const store = storage();
    store.setItem("qoj-ccpc-enhancer-test:reveals:1", "{");
    assert.equal(loadRevealSnapshot(store, 1, settings), null);
});

