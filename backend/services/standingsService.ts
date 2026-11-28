import { Types } from 'mongoose';
import { Match } from '../models/Match.ts';
import { Team } from '../models/Team.ts';
import { Tournament } from '../models/Tournament.ts';

export interface StandingRow {
  teamId: string;
  teamName: string;
  shortName: string;
  primaryColor: string;
  logoUrl?: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  points: number;
  scoreDiff: number;
}

export async function getTournamentStandings(tournamentId: string): Promise<StandingRow[]> {
  const tournament = await Tournament.findById(tournamentId).lean();
  if (!tournament) {
    throw Object.assign(new Error('Tournament not found'), { statusCode: 404 });
  }

  const ptsWin = tournament.pointsPerWin ?? 2;
  const ptsDraw = tournament.pointsPerDraw ?? 1;
  const tObjectId = new Types.ObjectId(tournamentId);

  // Real MongoDB Aggregation Pipeline over completed matches
  const aggregated = await Match.aggregate([
    {
      $match: {
        tournament: tObjectId,
        status: 'Completed',
      },
    },
    {
      $project: {
        entries: [
          {
            teamId: '$teamA',
            won: {
              $cond: [{ $eq: ['$winner', '$teamA'] }, 1, 0],
            },
            drawn: {
              $cond: ['$isDraw', 1, 0],
            },
            lost: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$isDraw', false] },
                    { $ne: ['$winner', '$teamA'] },
                  ],
                },
                1,
                0,
              ],
            },
            scoreFor: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ['$sport', 'Cricket'] },
                    then: {
                      $cond: [
                        { $eq: ['$cricket.innings1.battingTeam', 'teamA'] },
                        '$cricket.innings1.runs',
                        '$cricket.innings2.runs',
                      ],
                    },
                  },
                  {
                    case: { $eq: ['$sport', 'Football'] },
                    then: '$football.scoreA',
                  },
                ],
                default: '$kabaddi.scoreA',
              },
            },
            scoreAgainst: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ['$sport', 'Cricket'] },
                    then: {
                      $cond: [
                        { $eq: ['$cricket.innings1.battingTeam', 'teamA'] },
                        '$cricket.innings2.runs',
                        '$cricket.innings1.runs',
                      ],
                    },
                  },
                  {
                    case: { $eq: ['$sport', 'Football'] },
                    then: '$football.scoreB',
                  },
                ],
                default: '$kabaddi.scoreB',
              },
            },
          },
          {
            teamId: '$teamB',
            won: {
              $cond: [{ $eq: ['$winner', '$teamB'] }, 1, 0],
            },
            drawn: {
              $cond: ['$isDraw', 1, 0],
            },
            lost: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$isDraw', false] },
                    { $ne: ['$winner', '$teamB'] },
                  ],
                },
                1,
                0,
              ],
            },
            scoreFor: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ['$sport', 'Cricket'] },
                    then: {
                      $cond: [
                        { $eq: ['$cricket.innings1.battingTeam', 'teamB'] },
                        '$cricket.innings1.runs',
                        '$cricket.innings2.runs',
                      ],
                    },
                  },
                  {
                    case: { $eq: ['$sport', 'Football'] },
                    then: '$football.scoreB',
                  },
                ],
                default: '$kabaddi.scoreB',
              },
            },
            scoreAgainst: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ['$sport', 'Cricket'] },
                    then: {
                      $cond: [
                        { $eq: ['$cricket.innings1.battingTeam', 'teamB'] },
                        '$cricket.innings2.runs',
                        '$cricket.innings1.runs',
                      ],
                    },
                  },
                  {
                    case: { $eq: ['$sport', 'Football'] },
                    then: '$football.scoreA',
                  },
                ],
                default: '$kabaddi.scoreA',
              },
            },
          },
        ],
      },
    },
    { $unwind: '$entries' },
    {
      $group: {
        _id: '$entries.teamId',
        played: { $sum: 1 },
        won: { $sum: '$entries.won' },
        lost: { $sum: '$entries.lost' },
        drawn: { $sum: '$entries.drawn' },
        scoreFor: { $sum: '$entries.scoreFor' },
        scoreAgainst: { $sum: '$entries.scoreAgainst' },
      },
    },
    {
      $addFields: {
        points: {
          $add: [
            { $multiply: ['$won', ptsWin] },
            { $multiply: ['$drawn', ptsDraw] },
          ],
        },
        scoreDiff: { $subtract: ['$scoreFor', '$scoreAgainst'] },
      },
    },
  ]);

  const statsMap = new Map<
    string,
    { played: number; won: number; lost: number; drawn: number; points: number; scoreDiff: number }
  >();
  for (const row of aggregated) {
    statsMap.set(row._id.toString(), {
      played: row.played,
      won: row.won,
      lost: row.lost,
      drawn: row.drawn,
      points: row.points,
      scoreDiff: row.scoreDiff,
    });
  }

  const teams = await Team.find({ tournament: tObjectId }).lean();
  const rows: StandingRow[] = teams.map((team) => {
    const st = statsMap.get(team._id.toString()) || {
      played: 0,
      won: 0,
      lost: 0,
      drawn: 0,
      points: 0,
      scoreDiff: 0,
    };
    return {
      teamId: team._id.toString(),
      teamName: team.name,
      shortName: team.shortName,
      primaryColor: team.primaryColor,
      logoUrl: team.logoUrl,
      ...st,
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.scoreDiff !== a.scoreDiff) return b.scoreDiff - a.scoreDiff;
    return a.teamName.localeCompare(b.teamName);
  });

  return rows;
}

export async function getTopTeamsLeaderboard(limit = 6) {
  const leaderboard = await Match.aggregate([
    { $match: { status: 'Completed' } },
    {
      $project: {
        teams: [
          {
            teamId: '$teamA',
            won: { $cond: [{ $eq: ['$winner', '$teamA'] }, 1, 0] },
            drawn: { $cond: ['$isDraw', 1, 0] },
          },
          {
            teamId: '$teamB',
            won: { $cond: [{ $eq: ['$winner', '$teamB'] }, 1, 0] },
            drawn: { $cond: ['$isDraw', 1, 0] },
          },
        ],
      },
    },
    { $unwind: '$teams' },
    {
      $group: {
        _id: '$teams.teamId',
        played: { $sum: 1 },
        won: { $sum: '$teams.won' },
        drawn: { $sum: '$teams.drawn' },
      },
    },
    {
      $addFields: {
        points: { $add: [{ $multiply: ['$won', 2] }, '$drawn'] },
      },
    },
    { $sort: { points: -1, won: -1, played: 1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'teams',
        localField: '_id',
        foreignField: '_id',
        as: 'team',
      },
    },
    { $unwind: '$team' },
    {
      $lookup: {
        from: 'tournaments',
        localField: 'team.tournament',
        foreignField: '_id',
        as: 'tournament',
      },
    },
    { $unwind: { path: '$tournament', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        teamId: '$_id',
        teamName: '$team.name',
        shortName: '$team.shortName',
        primaryColor: '$team.primaryColor',
        logoUrl: '$team.logoUrl',
        sport: '$tournament.sport',
        tournamentName: '$tournament.name',
        played: 1,
        won: 1,
        drawn: 1,
        points: 1,
      },
    },
  ]);

  return leaderboard;
}
