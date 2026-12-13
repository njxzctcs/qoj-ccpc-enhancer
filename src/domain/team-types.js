// QOJ uses types 1 and 2 for the teams whose names are prefixed with *.
export function isUnofficialTeam(team) {
    return team?.[2] === 1 || team?.[2] === 2;
}

export function getVisibleStandings(standings, myName, onlyOwnUnofficial = false) {
    if (!onlyOwnUnofficial) {
        return standings;
    }

    const hasMyName = typeof myName === "string" && myName.length > 0;
    return standings.filter((row) =>
        !isUnofficialTeam(row[2]) || (hasMyName && row[2][0] === myName),
    );
}

export function getDisplayRanks(standings, recalculate = false) {
    if (!recalculate) {
        return standings.map((row) => row[3]);
    }

    let previousOriginalRank;
    let displayRank = 0;
    return standings.map((row, index) => {
        if (index === 0 || row[3] !== previousOriginalRank) {
            displayRank = index + 1;
        }
        previousOriginalRank = row[3];
        return displayRank;
    });
}

