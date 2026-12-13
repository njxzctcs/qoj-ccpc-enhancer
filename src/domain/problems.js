import { isUnofficialTeam } from "./team-types.js";

export function isProblemSolved(problemScore) {
    const score = problemScore?.[0];
    const maxScore = problemScore?.[4];

    if (!Number.isFinite(score) || !Number.isFinite(maxScore)) {
        return false;
    }

    return score === maxScore || score === 97;
}

export function isValidAcTime(time) {
    return Number.isFinite(time) && time >= 0;
}

export function isValidSubmissionId(submissionId) {
    return Number.isSafeInteger(submissionId) && submissionId > 0;
}

export function getSubmissionCount(problemScore) {
    const submissionBase = problemScore?.[3];
    if (!Number.isSafeInteger(submissionBase) || submissionBase < 0) {
        return null;
    }

    const count = submissionBase + 1;
    return Number.isSafeInteger(count) ? count : null;
}

export const defaultRevealPercentage = 20;

export function isValidRevealPercentage(percentage) {
    return Number.isFinite(percentage) && percentage > 0 && percentage <= 100;
}

export function getProblemStates(
    standingsData,
    { need = null, percentage = defaultRevealPercentage, excludeUnofficial = false } = {},
) {
    if (need !== null && (!Number.isSafeInteger(need) || need <= 0)) {
        throw new RangeError("need 必须为正整数或 null");
    }

    if (percentage !== null && !isValidRevealPercentage(percentage)) {
        throw new RangeError("percentage 必须为大于 0 且不超过 100 的数字或 null");
    }

    const { standings, score, problems, problemLabels } = standingsData;
    const revealStandings = excludeUnofficial
        ? standings.filter((row) => !isUnofficialTeam(row[2]))
        : standings;
    const ratioThreshold = percentage === null ? null : Math.floor(revealStandings.length * percentage / 100);

    return problems.map((id, index) => {
        const passedCount = revealStandings.reduce((count, row) => {
            const problemScore = score[row[2][0]]?.[index];
            return count + (isProblemSolved(problemScore) ? 1 : 0);
        }, 0);

        return {
            index,
            id,
            label: problemLabels[index] ?? "N/A",
            passedCount,
            revealed:
                (need !== null && passedCount >= need) ||
                (percentage !== null && passedCount >= ratioThreshold),
        };
    });
}

export function sortHeaderProblems(problemStates) {
    return [...problemStates].sort((left, right) => {
        if (left.revealed !== right.revealed) {
            return left.revealed ? -1 : 1;
        }

        if (!left.revealed && left.passedCount !== right.passedCount) {
            return right.passedCount - left.passedCount;
        }

        // index 对应 QOJ 原榜的题号顺序。
        return left.index - right.index;
    });
}

