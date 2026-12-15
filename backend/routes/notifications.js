/*
 * @file Backend endpoints for notification related frontend functionalities.
 * @author Samantha Gooden and Carter Moyer
 * Date last modified: 12/15/2026
 */

const express = require('express');
const router = express.Router();
const Notification = require('../models/notification');
const Appointment = require('../models/appointment');
const User = require('../models/user');

function requireLogin(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Please log in first.'
    });
  }

  next();
}

function formatAppointmentTime(date, timeZone = 'America/Chicago') {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

async function userTimeZone(userId) {
  if (!userId) {
    return 'America/Chicago';
  }

  const found = await User.findById(userId).select('timezone');

  return found && found.timezone ? found.timezone : 'America/Chicago';
}

// Carter: I built this backend. Each notification has a customer side and a provider side, each with its own read and shown flags.
router.get('/', requireLogin, async (req, res, next) => {
  try {
    const notifications = await Notification.find({
      $or: [
        { user: req.user._id, isDisplayedToUser: { $ne: false } },
        { provider: req.user._id, isDisplayedToProvider: { $ne: false } }
      ]
    })
      .populate('appointment', 'title startTime endTime status')
      .sort({ timeSent: -1 })
      .limit(50);

    // Carter: Read state is stored per side (readByUser and readByProvider), so each answer carries a plain read flag for whoever asked.
    const result = notifications.map((notification) => {
      const item = notification.toObject();
      let read = true;

      if (notification.user && notification.user.equals(req.user._id)) {
        read = read && Boolean(notification.readByUser);
      }

      if (notification.provider && notification.provider.equals(req.user._id)) {
        read = read && Boolean(notification.readByProvider);
      }

      item.read = read;
      return item;
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post('/read-all', requireLogin, async (req, res, next) => {
  try {
    await Notification.updateMany(
      { user: req.user._id },
      { $set: { readByUser: true } }
    );

    await Notification.updateMany(
      { provider: req.user._id },
      { $set: { readByProvider: true } }
    );

    res.json({ message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/read', requireLogin, async (req, res, next) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [{ user: req.user._id }, { provider: req.user._id }]
    });

    if (!notification) {
      return res.status(404).json({
        message: 'Notification not found.'
      });
    }

    if (notification.user && notification.user.equals(req.user._id)) {
      notification.readByUser = true;
    }

    if (notification.provider && notification.provider.equals(req.user._id)) {
      notification.readByProvider = true;
    }

    await notification.save();

    res.json({ ...notification.toObject(), read: true });
  } catch (error) {
    next(error);
  }
});

// Carter: The delete button. It only hides the notification for the side that asked, the other person keeps theirs.
router.post('/:id/hide', requireLogin, async (req, res, next) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [{ user: req.user._id }, { provider: req.user._id }]
    });

    if (!notification) {
      return res.status(404).json({
        message: 'Notification not found.'
      });
    }

    if (notification.user && notification.user.equals(req.user._id)) {
      notification.isDisplayedToUser = false;
    }

    if (notification.provider && notification.provider.equals(req.user._id)) {
      notification.isDisplayedToProvider = false;
    }

    await notification.save();

    res.json({ message: 'Notification deleted.' });
  } catch (error) {
    next(error);
  }
});

// Carter: The daily reminder run, called by Vercel cron. Makes a reminder for the customer and the provider, each in their own timezone, and never makes the same one twice.
router.get('/reminders/run', async (req, res, next) => {
  try {
    if (
      process.env.CRON_SECRET &&
      req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`
    ) {
      return res.status(401).json({
        message: 'Unauthorized'
      });
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const appointments = await Appointment.find({
      status: 'booked',
      user: { $ne: null },
      startTime: { $gt: now, $lte: cutoff }
    });

    let created = 0;

    for (const appointment of appointments) {
      const customerMessage = `Reminder: "${appointment.title}" is coming up on ${formatAppointmentTime(appointment.startTime, await userTimeZone(appointment.user))}.`;
      const providerMessage = `Reminder: "${appointment.title}" is coming up on ${formatAppointmentTime(appointment.startTime, await userTimeZone(appointment.provider))}.`;

      const customerReminder = await Notification.findOne({
        appointment: appointment._id,
        kind: 'reminder',
        user: appointment.user
      });

      if (!customerReminder) {
        await Notification.create({
          user: appointment.user,
          appointment: appointment._id,
          kind: 'reminder',
          message: customerMessage
        });
        created += 1;
      }

      const providerReminder = await Notification.findOne({
        appointment: appointment._id,
        kind: 'reminder',
        provider: appointment.provider
      });

      if (!providerReminder) {
        await Notification.create({
          provider: appointment.provider,
          appointment: appointment._id,
          kind: 'reminder',
          message: providerMessage
        });
        created += 1;
      }
    }

    res.json({ created });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
