import { NextFunction, Request, Response } from 'express';
import { User, UserRole } from '../models/User.ts';
import { verifyAccessToken } from '../utils/tokens.ts';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw Object.assign(new Error('Authentication token missing'), { statusCode: 401 });
    }

    const decoded = verifyAccessToken(token);
    const dbUser = await User.findById(decoded.sub).select('name email role isActive').lean();
    if (!dbUser) {
      throw Object.assign(new Error('User account no longer exists'), { statusCode: 401 });
    }
    if (!dbUser.isActive) {
      throw Object.assign(new Error('Account has been suspended by an administrator'), {
        statusCode: 403,
      });
    }

    req.user = {
      id: dbUser._id.toString(),
      role: dbUser.role,
      name: dbUser.name,
      email: dbUser.email,
    };

    next();
  } catch (err: unknown) {
    const error = err as Error & { statusCode?: number; name?: string };
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      next(Object.assign(new Error('Invalid or expired access token'), { statusCode: 401 }));
      return;
    }
    next(error);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  try {
    const token = authHeader.slice(7).trim();
    if (token) {
      const decoded = verifyAccessToken(token);
      const dbUser = await User.findById(decoded.sub).select('name email role isActive').lean();
      if (dbUser && dbUser.isActive) {
        req.user = {
          id: dbUser._id.toString(),
          role: dbUser.role,
          name: dbUser.name,
          email: dbUser.email,
        };
      }
    }
  } catch {
    // Ignore invalid optional token and continue as guest
  }

  next();
}
