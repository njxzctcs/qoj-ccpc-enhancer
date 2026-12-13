const assignmentPattern = /^(?:(?:var|let|const)\s+)?(?:window\s*\.\s*)?(standings|score|problems_id|problems|my_name|external|finalized|show_medals|standings_version)\s*=\s*/;

function skipQuoted(text, start) {
    const quote = text[start];
    for (let i = start + 1; i < text.length; i++) {
        if (text[i] === "\\") {
            i++;
        } else if (text[i] === quote) {
            return i + 1;
        }
    }
    return text.length;
}

function readJsonLiteral(text, start) {
    const first = text[start];
    let end = start;

    if (first === "{" || first === "[") {
        const stack = [];
        let inString = false;
        let escaped = false;
        for (let i = start; i < text.length; i++) {
            const char = text[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (char === "\\") escaped = true;
                else if (char === '"') inString = false;
            } else if (char === '"') {
                inString = true;
            } else if (char === "{" || char === "[") {
                stack.push(char);
            } else if (char === "}" || char === "]") {
                const opening = stack.pop();
                if ((char === "}" && opening !== "{") || (char === "]" && opening !== "[")) {
                    throw new SyntaxError("榜单数据括号不匹配");
                }
                if (stack.length === 0) {
                    end = i + 1;
                    break;
                }
            }
        }
    } else if (first === '"') {
        end = skipQuoted(text, start);
    } else {
        const match = text.slice(start).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?=\s|;|,|$)/);
        end = match === null ? start : start + match[0].length;
    }

    if (end <= start) {
        throw new SyntaxError("无法读取榜单数据");
    }
    return { value: JSON.parse(text.slice(start, end)), end };
}

function isExpectedValue(name, value) {
    if (name === "standings" || name === "problems" || name === "problems_id") return Array.isArray(value);
    if (name === "score") return value !== null && typeof value === "object" && !Array.isArray(value);
    if (name === "my_name") return typeof value === "string" || value === null;
    if (name === "standings_version") return Number.isFinite(value);
    return typeof value === "boolean" || typeof value === "number";
}

function readAssignments(script, values) {
    let index = 0;
    while (index < script.length) {
        const char = script[index];
        if (char === '"' || char === "'" || char === "`") {
            index = skipQuoted(script, index);
        } else if (script.startsWith("//", index)) {
            const end = script.indexOf("\n", index + 2);
            index = end === -1 ? script.length : end + 1;
        } else if (script.startsWith("/*", index)) {
            const end = script.indexOf("*/", index + 2);
            index = end === -1 ? script.length : end + 2;
        } else if (/[A-Za-z_$]/.test(char)) {
            const previous = index > 0 ? script[index - 1] : "";
            const match = /[\w$.]/.test(previous) ? null : script.slice(index).match(assignmentPattern);
            if (match !== null) {
                const valueStart = index + match[0].length;
                try {
                    const literal = readJsonLiteral(script, valueStart);
                    if (isExpectedValue(match[1], literal.value)) {
                        values[match[1]] = literal.value;
                    }
                    index = literal.end;
                    continue;
                } catch {
                    // Non-JSON JavaScript assignments are ignored; they are never executed.
                }
            }
            index++;
            while (index < script.length && /[\w$]/.test(script[index])) index++;
        } else {
            index++;
        }
    }
}

export function parseStandingsHtml(html) {
    if (typeof html !== "string") throw new TypeError("榜单页面内容无效");
    const values = Object.create(null);
    for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
        readAssignments(match[1], values);
    }

    if (!Array.isArray(values.standings) || values.score === null || typeof values.score !== "object" ||
        Array.isArray(values.score) || !Array.isArray(values.problems) || !Array.isArray(values.problems_id)) {
        throw new Error("刷新页面未提供完整榜单数据");
    }
    if (!values.standings.every((row) => Array.isArray(row) && Array.isArray(row[2]) && row[2].length >= 3)) {
        throw new Error("刷新页面中的队伍数据格式无效");
    }

    const result = {
        standings: values.standings,
        score: values.score,
        problems: values.problems,
        problems_id: values.problems_id,
    };
    if (typeof values.my_name === "string" || values.my_name === null) result.my_name = values.my_name;
    for (const name of ["external", "finalized", "show_medals"]) {
        if (typeof values[name] === "boolean" || typeof values[name] === "number") result[name] = values[name];
    }
    if (Number.isFinite(values.standings_version)) result.standings_version = values.standings_version;
    return result;
}

export async function fetchStandingsPage(url, fetchImpl, signal) {
    const response = await fetchImpl(url, { method: "GET", credentials: "same-origin", cache: "no-store", signal });
    if (!response.ok) throw new Error(`刷新榜单失败（HTTP ${response.status}）`);
    return parseStandingsHtml(await response.text());
}

