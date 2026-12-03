import { Request, Response, NextFunction } from 'express';
import { AuthUser } from '../types/types';

export type Role = 'admin' | 'moderator' | 'user';

export const hasRole = (user: AuthUser | undefined, ...roles: Role[]): boolean =>
    !!user && Array.isArray(user.roles) && user.roles.some((r) => (roles as string[]).includes(r));

export const isPrivileged = (user: AuthUser | undefined): boolean => hasRole(user, 'admin', 'moderator');

// Wymaga jednej z podanych ról. Używać po authenticateToken.
export const requireRole =
    (...roles: Role[]) =>
    (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (!hasRole(req.user, ...roles)) {
            res.status(403).json({ error: 'Brak uprawnień' });
            return;
        }
        next();
    };

// Przepuszcza, gdy parametr z adresu (np. :id) to id zalogowanego użytkownika albo gdy ma on jedną z podanych ról.
export const requireSelfOrRole =
    (param: string, ...roles: Role[]) =>
    (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (req.params[param] === req.user.idUser || hasRole(req.user, ...roles)) {
            next();
            return;
        }
        res.status(403).json({ error: 'Brak uprawnień' });
    };
