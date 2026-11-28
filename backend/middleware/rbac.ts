import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../models/User.ts';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(Object.assign(new Error('Authentication required'), { statusCode: 401 }));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        Object.assign(
          new Error(`Access denied: requires ${allowedRoles.join(' or ')} role`),
          { statusCode: 403 }
        )
      );
      return;
    }

    next();
  };
}
