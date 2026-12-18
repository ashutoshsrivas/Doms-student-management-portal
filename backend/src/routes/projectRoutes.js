const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/projectController');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

// Students
router.get('/my', ctrl.myRounds);
router.get('/rounds/:id/classmates', ctrl.classmates);
router.post('/rounds/:id/preferences', ctrl.addPreference);
router.put('/rounds/:id/preferences/order', ctrl.reorderPreferences);
router.delete('/rounds/:id/preferences/:projectId', ctrl.removePreference);
router.post('/rounds/:id/proposals', ctrl.propose);
router.post('/proposals/:proposalId/invite', ctrl.inviteMore);
router.post('/proposals/:proposalId/cancel-invite', ctrl.cancelInvite);
router.post('/proposals/:proposalId/withdraw', ctrl.withdraw);
router.post('/proposals/:proposalId/respond', ctrl.respond);

// Staff (admin, HOD, coordinator) — each handler checks the role
router.get('/rounds', ctrl.listRounds);
router.post('/rounds', ctrl.createRound);
router.get('/rounds/:id/manage', ctrl.manageRound);
router.patch('/rounds/:id', ctrl.updateRound);
router.delete('/rounds/:id', ctrl.deleteRound);
router.post('/rounds/:id/projects', ctrl.saveProject);
router.post('/rounds/:id/projects/import', ctrl.importProjects);
router.post('/rounds/:id/projects/mode', ctrl.setBoardMode);
router.post('/rounds/:id/selections', ctrl.selectStudent);
router.post('/rounds/:id/selections/remove', ctrl.unselectStudent);
router.post('/rounds/:id/rejections', ctrl.rejectApplicant);
router.patch('/items/:projectId', ctrl.saveProject);
router.delete('/items/:projectId', ctrl.deleteProject);
router.post('/rounds/:id/match', ctrl.runMatching);
router.post('/rounds/:id/boards/even', ctrl.evenOutBoards);
router.post('/rounds/:id/move', ctrl.moveStudent);
router.post('/rounds/:id/teams', ctrl.createTeam);
router.patch('/teams/:teamId', ctrl.updateTeam);
router.delete('/teams/:teamId', ctrl.deleteTeam);

module.exports = router;
