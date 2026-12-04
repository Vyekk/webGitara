import express from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken, optionalAuth } from '../middleware/authenticateToken';
import { requireRole, requireSelfOrRole } from '../middleware/authorize';
import { commentLimiter } from '../middleware/rateLimiter';
import {
    getAllSongs,
    getSongById,
    createSong,
    updateSong,
    deleteSong,
    addCommentToSong,
    deleteCommentFromSong,
    rateSong,
    saveLastPlayedSong,
    getTopRatedSongs,
    getLastPlayedSongs,
    getSongHistoryVersions,
    getSongHistoryVersion,
    downloadTablature,
    getAllReportedSongs,
    dismissSongReports,
    restoreSong,
} from '../controllers/songsController';

const router = express.Router();

router.get('/', optionalAuth, asyncHandler(getAllSongs));
router.post('/', authenticateToken, asyncHandler(createSong));

router.get('/top-rated', asyncHandler(getTopRatedSongs));

router.get('/reported', authenticateToken, requireRole('admin', 'moderator'), asyncHandler(getAllReportedSongs));

router.post('/last-played', authenticateToken, asyncHandler(saveLastPlayedSong));
router.get('/last-played/:idUser', authenticateToken, requireSelfOrRole('idUser'), asyncHandler(getLastPlayedSongs));

router.get('/:id', optionalAuth, asyncHandler(getSongById));
router.put('/:id', authenticateToken, asyncHandler(updateSong));
router.delete('/:id', authenticateToken, asyncHandler(deleteSong));

router.get('/:id/history', asyncHandler(getSongHistoryVersions));
router.get('/:id/history/:version', optionalAuth, asyncHandler(getSongHistoryVersion));

router.get('/:id/tablature', optionalAuth, asyncHandler(downloadTablature));

router.post('/:songId/comments', authenticateToken, commentLimiter, asyncHandler(addCommentToSong));
router.delete('/:songId/comments/:commentId', authenticateToken, asyncHandler(deleteCommentFromSong));

router.post('/:id/restore', authenticateToken, requireRole('admin', 'moderator'), asyncHandler(restoreSong));
router.delete('/:id/reports', authenticateToken, requireRole('admin', 'moderator'), asyncHandler(dismissSongReports));

router.post('/:id/ratings', authenticateToken, asyncHandler(rateSong));

export default router;
