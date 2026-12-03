import { Request, Response, NextFunction, RequestHandler } from 'express';

// Express 4 nie łapie błędów z funkcji async. Bez tego wrappera odrzucona obietnica
// (np. chwilowy błąd bazy) kończyła się nieobsłużonym wyjątkiem i zatrzymaniem serwera.
export const asyncHandler =
    (fn: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler =>
    (req: Request, res: Response, next: NextFunction) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
