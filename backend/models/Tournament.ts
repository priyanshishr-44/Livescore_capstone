import mongoose, { Document, Schema, Types } from 'mongoose';

export type SportType = 'Cricket' | 'Football' | 'Kabaddi';
export type TournamentStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Ongoing'
  | 'Completed'
  | 'Suspended';
export type TournamentFormat = 'Round Robin' | 'Knockout' | 'League + Playoffs';

export interface ITournament extends Document {
  name: string;
  sport: SportType;
  description: string;
  location: string;
  format: TournamentFormat;
  startDate: Date;
  endDate: Date;
  status: TournamentStatus;
  organiser: Types.ObjectId;
  maxOvers: number;
  halfDurationMinutes: number;
  pointsPerWin: number;
  pointsPerDraw: number;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const tournamentSchema = new Schema<ITournament>(
  {
    name: {
      type: String,
      required: [true, 'Tournament name is required'],
      trim: true,
      minlength: [3, 'Tournament name must be at least 3 characters'],
      maxlength: [120, 'Tournament name cannot exceed 120 characters'],
    },
    sport: {
      type: String,
      enum: ['Cricket', 'Football', 'Kabaddi'],
      required: [true, 'Sport is required'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    location: {
      type: String,
      required: [true, 'Tournament location is required'],
      trim: true,
      maxlength: [160, 'Location cannot exceed 160 characters'],
    },
    format: {
      type: String,
      enum: ['Round Robin', 'Knockout', 'League + Playoffs'],
      default: 'League + Playoffs',
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    status: {
      type: String,
      enum: ['Pending Approval', 'Approved', 'Rejected', 'Ongoing', 'Completed', 'Suspended'],
      default: 'Pending Approval',
    },
    organiser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    maxOvers: {
      type: Number,
      default: 20,
      min: 1,
      max: 50,
    },
    halfDurationMinutes: {
      type: Number,
      default: 45,
      min: 5,
      max: 60,
    },
    pointsPerWin: {
      type: Number,
      default: 2,
      min: 1,
      max: 10,
    },
    pointsPerDraw: {
      type: Number,
      default: 1,
      min: 0,
      max: 5,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  {
    timestamps: true,
  }
);

tournamentSchema.index({ status: 1, sport: 1 });
tournamentSchema.index({ organiser: 1, createdAt: -1 });
tournamentSchema.index({ name: 'text', location: 'text' });

export const Tournament = mongoose.model<ITournament>('Tournament', tournamentSchema);
