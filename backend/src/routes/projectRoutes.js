const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/projectController');
const swaps = require('../controllers/projectSwapController');
const boards = require('../controllers/projectBoardController');
const files = require('../controllers/projectFileController');
const { projectFileUpload } = require('../middleware/upload');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

// Students
router.get('/my', ctrl.myRounds);
router.get('/rounds/:id/classmates', ctrl.classmates);
router.get('/rounds/:id/swap-options', swaps.swapOptions);
router.post('/rounds/:id/swaps', swaps.requestSwap);
router.post('/swaps/:swapId/respond', swaps.respondSwap);
router.post('/swaps/:swapId/cancel', swaps.cancelSwap);
router.get('/rounds/:id/team-feed', boards.teamFeed);
router.get('/items/:projectId/detail', files.detail);
router.post('/items/:projectId/files', files.withUpload(projectFileUpload.single('file')), files.uploadProjectFile);
router.post('/posts/:postId/files', files.withUpload(projectFileUpload.single('file')), files.uploadPostFile);
router.delete('/files/:fileId', files.deleteFile);
router.post('/rounds/:id/team-messages', boards.sendMessage);

// Faculty (and staff): published teams and swap approvals
router.get('/board-view', swaps.boardView);
router.post('/swaps/:swapId/approve', swaps.approveSwap);
router.post('/swaps/:swapId/reject', swaps.rejectSwap);
router.get('/faculty-search', swaps.facultySearch);
router.post('/rounds/:id/posts', boards.createPost);
router.delete('/posts/:postId', boards.deletePost);
router.get('/teams/:teamId/messages', boards.teamMessages);
router.post('/messages/:messageId/hide', boards.hideMessage);
router.get('/teams/:teamId/assessment', boards.assessTeam);
router.put('/teams/:teamId/assessment', boards.saveMarks);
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
router.get('/rounds/:id/board-members', swaps.boards);
router.post('/rounds/:id/board-members', swaps.addBoardMember);
router.post('/rounds/:id/board-members/remove', swaps.removeBoardMember);
router.post('/rounds/:id/board-members/fill', swaps.fillBoards);
router.get('/rounds/:id/swaps', swaps.roundSwaps);
router.patch('/teams/:teamId/board', swaps.setTeamBoard);
router.put('/rounds/:id/rubric', boards.setRubric);
router.get('/rounds/:id/results', boards.results);
router.post('/rounds/:id/move', ctrl.moveStudent);
router.post('/rounds/:id/teams', ctrl.createTeam);
router.patch('/teams/:teamId', ctrl.updateTeam);
router.delete('/teams/:teamId', ctrl.deleteTeam);

module.exports = router;
