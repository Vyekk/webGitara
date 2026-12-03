import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/authenticateToken';
import { authLimiter, registerLimiter, passwordResetLimiter } from '../middleware/rateLimiter';
import { requireRole, requireSelfOrRole } from '../middleware/authorize';
import {
    registerUser,
    loginUser,
    updatePassword,
    getAllUsers,
    getUserById,
    updateUserStats,
    updateAllUsersStats,
    updateUserFavourites,
    deleteUser,
    updateUserRole,
    getUserFavourites,
    activateUser,
    requestPasswordReset,
    resetPassword,
    updateUserReportedSongs,
    getUserReportedSongs,
    logoutUser,
    getCurrentUser,
    resendActivation,
    deleteOwnAccount,
    requestEmailChange,
    confirmEmailChange,
} from '../controllers/usersController';

const router = Router();

router.post('/', registerLimiter, asyncHandler(registerUser));
router.post('/sessions', authLimiter, asyncHandler(loginUser));
router.delete('/sessions/current', asyncHandler(logoutUser));

router.post('/password-reset-requests', passwordResetLimiter, asyncHandler(requestPasswordReset));
router.patch('/password', authenticateToken, asyncHandler(updatePassword));
router.post('/password-reset', passwordResetLimiter, asyncHandler(resetPassword));
router.patch('/stats', authenticateToken, requireRole('admin'), asyncHandler(updateAllUsersStats));

router.get('/me', authenticateToken, asyncHandler(getCurrentUser));
router.delete('/me', authenticateToken, authLimiter, asyncHandler(deleteOwnAccount));
router.patch('/me/email', authenticateToken, authLimiter, asyncHandler(requestEmailChange));
router.post('/email-confirmation', passwordResetLimiter, asyncHandler(confirmEmailChange));

router.get('/', authenticateToken, requireRole('admin'), asyncHandler(getAllUsers));

router.post('/activation-requests', passwordResetLimiter, asyncHandler(resendActivation));
router.post('/activation', asyncHandler(activateUser));
router.get('/activation', asyncHandler(activateUser));

router.get('/:id', authenticateToken, asyncHandler(getUserById));
router.delete('/:id', authenticateToken, requireRole('admin'), asyncHandler(deleteUser));
router.patch('/:id/role', authenticateToken, requireRole('admin'), asyncHandler(updateUserRole));
router.patch('/:id/stats', authenticateToken, requireSelfOrRole('id', 'admin'), asyncHandler(updateUserStats));

router.get('/:id/favourites', authenticateToken, requireSelfOrRole('id'), asyncHandler(getUserFavourites));
router.put('/:id/favourites', authenticateToken, requireSelfOrRole('id'), asyncHandler(updateUserFavourites));

router.get('/:id/reported-songs', authenticateToken, requireSelfOrRole('id'), asyncHandler(getUserReportedSongs));
router.put('/:id/reported-songs', authenticateToken, requireSelfOrRole('id'), asyncHandler(updateUserReportedSongs));

export default router;
