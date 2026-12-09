const express = require('express');
const mongoose = require('mongoose');
const passport = require('passport');
const router = express.Router();
const User = require('../models/user');
const Notification = require('../models/notification');

// Only return safe user information to the frontend.
function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    firstN: user.firstN,
    lastN: user.lastN,
    username: user.username,
    type: user.type,
    serviceType: user.serviceType,
    dob: user.dob ? user.dob.toISOString().slice(0, 10) : '',
    qualifications: user.qualifications || '',
    active: user.active
  };
}

// Make sure the user is logged in
function requireLogin(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Please log in first.'
    });
  }

  next();
}

// Create and send a notification
function createNotification(data) {
  return Notification.create(data).catch(error => {
    console.error('Failed to create notification:', error.message);

    if (error.errInfo?.details) {
      console.error(
        'MongoDB validation details:',
        JSON.stringify(error.errInfo.details, null, 2)
      );
    }

    return null;
  });
}

// --- Local Registration ---
router.post('/register', async (req, res) => {
  try {
    const {
      email,
      password,
      firstN,
      lastN,
      username,
      dob,
      type,
      serviceType,
      qualifications
    } = req.body;

    if (
      !email?.trim() ||
      !password ||
      !firstN?.trim() ||
      !lastN?.trim() ||
      !dob
    ) {
      return res.status(400).json({
        message: 'First name, last name, email, password, and date of birth are required.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedFirstN = firstN.trim();
    const normalizedLastN = lastN.trim();

    if (
      typeof dob !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dob)
    ) {
      return res.status(400).json({
        message: 'Please provide a valid date of birth that is not in the future.'
      });
    }

    const [year, month, day] = dob.split('-').map(Number);
    const dobDate = new Date(Date.UTC(year, month - 1, day));

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (
      dobDate.getUTCFullYear() !== year ||
      dobDate.getUTCMonth() !== month - 1 ||
      dobDate.getUTCDate() !== day ||
      dobDate > today
    ) {
      return res.status(400).json({
        message: 'Please provide a valid date of birth that is not in the future.'
      });
    }
    // Only allow customer or provider registration publicly.
    const accountType = type || 'customer';

    if (!['customer', 'provider'].includes(accountType)) {
      return res.status(400).json({
        message: 'Invalid account type.'
      });
    }

    // Providers must supply their service information.
    if (
      accountType === 'provider' &&
      (typeof serviceType !== 'string' || !serviceType.trim() || !qualifications?.trim())
    ) {
      return res.status(400).json({
        message: 'Service type and qualifications are required for providers.'
      });
    }

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters.'
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    const normalizedUsername =
      username?.trim() || normalizedEmail.split('@')[0];

    if (await User.findOne({ username: normalizedUsername })) {
      return res.status(409).json({
        message: 'This username is already taken.'
      });
    }

    const user = await User.create({
      email: normalizedEmail,
      password,
      username: normalizedUsername,
      type: accountType,
      firstN: normalizedFirstN,
      lastN: normalizedLastN,
      dob: dobDate,
      active: true,
      loggedIn: false,
      serviceType: accountType === 'provider'
        ? [serviceType.trim().toLowerCase()]
        : [],
      qualifications: accountType === 'provider'
        ? qualifications.trim()
        : ''
    });

    req.login(user, (err) => {
      if (err) {
        console.error('Registration login error:', err.message);
        return res.status(500).json({
          message: 'Registration succeeded, but login failed.'
        });
      }

      return res.status(201).json({
        id: user._id.toString(),
        email: user.email,
        firstN: user.firstN,
        lastN: user.lastN,
        username: user.username,
        type: user.type,
        active: user.active
      });
    });
  } catch (err) {
    console.error('Registration error:', err.message);
    console.error('MongoDB error code:', err.code);
    console.dir(err.errInfo, { depth: null });

    return res.status(500).json({
      message: 'Registration failed. Check the backend logs.'
    });
  }
});

// --- Local Login ---

router.post('/login', (req, res, next) => {
  passport.authenticate('local', async (err, user, info) => {
    if (err) return next(err);

    if (!user) {
      return res.status(401).json({
        message: info?.message || 'Login failed'
      });
    }

    try {
      const sessions = mongoose.connection.collection('sessions');

      const sessionFilter = {
        _id: { $ne: req.sessionID },
        expires: { $gt: new Date() },
        session: { $regex: `"user":"${user.id}"` }
      };

      const existingSession = await sessions.findOne(sessionFilter);

      if (existingSession) {
        if (req.body.forceLogin !== true) {
          return res.status(409).json({
            code: 'SESSION_EXISTS',
            message: 'This account is already logged in on another device.'
          });
        }

        // User confirmed that existing sessions should be ended.
        await sessions.deleteMany(sessionFilter);
      }

      req.login(user, (loginError) => {
        if (loginError) return next(loginError);

        return res.json(publicUser(user));
      });

    } catch (sessionError) {
      return next(sessionError);
    }
  })(req, res, next);
});


// --- Current Session ---
router.get('/user', (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Not authenticated'
    });
  }

  return res.json(publicUser(req.user));
});

// --- Logout ---
router.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);

    if (req.session) {
      req.session.destroy((err) => {
        if (err) return next(err);

        res.clearCookie('connect.sid');
        return res.json({ message: 'Logged out' });
      });
    } else {
      return res.json({ message: 'Logged out' });
    }
  });
});

router.post('/service-types', async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Not authenticated'
    });
  }

  try {
    const user = req.user;

    if (user.type !== 'provider') {
      return res.status(403).json({
        message: 'Only service providers can add service types.'
      });
    }

    const serviceType = typeof req.body.serviceType === 'string'
      ? req.body.serviceType.trim().toLowerCase()
      : '';

    if (!['beauty', 'fitness', 'medical'].includes(serviceType)) {
      return res.status(400).json({
        message: 'Invalid service type.'
      });
    }

    const currentTypes = Array.isArray(user.serviceType) ? user.serviceType : [];

    if (
      currentTypes.some(
        (type) => typeof type === 'string' && type.toLowerCase() === serviceType
      )
    ) {
      return res.status(409).json({
        message: 'You already offer this service type.'
      });
    }

    const updatedTypes = [...currentTypes, serviceType];

    await User.updateOne(
      { _id: user._id },
      { $set: { serviceType: updatedTypes } },
      { runValidators: true }
    );

    return res.json({
      message: 'Service type added.',
      serviceType: updatedTypes
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Could not add service type.'
    });
  }
});

router.post('/edit-account', async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Not authenticated'
    });
  }

  try {
    const user = req.user;
    const { firstN, lastN, dob, qualifications } = req.body;
    const updates = {};

    if (firstN !== undefined) {
      if (typeof firstN !== 'string' || !firstN.trim()) {
        return res.status(400).json({
          message: 'First name cannot be empty.'
        });
      }

      updates.firstN = firstN.trim();
    }

    if (lastN !== undefined) {
      if (typeof lastN !== 'string' || !lastN.trim()) {
        return res.status(400).json({
          message: 'Last name cannot be empty.'
        });
      }

      updates.lastN = lastN.trim();
    }

    if (dob !== undefined) {
      if (typeof dob !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        return res.status(400).json({
          message: 'Please provide a valid date of birth that is not in the future.'
        });
      }

      const [year, month, day] = dob.split('-').map(Number);
      const dobDate = new Date(Date.UTC(year, month - 1, day));

      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);

      if (
        dobDate.getUTCFullYear() !== year ||
        dobDate.getUTCMonth() !== month - 1 ||
        dobDate.getUTCDate() !== day ||
        dobDate > today
      ) {
        return res.status(400).json({
          message: 'Please provide a valid date of birth that is not in the future.'
        });
      }

      updates.dob = dobDate;
    }

    if (qualifications !== undefined && user.type === 'provider') {
      if (typeof qualifications !== 'string' || !qualifications.trim()) {
        return res.status(400).json({
          message: 'Qualifications cannot be empty.'
        });
      }

      updates.qualifications = qualifications.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'No account information was provided.'
      });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: updates },
      { runValidators: true }
    );

    const updatedUser = await User.findById(user._id);

    return res.json({
      message: 'Account updated.',
      user: publicUser(updatedUser)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Could not update account.'
    });
  }
});

router.post('/:id/requestDeletion', requireLogin, async (req, res, next) => {
  try {
    // Find user that requested deletion
    const user = await User.findOne({
      _id: req.params.id,
      active: true
    });

    if(!user) {
      return res.status(404).json({
        message: 'User not found.'
      });
    }

    // Find all admin in the system
    const allAdmin = await User.find({
      type: 'admin',
      active: true
    });

    // Send notification to all admin
    for (const admin of allAdmin) {
      await createNotification({
        user: admin._id,
        kind: 'deletion',
        message: `${user.username} requested account deletion.`
      });
    }
    
    res.json({
      message: 'Account deletion request sent to all admin.',
      user
    });
  } catch (error) {
    next(error);
  } 
});

module.exports = router;