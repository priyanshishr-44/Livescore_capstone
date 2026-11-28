export type UserRole = 'organiser' | 'scorer' | 'viewer' | 'admin';
export type SportType = 'Cricket' | 'Football' | 'Kabaddi';
export type TournamentStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Ongoing'
  | 'Completed'
  | 'Suspended';
export type MatchStatus = 'Upcoming' | 'Live' | 'Completed' | 'Abandoned';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Player {
  _id?: string;
  name: string;
  role: string;
  jerseyNumber?: number;
}

export interface Tournament {
  _id: string;
  name: string;
  sport: SportType;
  description: string;
  location: string;
  format: 'Round Robin' | 'Knockout' | 'League + Playoffs';
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  organiser: { _id: string; name: string; email: string } | string;
  maxOvers: number;
  halfDurationMinutes: number;
  pointsPerWin: number;
  pointsPerDraw: number;
  rejectionReason?: string;
  teamCount?: number;
  matchCount?: number;
  createdAt: string;
}

export interface Team {
  _id: string;
  name: string;
  shortName: string;
  logoUrl?: string;
  primaryColor: string;
  tournament: { _id: string; name: string; sport: SportType; status?: TournamentStatus } | string;
  captainName: string;
  captainPhone?: string;
  players: Player[];
  stats?: {
    played: number;
    won: number;
    lost: number;
    drawn: number;
  };
}

export interface CricketInnings {
  battingTeam: 'teamA' | 'teamB';
  runs: number;
  wickets: number;
  legalBalls: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface MatchEvent {
  _id?: string;
  eventType: string;
  teamSide?: 'teamA' | 'teamB';
  playerName?: string;
  description: string;
  value?: number;
  isLegalBall?: boolean;
  periodLabel?: string;
  isUndone?: boolean;
  timestamp: string;
}

export interface Match {
  _id: string;
  tournament: { _id: string; name: string; sport: SportType; location?: string; status?: string };
  sport: SportType;
  teamA: Team;
  teamB: Team;
  scorer: { _id: string; name: string; email: string };
  organiser: { _id: string; name: string; email: string } | string;
  scheduledAt: string;
  venue: string;
  status: MatchStatus;
  winner?: { _id: string; name: string; shortName: string } | string | null;
  isDraw: boolean;
  resultSummary: string;
  isFeatured: boolean;
  cricket: {
    oversLimit: number;
    currentInnings: 1 | 2;
    battingTeam: 'teamA' | 'teamB';
    innings1: CricketInnings;
    innings2: CricketInnings;
    target: number | null;
    striker: string;
    nonStriker: string;
    bowler: string;
  };
  football: {
    scoreA: number;
    scoreB: number;
    half: '1st Half' | 'Half-Time' | '2nd Half' | 'Extra Time' | 'Full-Time';
    elapsedSeconds: number;
    timerRunning: boolean;
    timerStartedAt: string | null;
    yellowCardsA: number;
    yellowCardsB: number;
    redCardsA: number;
    redCardsB: number;
  };
  kabaddi: {
    scoreA: number;
    scoreB: number;
    half: '1st Half' | 'Half-Time' | '2nd Half' | 'Full-Time';
    elapsedSeconds: number;
    timerRunning: boolean;
    timerStartedAt: string | null;
    raidPointsA: number;
    raidPointsB: number;
    tacklePointsA: number;
    tacklePointsB: number;
    allOutPointsA: number;
    allOutPointsB: number;
    bonusPointsA: number;
    bonusPointsB: number;
  };
  events: MatchEvent[];
  createdAt: string;
  updatedAt: string;
}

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

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: string;
  link: string;
  isRead: boolean;
  createdAt: string;
}

export interface HighlightItem {
  matchId: string;
  sport: SportType;
  status: MatchStatus;
  tournament: { _id: string; name: string; sport: SportType; location?: string };
  teamA: { _id: string; name: string; shortName: string; primaryColor: string };
  teamB: { _id: string; name: string; shortName: string; primaryColor: string };
  venue: string;
  resultSummary: string;
  updatedAt: string;
  keyMoments: MatchEvent[];
  totalEvents: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}
