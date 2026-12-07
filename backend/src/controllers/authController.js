const jwt = require('jsonwebtoken');
const { sequelize, User, Role, UserRole, AcademicSession } = require('../models');
const { effectiveRole } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { uploadToS3, deleteFromS3 } = require('../utils/s3Upload');
const { sendMail } = require('../utils/mailer');

const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.approvedRole,
      status: user.status,
    },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );
};

const generateRefreshToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      typ: 'refresh',
    },
    REFRESH_SECRET,
    { expiresIn: '7d' }
  );
};

const authController = {
  // Sign up
  signup: async (req, res) => {
    const { email, password, firstName, lastName, phoneNumber, requestedRole } = req.body;

    // Validation
    if (!email || !password || !firstName || !lastName || !requestedRole) {
      return res.status(400).json({
        message: 'Email, password, name, and requested role are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters',
      });
    }

    // Verify requested role is valid (cheap check before opening a tx)
    const validRoles = [
      'ADMIN',
      'HOD',
      'FACULTY',
      'CHAIR_HEAD',
      'COORDINATOR',
      'PLACEMENT_COORDINATOR',
      'TRAINER',
      'STUDENT',
      'MENTOR',
    ];

    if (!validRoles.includes(requestedRole)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    try {
      const result = await sequelize.transaction(async (t) => {
        const existingUser = await User.findOne({ where: { email }, transaction: t });
        if (existingUser) {
          const err = new Error('Email already registered');
          err.status = 409;
          throw err;
        }

        let initialStatus = 'PENDING';
        let initialApprovedRole = null;

        if (requestedRole === 'ADMIN') {
          // Lock matching admin rows so concurrent signups can't both bootstrap.
          const adminCount = await User.count({
            where: { approvedRole: 'ADMIN', status: 'ACTIVE' },
            transaction: t,
            lock: t.LOCK.UPDATE,
          });

          if (adminCount === 0) {
            initialStatus = 'ACTIVE';
            initialApprovedRole = 'ADMIN';
          }
        }

        const user = await User.create({
          email,
          password,
          firstName,
          lastName,
          phoneNumber,
          requestedRole,
          approvedRole: initialApprovedRole,
          status: initialStatus,
          verificationToken: crypto.randomBytes(20).toString('hex'),
        }, { transaction: t });

        if (initialApprovedRole === 'ADMIN') {
          let role = await Role.findOne({ where: { name: 'ADMIN' }, transaction: t });
          if (!role) {
            role = await Role.create({
              name: 'ADMIN',
              description: 'System Administrator',
            }, { transaction: t });
          }
          await UserRole.create({
            userId: user.id,
            roleId: role.id,
          }, { transaction: t });
        }

        return { user, initialStatus, initialApprovedRole };
      });

      res.status(201).json({
        message: result.initialStatus === 'ACTIVE'
          ? 'Admin account created and activated successfully!'
          : 'Signup successful. Your request is pending admin approval.',
        userId: result.user.id,
        email: result.user.email,
        status: result.user.status,
        approvedRole: result.initialApprovedRole,
      });
    } catch (error) {
      if (error.status === 409) {
        return res.status(409).json({ message: error.message });
      }
      console.error('Signup error:', error);
      res.status(500).json({ message: 'Signup failed' });
    }
  },

  // Login
  login: async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: 'Email and password are required',
      });
    }

    try {
      const user = await User.findOne({
        where: { email },
        include: {
          model: Role,
          through: { attributes: [] },
        },
      });

      if (!user) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      // Check if user status is approved
      if (user.status === 'PENDING') {
        return res.status(403).json({
          message: 'Your account is pending admin approval',
          status: 'PENDING',
        });
      }

      if (user.status === 'REJECTED') {
        return res.status(403).json({
          message: 'Your account request has been rejected',
          status: 'REJECTED',
        });
      }

      if (user.status === 'INACTIVE') {
        return res.status(403).json({
          message: 'Your account is inactive',
          status: 'INACTIVE',
        });
      }

      // Verify password
      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      if (!user.approvedRole) {
        return res.status(403).json({
          message: 'No role assigned to your account',
        });
      }

      // Update last login
      await user.update({ lastLogin: new Date() });

      // Generate tokens
      const token = generateToken(user);
      const refreshToken = generateRefreshToken(user);

      res.json({
        message: 'Login successful',
        token,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: effectiveRole(user.approvedRole),
          approvedRole: user.approvedRole,
          socialMediaManager: !!user.socialMediaManager,
          status: user.status,
          profileImage: user.profileImage,
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ message: 'Login failed' });
    }
  },

  // Refresh token
  refreshToken: async (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ message: 'Refresh token required' });
    }

    try {
      const decoded = jwt.verify(refreshToken, REFRESH_SECRET);

      if (decoded.typ !== 'refresh') {
        return res.status(401).json({ message: 'Invalid refresh token' });
      }

      const user = await User.findByPk(decoded.id);

      if (!user) {
        return res.status(401).json({ message: 'Invalid refresh token' });
      }

      if (user.status !== 'ACTIVE' || !user.approvedRole) {
        return res.status(401).json({ message: 'Account is not active' });
      }

      const newToken = generateToken(user);

      res.json({
        token: newToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: effectiveRole(user.approvedRole),
          approvedRole: user.approvedRole,
          socialMediaManager: !!user.socialMediaManager,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Token refresh error:', error);
      res.status(401).json({ message: 'Invalid refresh token' });
    }
  },

  // Get pending requests (Admin only)
  getPendingRequests: async (req, res) => {
    try {
      const pendingUsers = await User.findAll({
        where: { status: 'PENDING' },
        order: [['createdAt', 'DESC']],
        attributes: {
          exclude: ['password', 'verificationToken', 'resetPasswordToken'],
        },
      });

      res.json({
        count: pendingUsers.length,
        users: pendingUsers,
      });
    } catch (error) {
      console.error('Get pending requests error:', error);
      res.status(500).json({ message: 'Failed to fetch pending requests' });
    }
  },

  // Approve user request (Admin only)
  approveUser: async (req, res) => {
    const { userId, approvedRole, department } = req.body;

    if (!userId || !approvedRole) {
      return res.status(400).json({
        message: 'userId and approvedRole are required',
      });
    }

    try {
      const user = await User.findByPk(userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Check if role is valid
      const validRoles = [
        'ADMIN',
        'HOD',
        'FACULTY',
        'CHAIR_HEAD',
        'COORDINATOR',
        'PLACEMENT_COORDINATOR',
        'TRAINER',
        'STUDENT',
        'MENTOR',
      ];

      if (!validRoles.includes(approvedRole)) {
        return res.status(400).json({ message: 'Invalid role' });
      }

      // Update user
      await user.update({
        approvedRole,
        status: 'ACTIVE',
        department: department || user.department,
      });

      // Get or create role
      let role = await Role.findOne({ where: { name: approvedRole } });
      if (!role) {
        role = await Role.create({
          name: approvedRole,
          description: `${approvedRole} role`,
        });
      }

      // Assign role to user
      await UserRole.findOrCreate({
        where: { userId, roleId: role.id },
      });

      res.json({
        message: 'User approved successfully',
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          approvedRole: user.approvedRole,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Approve user error:', error);
      res.status(500).json({ message: 'Failed to approve user' });
    }
  },

  // Reject user request (Admin only)
  rejectUser: async (req, res) => {
    const { userId, reason } = req.body;

    if (!userId) {
      return res.status(400).json({ message: 'userId is required' });
    }

    try {
      const user = await User.findByPk(userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      await user.update({
        status: 'REJECTED',
        metadata: {
          ...user.metadata,
          rejectionReason: reason,
          rejectedAt: new Date(),
        },
      });

      res.json({
        message: 'User request rejected',
        user: {
          id: user.id,
          email: user.email,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Reject user error:', error);
      res.status(500).json({ message: 'Failed to reject user' });
    }
  },

  // Get user profile
  getProfile: async (req, res) => {
    try {
      const user = await User.findByPk(req.user.id, {
        include: {
          model: Role,
          through: { attributes: [] },
        },
        attributes: {
          exclude: ['password', 'verificationToken', 'resetPasswordToken'],
        },
      });

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Return the full profile shape the UI expects
      res.json({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phoneNumber: user.phoneNumber,
        department: user.department,
        employeeId: user.employeeId,
        registrationNumber: user.registrationNumber,
        socialMediaManager: !!user.socialMediaManager,
        requestedRole: user.requestedRole,
        approvedRole: user.approvedRole,
        role: effectiveRole(user.approvedRole), // kept for components that read `role`
        status: user.status,
        profileImage: user.profileImage,
        isVerified: user.isVerified,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
      });
    } catch (error) {
      console.error('Get profile error:', error);
      res.status(500).json({ message: 'Failed to fetch profile' });
    }
  },

  // Update user profile
  updateProfile: async (req, res) => {
    const { firstName, lastName, phoneNumber, department } = req.body;
    const userId = req.user.id;

    try {
      const user = await User.findByPk(userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      let profileImageUrl = user.profileImage;

      // Handle profile image upload to S3
      if (req.file) {
        try {
          // Delete old image from S3 if it exists
          if (user.profileImage) {
            await deleteFromS3(user.profileImage);
          }

          // Upload new image to S3
          profileImageUrl = await uploadToS3(
            req.file.buffer,
            req.file.originalname,
            req.file.mimetype
          );
        } catch (error) {
          console.error('Image upload error:', error);
          return res.status(500).json({ message: 'Failed to upload image' });
        }
      }

      // Update user profile
      await user.update({
        firstName: firstName || user.firstName,
        lastName: lastName || user.lastName,
        phoneNumber: phoneNumber || user.phoneNumber,
        department: department || user.department,
        profileImage: profileImageUrl,
      });

      res.json({
        message: 'Profile updated successfully',
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phoneNumber: user.phoneNumber,
          department: user.department,
          employeeId: user.employeeId,
          registrationNumber: user.registrationNumber,
          requestedRole: user.requestedRole,
          approvedRole: user.approvedRole,
          role: effectiveRole(user.approvedRole),
          status: user.status,
          profileImage: profileImageUrl,
        },
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ message: 'Failed to update profile' });
    }
  },

  // Logout
  logout: (req, res) => {
    // Token is client-side managed, so just send success
    res.json({ message: 'Logged out successfully' });
  },

  // Reset password
  resetPassword: async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: 'Current password and new password are required',
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        message: 'New password must be at least 8 characters',
      });
    }

    try {
      const user = await User.findByPk(userId);

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Verify current password
      const isPasswordValid = await user.comparePassword(currentPassword);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Current password is incorrect' });
      }

      // Check if new password is same as current
      if (currentPassword === newPassword) {
        return res.status(400).json({
          message: 'New password must be different from current password',
        });
      }

      // Update password (will be hashed by beforeUpdate hook)
      user.password = newPassword;
      await user.save();

      res.json({
        message: 'Password reset successfully',
      });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ message: 'Failed to reset password' });
    }
  },

  // POST /api/auth/forgot-password — mail a one-time link to set a new
  // password. Says the same thing whether or not the address has an
  // account, so the form cannot be used to find out who is registered.
  forgotPassword: async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const reply = () => res.json({
      message: 'If that email has an account, a link to set a new password is on its way. It works for one hour.',
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter the email you sign in with' });
    }
    // Behind the Apache proxy every request comes from 127.0.0.1, so take
    // the visitor's address from the header the proxy adds.
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip;
    if (!allowResetRequest(email, ip)) {
      return res.status(429).json({ message: 'Too many requests. Please wait a few minutes and try again.' });
    }
    try {
      const user = await User.findOne({ where: { email } });
      if (!user || user.status !== 'ACTIVE' || !user.approvedRole) return reply();

      const token = crypto.randomBytes(32).toString('hex');
      // Only a hash is kept: someone reading the database cannot use it.
      user.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
      user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save({ hooks: false });

      const origin = String(process.env.FRONTEND_ORIGIN || 'http://localhost:3000').split(',')[0].trim().replace(/\/$/, '');
      const link = `${origin}/auth/reset-password?token=${token}`;
      const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'there';
      try {
        await sendMail({
          to: user.email,
          subject: 'Set a new password for the GESoM portal',
          text: `Hello ${name},\n\nSomeone asked to reset the password for your GESoM portal account. To set a new one, open this link within the next hour:\n\n${link}\n\nIf this was not you, ignore this email: your password stays as it is.\n\nGraphic Era School of Management`,
          html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2937;max-width:520px">
  <p>Hello ${escapeHtml(name)},</p>
  <p>Someone asked to reset the password for your GESoM portal account. To set a new one, use this button within the next hour:</p>
  <p style="margin:28px 0"><a href="${link}" style="background:#1d4ed8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600">Set a new password</a></p>
  <p style="font-size:13px;color:#6b7280">Or paste this into your browser:<br>${link}</p>
  <p style="font-size:13px;color:#6b7280">If this was not you, ignore this email: your password stays as it is.</p>
  <p>Graphic Era School of Management</p>
</div>`,
        });
      } catch (mailErr) {
        console.error('forgotPassword mail error:', mailErr.message);
        return res.status(503).json({ message: 'The portal could not send email just now. Please try again later or contact the office.' });
      }
      return reply();
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ message: 'Something went wrong. Please try again.' });
    }
  },

  // POST /api/auth/reset-password/confirm — set the new password from the
  // emailed link. The link works once.
  resetPasswordWithToken: async (req, res) => {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ message: 'This link is not valid. Ask for a new one.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'The new password must be at least 8 characters' });
    }
    try {
      const user = await User.findOne({
        where: { resetPasswordToken: crypto.createHash('sha256').update(token).digest('hex') },
      });
      if (!user || !user.resetPasswordExpires || new Date(user.resetPasswordExpires) < new Date()) {
        return res.status(400).json({ message: 'This link has expired or was already used. Ask for a new one.' });
      }
      user.password = password;  // hashed by the beforeUpdate hook
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;
      await user.save();
      res.json({ message: 'Your password has been changed. You can sign in now.' });
    } catch (error) {
      console.error('Reset with token error:', error);
      res.status(500).json({ message: 'Failed to set the new password' });
    }
  },
};

// A few requests per address, and per connection, so the form cannot be
// used to flood someone's inbox. Kept in memory: a restart clears it.
const resetRequests = new Map();
function allowResetRequest(email, ip) {
  const now = Date.now();
  const hit = (key, limit, windowMs) => {
    const recent = (resetRequests.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) { resetRequests.set(key, recent); return false; }
    recent.push(now);
    resetRequests.set(key, recent);
    return true;
  };
  if (resetRequests.size > 5000) resetRequests.clear();
  return hit(`e:${email}`, 3, 15 * 60 * 1000) && hit(`i:${ip}`, 20, 60 * 60 * 1000);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

module.exports = authController;
