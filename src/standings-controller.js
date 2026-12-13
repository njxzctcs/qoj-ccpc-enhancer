import { getContestPhase } from "./data/phase.js";
import { getStandingsData } from "./data/standings.js";
import { fetchStandingsPage } from "./data/standings-refresh.js";
import { clearRevealSnapshot, loadRevealSnapshot, saveRevealSnapshot } from "./data/reveal-state.js";
import { renderCcpcStandings } from "./ui/standings-table.js";
import { removeUnrevealedNotice } from "./ui/standings-notice.js";
import { sendDesktopNotification } from "./ui/desktop-notifications.js";

const refreshTimeoutMs = 30_000;

export function createStandingsController(contestPage, initialSettings) {
    if (document.querySelector("#standings") === null || typeof window.showStandings !== "function") {
        console.warn("[QOJ CCPC Enhancer] QOJ 原榜或榜单容器不可用");
        return null;
    }

    const showOriginal = window.showStandings.bind(window);
    let settings = initialSettings;
    let lastPhase;
    let applied = false;
    let unlockAnnounced = false;
    let sessionStorage = null;
    try {
        sessionStorage = window.sessionStorage;
    } catch {
        // The board continues to work when storage is blocked.
    }
    let previousRevealStates = loadRevealSnapshot(sessionStorage, contestPage.id, settings);
    let refreshInFlight = false;
    let refreshPending = false;
    let lastRefreshAttempt = Date.now();
    let stopped = false;
    let activeRequest = null;

    function restoreOriginal() {
        try {
            showOriginal();
            applied = false;
        } catch (error) {
            console.error("[QOJ CCPC Enhancer] 恢复原榜失败", error);
        } finally {
            removeUnrevealedNotice();
        }
    }

    function refresh({ compareReveals = false, dataChanged = false } = {}) {
        lastPhase = getContestPhase();

        if (lastPhase === "running") {
            unlockAnnounced = false;
        } else if (settings.enabled && lastPhase === "frozen" && !unlockAnnounced) {
            sendDesktopNotification("榜单已解锁");
            unlockAnnounced = true;
        }

        if (!settings.enabled || lastPhase !== "running") {
            if (applied || (settings.enabled && dataChanged)) {
                restoreOriginal();
            }
            previousRevealStates = null;
            clearRevealSnapshot(sessionStorage, contestPage.id);

            if (settings.enabled && lastPhase === null) {
                console.warn("[QOJ CCPC Enhancer] 无法识别比赛阶段，保留原榜");
            }

            return;
        }

        const standingsData = getStandingsData();

        if (standingsData === null) {
            console.warn("[QOJ CCPC Enhancer] 榜单数据缺失或格式不正确");

            if (applied) {
                restoreOriginal();
            }
            previousRevealStates = null;
            clearRevealSnapshot(sessionStorage, contestPage.id);

            return;
        }

        try {
            const problemStates = renderCcpcStandings(contestPage, standingsData, settings);
            applied = true;
            if (compareReveals && previousRevealStates !== null) {
                for (const problem of problemStates) {
                    if (problem.revealed && previousRevealStates.get(problem.id) === false) {
                        sendDesktopNotification(`${problem.label}题已解开`);
                    }
                }
            }
            previousRevealStates = new Map(problemStates.map((problem) => [problem.id, problem.revealed]));
            saveRevealSnapshot(sessionStorage, contestPage.id, settings, problemStates);
        } catch (error) {
            console.error("[QOJ CCPC Enhancer] 渲染 CCPC 榜单失败", error);
            restoreOriginal();
            previousRevealStates = null;
            clearRevealSnapshot(sessionStorage, contestPage.id);
        }
    }

    async function pollStandings() {
        if (stopped || !settings.enabled || typeof window.fetch !== "function") {
            return;
        }
        if (refreshInFlight) {
            refreshPending = true;
            return;
        }

        refreshInFlight = true;
        lastRefreshAttempt = Date.now();
        activeRequest = typeof window.AbortController === "function" ? new window.AbortController() : null;
        const timeoutId = activeRequest === null ? null : window.setTimeout(() => activeRequest?.abort(), refreshTimeoutMs);
        try {
            const data = await fetchStandingsPage(window.location.href, window.fetch.bind(window), activeRequest?.signal);
            if (!settings.enabled) return;

            const scrollX = window.scrollX;
            const scrollY = window.scrollY;
            Object.assign(window, data);
            refresh({ compareReveals: true, dataChanged: true });
            if ((scrollX || scrollY) && typeof window.scrollTo === "function") {
                window.scrollTo(scrollX, scrollY);
            }
        } catch (error) {
            console.warn("[QOJ CCPC Enhancer] 自动刷新榜单失败，将在下次重试", error);
        } finally {
            if (timeoutId !== null) window.clearTimeout(timeoutId);
            activeRequest = null;
            refreshInFlight = false;
            const shouldRefreshAgain = refreshPending && settings.enabled && !stopped;
            refreshPending = false;
            if (shouldRefreshAgain) void pollStandings();
        }
    }

    function refreshIfOverdue() {
        if (!stopped && settings.enabled && document.visibilityState === "visible" &&
            Date.now() - lastRefreshAttempt >= settings.refreshIntervalSeconds * 1000) {
            void pollStandings();
        }
    }

    const statusCard = document.querySelector(".uoj-content .card.border-info");

    let observer = null;
    if (statusCard !== null) {
        observer = new window.MutationObserver(() => {
            if (getContestPhase() !== lastPhase) {
                refresh();
            }
        });
        observer.observe(statusCard, { childList: true, characterData: true, subtree: true });
    }

    refresh({ compareReveals: true });
    let refreshTimerId = window.setInterval(pollStandings, settings.refreshIntervalSeconds * 1000);
    document.addEventListener("visibilitychange", refreshIfOverdue);
    window.addEventListener("focus", refreshIfOverdue);
    window.addEventListener("pagehide", (event) => {
        if (!event.persisted) {
            stopped = true;
            window.clearInterval(refreshTimerId);
            observer?.disconnect();
            document.removeEventListener("visibilitychange", refreshIfOverdue);
            window.removeEventListener("focus", refreshIfOverdue);
            activeRequest?.abort();
        }
    });

    return {
        updateSettings(updatedSettings) {
            const previousInterval = settings.refreshIntervalSeconds;
            settings = updatedSettings;
            refresh({ compareReveals: true });
            if (settings.refreshIntervalSeconds !== previousInterval) {
                refreshPending = false;
                lastRefreshAttempt = Date.now();
                window.clearInterval(refreshTimerId);
                refreshTimerId = window.setInterval(pollStandings, settings.refreshIntervalSeconds * 1000);
            }
        },
    };
}

