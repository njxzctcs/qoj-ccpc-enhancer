import assert from "node:assert/strict";
import { test } from "node:test";
import { getDisplayRanks, getVisibleStandings } from "../src/domain/team-types.js";

const row = (id, type, rank, nickname = id) => [0, 0, [id, 1500, type, nickname], rank];

test("showing only my unofficial entry keeps official and imported teams and preserves ranks", () => {
    const standings = [
        row("official", 0, 1),
        row("someone-else", 1, 2, "same display name"),
        row("own-vp", 2, 3, "same display name"),
        row("imported", 3, 4),
        row("other-vp", 2, 5),
    ];
    const before = structuredClone(standings);
    assert.equal(getVisibleStandings(standings, "own-vp", false), standings);
    assert.deepEqual(
        getVisibleStandings(standings, "own-vp", true).map((entry) => [entry[2][0], entry[3]]),
        [["official", 1], ["own-vp", 3], ["imported", 4]],
    );
    assert.deepEqual(standings, before);
});

test("the current account can be either kind of unofficial team", () => {
    const standings = [row("own", 1, 1), row("other", 2, 2), row("official", 0, 3)];
    assert.deepEqual(getVisibleStandings(standings, "own", true).map((entry) => entry[2][0]), ["own", "official"]);
    standings[0][2][2] = 2;
    assert.deepEqual(getVisibleStandings(standings, "own", true).map((entry) => entry[2][0]), ["own", "official"]);
});

test("an unavailable login name does not mistakenly identify another team as the user's own", () => {
    const standings = [row("", 1, 1), row("own", 2, 2), row("official", 0, 3)];
    for (const myName of [undefined, null, ""]) {
        assert.deepEqual(getVisibleStandings(standings, myName, true).map((entry) => entry[2][0]), ["official"]);
    }
});

test("filtered teams are removed from ranks while QOJ ties remain ties", () => {
    const standings = [
        row("other-first", 1, 1),
        row("official-a", 0, 2),
        row("other-tied", 2, 2),
        row("own-vp", 2, 2),
        row("official-b", 0, 5),
        row("other-middle", 1, 6),
        row("imported", 3, 7),
    ];
    const before = structuredClone(standings);
    const visible = getVisibleStandings(standings, "own-vp", true);
    assert.deepEqual(getDisplayRanks(visible, true), [1, 1, 3, 4]);
    assert.deepEqual(getDisplayRanks(visible, false), [2, 2, 5, 7]);
    assert.deepEqual(getDisplayRanks([], true), []);
    assert.deepEqual(standings, before);
});

test("recalculated ranks are continuous across a 100-row page boundary", () => {
    const standings = Array.from({ length: 102 }, (_, index) => row(`t${index}`, 0, index + 11));
    standings[100][3] = standings[99][3];
    assert.deepEqual(getDisplayRanks(standings, true).slice(98), [99, 100, 100, 102]);
});

