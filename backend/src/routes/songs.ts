import express from 'express';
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
} from '../controllers/songsController';

const router = express.Router();

router.get('/', optionalAuth, getAllSongs);
router.post('/', authenticateToken, createSong);

router.get('/top-rated', getTopRatedSongs);

router.get('/reported', authenticateToken, requireRole('admin', 'moderator'), getAllReportedSongs);

router.post('/last-played', authenticateToken, saveLastPlayedSong);
router.get('/last-played/:idUser', authenticateToken, requireSelfOrRole('idUser'), getLastPlayedSongs);

router.get('/:id', optionalAuth, getSongById);
router.put('/:id', authenticateToken, updateSong);
router.delete('/:id', authenticateToken, deleteSong);

router.get('/:id/history', getSongHistoryVersions);
router.get('/:id/history/:version', getSongHistoryVersion);

router.get('/:id/tablature', downloadTablature);

router.post('/:songId/comments', authenticateToken, commentLimiter, addCommentToSong);
router.delete('/:songId/comments/:commentId', authenticateToken, deleteCommentFromSong);

router.post('/:id/ratings', authenticateToken, rateSong);

export default router;
