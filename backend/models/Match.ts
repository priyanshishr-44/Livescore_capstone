import mongoose, { Document, Schema, Types } from 'mongoose';
import { SportType } from './Tournament.ts';

export type MatchStatus = 'Upcoming' | 'Live' | 'Completed' | 'Abandoned';

export interface ICricketInnings {
  battingTeam: 'teamA' | 'teamB';
  runs: number;
  wickets: number;
  legalBalls: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface IMatchEvent {
  _id?: Types.ObjectId;
  eventType: string;
  teamSide?: 'teamA' | 'teamB';
  playerName?: string;
  description: string;
  value?: number;
  isLegalBall?: boolean;
  periodLabel?: string;
  isUndone?: boolean;
  previousHalf?: string;
  timestamp: Date;
  recordedBy?: Types.ObjectId;
}

export interface IMatch extends Document {
  tournament: Types.ObjectId;
  sport: SportType;
  teamA: Types.ObjectId;
  teamB: Types.ObjectId;
  scorer: Types.ObjectId;
  organiser: Types.ObjectId;
  scheduledAt: Date;
  venue: string;
  status: MatchStatus;
  winner?: Types.ObjectId | null;
  isDraw: boolean;
  resultSummary: string;
  isFeatured: boolean;
  cricket: {
    oversLimit: number;
    currentInnings: 1 | 2;
    battingTeam: 'teamA' | 'teamB';
    innings1: ICricketInnings;
    innings2: ICricketInnings;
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
    timerStartedAt: Date | null;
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
    timerStartedAt: Date | null;
    raidPointsA: number;
    raidPointsB: number;
    tacklePointsA: number;
    tacklePointsB: number;
    allOutPointsA: number;
    allOutPointsB: number;
    bonusPointsA: number;
    bonusPointsB: number;
  };
  events: IMatchEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const cricketInningsSchema = new Schema<ICricketInnings>(
  {
    battingTeam: { type: String, enum: ['teamA', 'teamB'], default: 'teamA' },
    runs: { type: Number, default: 0, min: 0 },
    wickets: { type: Number, default: 0, min: 0, max: 10 },
    legalBalls: { type: Number, default: 0, min: 0 },
    wides: { type: Number, default: 0, min: 0 },
    noBalls: { type: Number, default: 0, min: 0 },
    byes: { type: Number, default: 0, min: 0 },
    legByes: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const matchEventSchema = new Schema<IMatchEvent>(
  {
    eventType: { type: String, required: true, trim: true },
    teamSide: { type: String, enum: ['teamA', 'teamB'] },
    playerName: { type: String, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 240 },
    value: { type: Number, default: 0 },
    isLegalBall: { type: Boolean, default: false },
    periodLabel: { type: String, trim: true },
    isUndone: { type: Boolean, default: false },
    previousHalf: { type: String, trim: true },
    timestamp: { type: Date, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: true }
);

const matchSchema = new Schema<IMatch>(
  {
    tournament: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      required: true,
    },
    sport: {
      type: String,
      enum: ['Cricket', 'Football', 'Kabaddi'],
      required: true,
    },
    teamA: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    teamB: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    scorer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    organiser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    venue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    status: {
      type: String,
      enum: ['Upcoming', 'Live', 'Completed', 'Abandoned'],
      default: 'Upcoming',
    },
    winner: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    isDraw: {
      type: Boolean,
      default: false,
    },
    resultSummary: {
      type: String,
      trim: true,
      default: '',
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    cricket: {
      oversLimit: { type: Number, default: 20, min: 1, max: 50 },
      currentInnings: { type: Number, enum: [1, 2], default: 1 },
      battingTeam: { type: String, enum: ['teamA', 'teamB'], default: 'teamA' },
      innings1: { type: cricketInningsSchema, default: () => ({ battingTeam: 'teamA' }) },
      innings2: { type: cricketInningsSchema, default: () => ({ battingTeam: 'teamB' }) },
      target: { type: Number, default: null },
      striker: { type: String, trim: true, default: '' },
      nonStriker: { type: String, trim: true, default: '' },
      bowler: { type: String, trim: true, default: '' },
    },
    football: {
      scoreA: { type: Number, default: 0, min: 0 },
      scoreB: { type: Number, default: 0, min: 0 },
      half: {
        type: String,
        enum: ['1st Half', 'Half-Time', '2nd Half', 'Extra Time', 'Full-Time'],
        default: '1st Half',
      },
      elapsedSeconds: { type: Number, default: 0, min: 0 },
      timerRunning: { type: Boolean, default: false },
      timerStartedAt: { type: Date, default: null },
      yellowCardsA: { type: Number, default: 0, min: 0 },
      yellowCardsB: { type: Number, default: 0, min: 0 },
      redCardsA: { type: Number, default: 0, min: 0 },
      redCardsB: { type: Number, default: 0, min: 0 },
    },
    kabaddi: {
      scoreA: { type: Number, default: 0, min: 0 },
      scoreB: { type: Number, default: 0, min: 0 },
      half: {
        type: String,
        enum: ['1st Half', 'Half-Time', '2nd Half', 'Full-Time'],
        default: '1st Half',
      },
      elapsedSeconds: { type: Number, default: 0, min: 0 },
      timerRunning: { type: Boolean, default: false },
      timerStartedAt: { type: Date, default: null },
      raidPointsA: { type: Number, default: 0, min: 0 },
      raidPointsB: { type: Number, default: 0, min: 0 },
      tacklePointsA: { type: Number, default: 0, min: 0 },
      tacklePointsB: { type: Number, default: 0, min: 0 },
      allOutPointsA: { type: Number, default: 0, min: 0 },
      allOutPointsB: { type: Number, default: 0, min: 0 },
      bonusPointsA: { type: Number, default: 0, min: 0 },
      bonusPointsB: { type: Number, default: 0, min: 0 },
    },
    events: {
      type: [matchEventSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

matchSchema.index({ tournament: 1, status: 1 });
matchSchema.index({ scorer: 1, status: 1 });
matchSchema.index({ status: 1, scheduledAt: 1 });

export const Match = mongoose.model<IMatch>('Match', matchSchema);
