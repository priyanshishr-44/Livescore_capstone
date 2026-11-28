import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPlayer {
  name: string;
  role: string;
  jerseyNumber?: number;
}

export interface ITeam extends Document {
  name: string;
  shortName: string;
  logoUrl?: string;
  primaryColor: string;
  tournament: Types.ObjectId;
  organiser: Types.ObjectId;
  captainName: string;
  captainPhone?: string;
  players: IPlayer[];
  createdAt: Date;
  updatedAt: Date;
}

const playerSchema = new Schema<IPlayer>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, trim: true, default: 'Player', maxlength: 50 },
    jerseyNumber: { type: Number, min: 0, max: 999 },
  },
  { _id: true }
);

const teamSchema = new Schema<ITeam>(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [80, 'Team name cannot exceed 80 characters'],
    },
    shortName: {
      type: String,
      required: [true, 'Short code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Short code must be at least 2 characters'],
      maxlength: [5, 'Short code cannot exceed 5 characters'],
    },
    logoUrl: {
      type: String,
      trim: true,
    },
    primaryColor: {
      type: String,
      trim: true,
      default: '#1D4ED8',
      match: [/^#[0-9A-Fa-f]{6}$/, 'Primary color must be a valid hex code'],
    },
    tournament: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      required: [true, 'Tournament reference is required'],
    },
    organiser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    captainName: {
      type: String,
      required: [true, 'Captain name is required'],
      trim: true,
      maxlength: 80,
    },
    captainPhone: {
      type: String,
      trim: true,
      maxlength: 25,
    },
    players: {
      type: [playerSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

teamSchema.index({ tournament: 1, name: 1 }, { unique: true });
teamSchema.index({ organiser: 1 });

export const Team = mongoose.model<ITeam>('Team', teamSchema);
