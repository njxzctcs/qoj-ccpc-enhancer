import assert from "node:assert/strict";
import { test } from "node:test";
import { getProblemStates, sortHeaderProblems } from "../src/domain/problems.js";

const solved = [100, 60, 1, 0, 100, 0];
const team = (name, type) => [0, 0, [name, 0, type, name], 1];

function standingsData(teams, solvedNames) {
    return {
        standings: teams,
        score: Object.fromEntries(solvedNames.map((name) => [name, { 0: solved }])),
        problems: [101],
        problemLabels: ["A"],
    };
}

test("fixed-count reveal and displayed passed count exclude both star-marked team types", () => {
    const data = standingsData([
        team("official", 0),
        team("imported", 3),
        team("other", 0),
        team("unofficial", 1),
        team("vp", 2),
    ], ["official", "imported", "unofficial", "vp"]);

    const before = structuredClone(data);
    const original = getProblemStates(data, { need: 3, percentage: null })[0];
    const filtered = getProblemStates(data, { need: 3, percentage: null, excludeUnofficial: true })[0];
    assert.equal(original.revealed, true);
    assert.equal(filtered.revealed, false);
    assert.equal(original.passedCount, 4);
    assert.equal(filtered.passedCount, 2);
    assert.deepEqual(data, before);

    // A type 3 imported team without a star is still counted.
    assert.equal(getProblemStates(data, { need: 2, percentage: null, excludeUnofficial: true })[0].revealed, true);
});

test("percentage reveal excludes unofficial teams from the denominator", () => {
    const teams = [team("official1", 0), team("imported", 3)];
    teams.push(...Array.from({ length: 3 }, (_, i) => team(`official${i + 2}`, 0)));
    teams.push(...Array.from({ length: 5 }, (_, i) => team(`vp${i}`, 2)));
    const data = standingsData(teams, ["official1", "imported"]);

    assert.equal(getProblemStates(data, { percentage: 40 })[0].revealed, false);
    assert.equal(getProblemStates(data, { percentage: 40, excludeUnofficial: true })[0].revealed, true);
});

test("percentage reveal excludes unofficial teams from the numerator", () => {
    const teams = Array.from({ length: 5 }, (_, i) => team(`official${i}`, i === 0 ? 3 : 0));
    teams.push(...Array.from({ length: 5 }, (_, i) => team(`vp${i}`, i % 2 === 0 ? 1 : 2)));
    const data = standingsData(teams, Array.from({ length: 5 }, (_, i) => `vp${i}`));

    assert.equal(getProblemStates(data, { percentage: 40 })[0].revealed, true);
    assert.equal(getProblemStates(data, { percentage: 40, excludeUnofficial: true })[0].revealed, false);
    assert.equal(getProblemStates(data, { percentage: 40, excludeUnofficial: true })[0].passedCount, 0);
});

test("existing zero-threshold and disabled-condition semantics stay unchanged", () => {
    const data = standingsData([team("vp", 2)], ["vp"]);
    assert.equal(getProblemStates(data, { percentage: 20, excludeUnofficial: true })[0].revealed, true);
    assert.equal(getProblemStates(data, { need: null, percentage: null, excludeUnofficial: true })[0].revealed, false);
    assert.equal(getProblemStates(data, { need: 1, percentage: null, excludeUnofficial: true })[0].revealed, false);
});

test("unrevealed headers sort by the same official-only counts", () => {
    const teams = [team("official1", 0), team("official2", 3), team("unofficial1", 1), team("unofficial2", 2)];
    const data = {
        standings: teams,
        score: {
            official1: { 0: solved, 1: solved },
            official2: { 0: solved },
            unofficial1: { 1: solved },
            unofficial2: { 1: solved },
        },
        problems: [101, 102],
        problemLabels: ["A", "B"],
    };
    const settings = { need: null, percentage: null };
    assert.deepEqual(sortHeaderProblems(getProblemStates(data, settings)).map((problem) => problem.label), ["B", "A"]);
    assert.deepEqual(
        sortHeaderProblems(getProblemStates(data, { ...settings, excludeUnofficial: true })).map((problem) => problem.label),
        ["A", "B"],
    );
});

