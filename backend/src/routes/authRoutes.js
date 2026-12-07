const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticateToken, authorizeRole, restrictRoleGrants } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

// Public routes
router.post('/signup', authController.signup);
router.post('/login', authController.login);
router.post('/refresh-token', authController.refreshToken);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password/confirm', authController.resetPasswordWithToken);

// Protected routes
router.get('/profile', authenticateToken, authController.getProfile);
router.put('/profile', authenticateToken, upload.single('profileImage'), authController.updateProfile);
router.post('/logout', authenticateToken, authController.logout);
router.post('/reset-password', authenticateToken, authController.resetPassword);

// Admin only routes
router.get(
  '/pending-requests',
  authenticateToken,
  authorizeRole('ADMIN', 'HOD'),
  authController.getPendingRequests
);
router.post(
  '/approve-user',
  authenticateToken,
  authorizeRole('ADMIN', 'HOD'),
  restrictRoleGrants,
  authController.approveUser
);
router.post(
  '/reject-user',
  authenticateToken,
  authorizeRole('ADMIN', 'HOD'),
  authController.rejectUser
);

module.exports = router;
