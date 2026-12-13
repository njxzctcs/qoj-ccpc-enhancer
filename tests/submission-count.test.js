import assert from "node:assert/strict";
import { test } from "node:test";
import { getSubmissionCount } from "../src/domain/problems.js";

test("submission totals match +, +x, and -x scoreboard notation", () => {
    const plus = [100, 60, 1, 0, 100, 0];
    const plusTwo = [100, 60, 2, 2, 100, 0];
    const minusThree = [0, 0, 3, 2, 100, 0];

    assert.deepEqual([plus, plusTwo, minusThree].map(getSubmissionCount), [1, 3, 3]);
    assert.equal([plus, plusTwo, minusThree].reduce((sum, score) => sum + getSubmissionCount(score), 0), 7);
});

test("unavailable or invalid counts are not treated as zero", () => {
    for (const base of [undefined, null, -1, 0.5, "2", NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
        assert.equal(getSubmissionCount([0, 0, 3, base, 100, 0]), null);
    }
    assert.equal(getSubmissionCount(null), null);
});

