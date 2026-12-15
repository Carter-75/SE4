/*
 * @file Backend endpoints for authentication and user related frontend functionalities.
 * @author Samantha Gooden, Carter Moyer, and Charlie Vehige
 * Date last modified: 12/15/2026
 */

const express = require('express');
const mongoose = require('mongoose');
const passport = require('passport');
const router = express.Router();
const User = require('../models/user');
const Notification = require('../models/notification');
const Appointment = require('../models/appointment');


/* 
 * Returns safe user information to the frontend.
 */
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
    timezone: user.timezone || 'America/Chicago',
    active: user.active
  };
}

/*
 * Formats appointment times for notifications.
 */
function formatAppointmentTime(date, timeZone = 'America/Chicago') {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

/*
 * Get the specified user's time zone.
 */
async function userTimeZone(userId) {
  if (!userId) {
    return 'America/Chicago';
  }

  const found = await User.findById(userId).select('timezone');

  return found && found.timezone ? found.timezone : 'America/Chicago';
}

/*
 * Check to ensure the user is logged in.
 */
function requireLogin(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Please log in first.'
    });
  }

  next();
}

/*
 * Check to ensure the user is an administrator.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.type !== 'admin' || req.user.active != true) {
    return res.status(403).json({ message: 'Administrator access required.' });
  }
  next();
}

/*
 * Creates and sends a notification.
 */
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

    // Carter: Passwords must be at least 8 characters. The register page checks this too.
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters.'
      });
    }

    // Carter: I check email and username first so duplicates get a clear message instead of a database error.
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
      // Carter: The one session rule. I built the first version as a hard block. Samantha reworked it so the user can overwrite the old session instead.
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
// Carter: Logout destroys the session on the server and clears the cookie.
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

// Carter: I built this so providers can add a service type in Settings. It only adds, never removes.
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

// Carter: I built this for the Settings Edit Account form. It only changes the fields that were sent.
router.post('/edit-account', async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Not authenticated'
    });
  }

  try {
    const user = req.user;
    const { firstN, lastN, dob, qualifications, timezone } = req.body;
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

    // Carter: Intl throws on a fake timezone, so a bad zone gets refused here instead of breaking time displays later.
    if (timezone !== undefined) {
      let validTimezone = typeof timezone === 'string' && timezone.length > 0;

      if (validTimezone) {
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        } catch {
          validTimezone = false;
        }
      }

      if (!validTimezone) {
        return res.status(400).json({
          message: 'Please choose a valid timezone.'
        });
      }

      updates.timezone = timezone;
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

/*
 * Send a notification to all admin in the system upon a user requesting account deletion.
 */
router.post('/:id/requestDeletion', requireLogin, async (req, res, next) => {
  try {
    // Find user that requested deletion
    const user = await User.findOne({
      _id: req.params.id,
      active: true
    });

    if (!user) {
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
      user: publicUser(user)
    });
  } catch (error) {
    next(error);
  }
});

//Admin search users
// Carter: This list includes admins now, so an admin created in User Control shows up and can be edited.
router.get('/admin/users', requireLogin, requireAdmin, async (req, res) => {
  try {
    const users = await User.find({})
      .select('_id firstN lastN username type serviceType active email dob qualifications')
      .sort({ firstN: 1, lastN: 1 })
      .lean();

    return res.json(users);

  } catch (error) {
    console.error('Error retrieving users:', error);

    return res.status(500).json({
      message: 'Unable to retrieve users.'
    });
  }
});

// Carter: I built this so an admin can create an account of any type from User Control, including another admin. Same checks as register.
router.post('/admin/users', requireLogin, requireAdmin, async (req, res) => {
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
      !username?.trim() ||
      !dob
    ) {
      return res.status(400).json({
        message: 'Username, first name, last name, email, password, and date of birth are required.'
      });
    }

    const accountType = type || 'customer';

    if (!['customer', 'provider', 'admin'].includes(accountType)) {
      return res.status(400).json({
        message: 'Invalid account type.'
      });
    }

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

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters.'
      });
    }

    if (
      accountType === 'provider' &&
      (typeof serviceType !== 'string' || !serviceType.trim() || !qualifications?.trim())
    ) {
      return res.status(400).json({
        message: 'Service type and qualifications are required for providers.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    const normalizedUsername = username.trim();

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
      firstN: firstN.trim(),
      lastN: lastN.trim(),
      dob: dobDate,
      active: true,
      serviceType: accountType === 'provider'
        ? [serviceType.trim().toLowerCase()]
        : [],
      qualifications: accountType === 'provider'
        ? qualifications.trim()
        : ''
    });

    return res.status(201).json({
      message: 'Account created.',
      user: publicUser(user)
    });

  } catch (error) {
    console.error('Error creating user:', error);

    return res.status(500).json({
      message: 'Unable to create the account.'
    });
  }
});

// Carter: I built this so an admin can edit any user's details from User Control.
router.post('/admin/users/:id/edit', requireLogin, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid user ID.'
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        message: 'User not found.'
      });
    }

    const updates = {};

    if (typeof req.body.firstN === 'string' && req.body.firstN.trim()) {
      updates.firstN = req.body.firstN.trim();
    }

    if (typeof req.body.lastN === 'string' && req.body.lastN.trim()) {
      updates.lastN = req.body.lastN.trim();
    }

    if (req.body.dob) {
      if (
        typeof req.body.dob !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(req.body.dob)
      ) {
        return res.status(400).json({
          message: 'Please provide a valid date of birth that is not in the future.'
        });
      }

      const [year, month, day] = req.body.dob.split('-').map(Number);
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

    if (user.type === 'provider') {
      if (typeof req.body.qualifications === 'string') {
        updates.qualifications = req.body.qualifications.trim();
      }

      if (req.body.serviceType !== undefined) {
        const types = Array.isArray(req.body.serviceType)
          ? req.body.serviceType
          : [req.body.serviceType];

        const cleaned = types
          .filter(t => typeof t === 'string')
          .map(t => t.trim().toLowerCase())
          .filter(t => ['beauty', 'fitness', 'medical'].includes(t));

        if (cleaned.length === 0) {
          return res.status(400).json({
            message: 'Please choose a valid service type.'
          });
        }

        updates.serviceType = cleaned;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'Nothing to update.'
      });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: updates },
      { runValidators: true }
    );

    const updated = await User.findById(user._id);

    return res.json({
      message: 'Account updated.',
      user: publicUser(updated)
    });

  } catch (error) {
    console.error('Error editing user:', error);

    return res.status(500).json({
      message: 'Unable to update the account.'
    });
  }
});

// Get customer registration data for administrator reports
router.get('/admin/reports/customers', requireLogin, requireAdmin, async (req, res) => {
  try {
    const customers = await User.find({
      type: 'customer'
    })
      .select('_id createdAt')
      .sort({ createdAt: 1 })
      .lean();

    return res.json(customers);

  } catch (error) {
    console.error('Error retrieving customer report data:', error);

    return res.status(500).json({
      message: 'Unable to retrieve customer report data.'
    });
  }
});

// --- Admin: Soft Delete User ---
router.delete(
  '/admin/users/:id',
  requireLogin,
  requireAdmin,
  async (req, res) => {
    try {
      const userId = req.params.id;

      // Validate the user ID
      if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
          message: 'Invalid user ID.'
        });
      }

      // Find the customer or provider being deleted
      const user = await User.findOne({
        _id: userId,
        type: { $in: ['customer', 'provider'] }
      });

      if (!user) {
        return res.status(404).json({
          message: 'User not found or cannot be deleted.'
        });
      }

      // Use the same cutoff for all appointment changes
      const now = new Date();

      let cancelledCount = 0;
      let unbookedCount = 0;

      // Soft delete the account
      user.active = false;
      await user.save();

      // Find upcoming appointments where this user
      // is the service provider
      const providerAppointments = await Appointment.find({
        provider: user._id,
        startTime: { $gt: now },
        status: { $in: ['active', 'booked'] }
      });

      // Cancel the provider's upcoming appointments
      for (const appointment of providerAppointments) {
        const cancelled = await Appointment.findOneAndUpdate(
          {
            _id: appointment._id,
            provider: user._id,
            startTime: { $gt: now },
            status: { $in: ['active', 'booked'] }
          },
          {
            $set: { status: 'cancelled' }
          },
          {
            new: true,
            runValidators: true
          }
        );

        if (!cancelled) {
          continue;
        }

        cancelledCount++;

        // Notify the customer if the appointment was booked
        // Carter: The note just says cancelled now, with no reason. That was Professor Mao's feedback at the final demo.
        if (cancelled.user) {
          await createNotification({
            user: cancelled.user,
            appointment: cancelled._id,
            kind: 'cancelled',
            message:
              `"${cancelled.title}" on ` +
              `${formatAppointmentTime(cancelled.startTime, await userTimeZone(cancelled.user))} ` +
              'was cancelled.'
          });
        }
      }

      // Find upcoming appointments booked by this user
      const bookedAppointments = await Appointment.find({
        user: user._id,
        provider: { $ne: user._id },
        startTime: { $gt: now },
        status: 'booked'
      });

      // Unbook the user's upcoming appointments
      for (const appointment of bookedAppointments) {
        const unbooked = await Appointment.findOneAndUpdate(
          {
            _id: appointment._id,
            user: user._id,
            provider: { $ne: user._id },
            startTime: { $gt: now },
            status: 'booked'
          },
          {
            $set: {
              user: null,
              status: 'active'
            }
          },
          {
            new: true,
            runValidators: true
          }
        );

        if (!unbooked) {
          continue;
        }

        unbookedCount++;

        // Notify the provider
        // Carter: Same here. Just says unbooked, no reason.
        await createNotification({
          provider: unbooked.provider,
          appointment: unbooked._id,
          kind: 'unbooked',
          message:
            `"${unbooked.title}" on ` +
            `${formatAppointmentTime(unbooked.startTime, await userTimeZone(unbooked.provider))} ` +
            'was unbooked.'
        });
      }

      // Remove the deleted user's existing login sessions
      await mongoose.connection
        .collection('sessions')
        .deleteMany({
          session: {
            $regex: `"user":"${user.id}"`
          }
        });

      return res.json({
        message: 'User account deactivated successfully.',
        userId: user.id,
        active: false,
        cancelledAppointments: cancelledCount,
        unbookedAppointments: unbookedCount
      });

    } catch (error) {
      console.error('Error deactivating user:', error);

      return res.status(500).json({
        message: 'Unable to complete account deactivation.'
      });
    }
  }
);

module.exports = router;
