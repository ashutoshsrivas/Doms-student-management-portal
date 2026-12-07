const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/settingsController');
const { authenticateToken, authorizeRole, denyRawRoles } = require('../middleware/auth');

// Admins only — not the coordinator alias.
router.use(authenticateToken, authorizeRole('ADMIN'), denyRawRoles('COORDINATOR'));

router.get('/mail', ctrl.getMail);
router.put('/mail', ctrl.saveMail);
router.post('/mail/test', ctrl.testMail);

module.exports = router;
