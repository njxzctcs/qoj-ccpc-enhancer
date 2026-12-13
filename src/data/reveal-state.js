const snapshotMaxAgeMs = 24 * 60 * 60 * 1000;

function snapshotKey(id) {
    return `qoj-ccpc-enhancer-test:reveals:${id}`;
}

function settingsSignature(settings) {
    return JSON.stringify([settings.need, settings.percentage]);
}

export function loadRevealSnapshot(storage, id, settings, now = Date.now()) {
    if (storage === null || !settings.enabled) return null;
    try {
        const raw = storage.getItem(snapshotKey(id));
        if (raw === null) return null;
        const snapshot = JSON.parse(raw);
        if (snapshot.version !== 1 || snapshot.signature !== settingsSignature(settings) ||
            !Number.isFinite(snapshot.time) || now - snapshot.time < 0 || now - snapshot.time > snapshotMaxAgeMs ||
            !Array.isArray(snapshot.states) ||
            !snapshot.states.every((entry) => Array.isArray(entry) && entry.length === 2 &&
                (typeof entry[0] === "string" || Number.isFinite(entry[0])) && typeof entry[1] === "boolean")) {
            return null;
        }
        return new Map(snapshot.states);
    } catch {
        return null;
    }
}

export function saveRevealSnapshot(storage, id, settings, states, now = Date.now()) {
    if (storage === null) return;
    try {
        storage.setItem(snapshotKey(id), JSON.stringify({
            version: 1,
            signature: settingsSignature(settings),
            time: now,
            states: states.map((problem) => [problem.id, problem.revealed]),
        }));
    } catch {
        // Browsers may deny session storage; in-memory detection remains available.
    }
}

export function clearRevealSnapshot(storage, id) {
    if (storage === null) return;
    try {
        storage.removeItem(snapshotKey(id));
    } catch {
        // A denied storage operation should not prevent standings from rendering.
    }
}

