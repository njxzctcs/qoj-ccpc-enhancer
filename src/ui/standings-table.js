import {
    getProblemStates,
    getSubmissionCount,
    isProblemSolved,
    isValidAcTime,
    isValidSubmissionId,
    sortHeaderProblems,
} from "../domain/problems.js";
import { sortTeamProblems } from "../domain/teams.js";
import { getDisplayRanks, getVisibleStandings, isUnofficialTeam } from "../domain/team-types.js";
import { updateUnrevealedNotice } from "./standings-notice.js";

function escapeHtml(value) {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function getProblemStatistics(standingsData, problemStates) {
    const statistics = problemStates.map(() => ({ submissionCount: 0, submissionCountValid: true, firstAcceptedAt: null }));

    for (const row of standingsData.standings) {
        const scores = standingsData.score[row[2][0]];
        const isOfficial = !isUnofficialTeam(row[2]);

        for (const problem of problemStates) {
            const record = scores?.[problem.index];

            if (record === undefined || record === null) {
                continue;
            }

            const statistic = statistics[problem.index];
            if (isOfficial) {
                const count = getSubmissionCount(record);
                if (count === null || !Number.isSafeInteger(statistic.submissionCount + count)) {
                    statistic.submissionCountValid = false;
                } else {
                    statistic.submissionCount += count;
                }
            }

            if (isProblemSolved(record) && Number.isFinite(record[1]) && record[1] >= 0) {
                statistic.firstAcceptedAt =
                    statistic.firstAcceptedAt === null
                        ? record[1]
                        : Math.min(statistic.firstAcceptedAt, record[1]);
            }
        }
    }

    return statistics;
}

function getProblemBorderStyle(columnIndex, context) {
    if (columnIndex < context.revealedProblemCount) {
        return "";
    }

    const borderStyles = [];

    if (columnIndex > context.revealedProblemCount) {
        borderStyles.push("border-left:0;");
    } else if (context.revealedProblemCount > 0) {
        borderStyles.push("border-left:2px solid #6c757d;");
    }

    if (columnIndex < context.problems.length - 1) {
        borderStyles.push("border-right:0;");
    }

    return borderStyles.join("");
}

function renderHeader(problemStates, context) {
    const problemHeaders = sortHeaderProblems(problemStates).map((problem, columnIndex) => {
        const label = escapeHtml(problem.revealed ? problem.label : "?");
        const linkAllowed = problem.revealed && !(context.external && !context.finalized);
        const heading = linkAllowed
            ? `<a href="/contest/${context.id}/problem/${encodeURIComponent(problem.id)}">${label}</a>`
            : label;
        const status = problem.passedCount > 0 ? "success" : "danger";
        const statistic = context.statistics[problem.index];
        const submissionCount = statistic.submissionCountValid ? statistic.submissionCount : "N/A";
        const statistics = problem.revealed
            ? `<div style="font-size:75%">${problem.passedCount}/${submissionCount}</div>`
            : "";

        return `<th class="table-${status}" style="width:5em;${getProblemBorderStyle(columnIndex, context)}"><div>${heading}</div>${statistics}</th>`;
    }).join("");

    return `<tr><th style="width:3em">#</th><th style="width:${context.external ? 60 : 15}em">${escapeHtml(window.uojLocale("username"))}</th>${context.showMedals ? '<th style="width:4em">Medal</th>' : ""}<th style="width:4em">${escapeHtml(window.uojLocale("contests::total score"))}</th>${problemHeaders}</tr>`;
}

function renderTeamName(team) {
    const [username, rating, type, nickname, color, rated, school] = team;

    if (type === 0 || type === 1 || type === 2) {
        const link = window.getUserLink(username, rating, color, nickname, rated);

        if (type === 0) {
            const affiliation = school === undefined || school === null || school === ""
                ? ""
                : `<div style="font-size:75%"><b>${escapeHtml(school)}</b></div>`;
            return `${link}<br>${affiliation}`;
        }

        return `<b>*</b>${link}`;
    }

    return escapeHtml(nickname);
}

function renderProblemCell(problem, record, context, isImported, columnIndex) {
    const borderStyle = getProblemBorderStyle(columnIndex, context);
    const cellStyle = borderStyle === "" ? "" : ` style="${borderStyle}"`;

    if (record === undefined || record === null) {
        return `<td${cellStyle}></td>`;
    }

    if (!Number.isSafeInteger(record[3]) || record[3] < 0) {
        return `<td${cellStyle}>N/A</td>`;
    }

    const solved = isProblemSolved(record);

    if (solved && !isValidAcTime(record[1])) {
        return `<td${cellStyle}>N/A</td>`;
    }

    if (!solved && !isImported && !isValidSubmissionId(record[2])) {
        return `<td${cellStyle}>N/A</td>`;
    }

    const statistic = context.statistics[problem.index];
    const hacked = solved && record[0] === 97;
    const firstAccepted = solved && !hacked && record[1] === statistic.firstAcceptedAt;
    const cellClass = hacked ? ' class="table-danger"' : firstAccepted ? ' class="table-success"' : "";
    const attempts = record[3];
    const unknown = record[5] === 1;
    let result;
    let color;

    if (unknown) {
        result = `?${attempts + 1}`;
        color = "blue";
    } else if (solved) {
        result = attempts > 0 ? `+${attempts}` : "+";
        color = hacked ? "rgb(204, 0, 0)" : "rgb(0, 204, 0)";
    } else {
        result = `-${attempts + 1}`;
        color = window.getColOfScore(0, 1);
    }

    const linkAllowed = problem.revealed && isValidSubmissionId(record[2]);
    const tag = linkAllowed ? "a" : "span";
    const href = linkAllowed ? ` href="/submission/${record[2]}"` : "";
    const assigned = solved ? ' data-assigned="1"' : "";
    const score = `<${tag}${href} class="uoj-score" data-max="${attempts}"${assigned} style="color:${escapeHtml(color)}">${escapeHtml(result)}</${tag}>`;
    const showTime = Number.isFinite(record[1]) && record[1] >= 0 &&
        (context.version < 2 || (solved && !unknown));
    const time = showTime ? `<div>${escapeHtml(window.getPenaltyTimeStr(record[1]))}</div>` : "";

    return `<td${cellClass}${cellStyle}><div>${score}</div>${time}</td>`;
}

function renderTeamRow(row, problemStates, context, displayRank = row[3]) {
    const team = row[2];
    const scores = context.score[team[0]] ?? {};
    const isImported = team[2] === 3;
    const orderedProblems = sortTeamProblems(problemStates, scores, { isImported });
    const acceptedCount = problemStates.filter((problem) => isProblemSolved(scores[problem.index])).length;
    const rowClass = context.myName === team[0]
        ? ' class="table-warning"'
        : context.external && ![0, 1, 3].includes(team[2]) ? ' class="table-info"' : "";
    const medal = context.showMedals
        ? `<td>${window.getMedalHTML(window.getMedalType(row[3]))}</td>`
        : "";
    const color = window.getColOfScore(acceptedCount / Math.max(problemStates.length, 1), 1);
    const total = `<td><div><span class="uoj-score" data-max="${problemStates.length}" style="color:${escapeHtml(color)}">${acceptedCount}</span></div><div>${escapeHtml(window.getPenaltyTimeStr(row[1]))}</div></td>`;
    const cells = orderedProblems.map((problem, columnIndex) =>
        renderProblemCell(problem, scores[problem.index], context, isImported, columnIndex),
    ).join("");

    return `<tr${rowClass}><td>${escapeHtml(displayRank)}</td><td>${renderTeamName(team)}</td>${medal}${total}${cells}</tr>`;
}

export function renderCcpcStandings(contestPage, standingsData, settings) {
    const helpers = ["uojLocale", "getUserLink", "getColOfScore", "getPenaltyTimeStr"];

    if (standingsData.showMedals) {
        helpers.push("getMedalType", "getMedalHTML");
    }

    if (typeof window.jQuery?.fn?.long_table !== "function" ||
        helpers.some((name) => typeof window[name] !== "function")) {
        throw new Error("QOJ 表格组件或格式化方法不可用");
    }

    const table = window.jQuery("#standings");

    if (table.length === 0) {
        throw new Error("QOJ 榜单容器不存在");
    }

    const problemStates = getProblemStates(standingsData, {
        need: settings.need,
        percentage: settings.percentage,
        excludeUnofficial: true,
    });
    const context = {
        ...standingsData,
        id: contestPage.id,
        statistics: getProblemStatistics(standingsData, problemStates),
        revealedProblemCount: problemStates.filter((problem) => problem.revealed).length,
    };
    const header = renderHeader(problemStates, context);
    const visibleStandings = getVisibleStandings(
        standingsData.standings,
        standingsData.myName,
        true,
    );
    const displayRanks = getDisplayRanks(visibleStandings, true);
    const rows = visibleStandings.map((row, index) =>
        renderTeamRow(row, problemStates, context, displayRanks[index]),
    );

    table.long_table(rows, 1, header, (row) => row, {
        table_classes: [
            "table", "table-bordered", "table-striped",
            "table-text-center", "table-vertical-middle", "table-condensed",
        ],
        page_len: Math.max(rows.length, 1),
        print_after_table: () => `<div class="text-right text-muted">${escapeHtml(window.uojLocale("contests::n participants", rows.length))}</div>`,
    });

    updateUnrevealedNotice(context.revealedProblemCount < problemStates.length);
    return problemStates;
}

