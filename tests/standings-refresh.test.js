import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchStandingsPage, parseStandingsHtml } from "../src/data/standings-refresh.js";

const standings = [[1, 60, ["vp", 1500, 2, 'Name; score={"forged":true}'], 1]];
const score = { vp: { 0: [100, 60, 123, 0, 100, 0] } };
const problems = [101];
const problemLabels = ["A"];

function makeHtml() {
    return `<html><script>
        const ignored = 'standings=[]; score={"forged":true}';
        /* problems=[]; */
        window.standings = ${JSON.stringify(standings)}; var score=${JSON.stringify(score)};
        let problems=${JSON.stringify(problems)}; const problems_id=${JSON.stringify(problemLabels)};
        my_name="vp"; external=false; finalized=1; show_medals=true; standings_version=2;
        function unrelated() { let score = 0; }
        globalThis.shouldNeverExecute = true;
    </script></html>`;
}

test("refresh data is parsed as JSON without executing page scripts or matching text inside names", () => {
    const data = parseStandingsHtml(makeHtml());
    assert.deepEqual(data, {
        standings, score, problems, problems_id: problemLabels,
        my_name: "vp", external: false, finalized: 1, show_medals: true, standings_version: 2,
    });
    assert.equal(globalThis.shouldNeverExecute, undefined);
});

test("missing, malformed or unexpected page data is rejected", () => {
    for (const html of [
        "<html><body>Sign in</body></html>",
        "<script>standings=[]; score=[]; problems=[]; problems_id=[];</script>",
        "<script>standings=[[0,0,null,1]]; score={}; problems=[]; problems_id=[];</script>",
        "<script>standings=[[; score={}; problems=[]; problems_id=[];</script>",
    ]) {
        assert.throws(() => parseStandingsHtml(html));
    }
});

test("refresh requests the same page with same-origin credentials and rejects HTTP errors", async () => {
    const controller = new AbortController();
    let request;
    const data = await fetchStandingsPage("https://qoj.ac/contest/4607/standings", async (url, options) => {
        request = { url, options };
        return { ok: true, text: async () => makeHtml() };
    }, controller.signal);
    assert.equal(request.url, "https://qoj.ac/contest/4607/standings");
    assert.equal(request.options.method, "GET");
    assert.equal(request.options.credentials, "same-origin");
    assert.equal(request.options.cache, "no-store");
    assert.equal(request.options.signal, controller.signal);
    assert.deepEqual(data.standings, standings);
    await assert.rejects(
        fetchStandingsPage("https://qoj.ac/contest/4607/standings", async () => ({ ok: false, status: 403 })),
        /HTTP 403/,
    );
});

