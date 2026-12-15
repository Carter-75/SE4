/*
 * @file Backend endpoints for appointment related frontend functionalities.
 * @author Samantha Gooden and Carter Moyer
 * Date last modified: 12/15/2026
 */

const express = require('express');
const router = express.Router();
const Appointment = require('../models/appointment');
const Notification = require('../models/notification');
const User = require('../models/user');

// Make sure the user is logged in
function requireLogin(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({
      message: 'Please log in first.'
    });
  }

  next();
}

// Only providers can create appointment slots
function requireProvider(req, res, next) {
  if (req.user.type !== 'provider') {
    return res.status(403).json({
      message: 'Only providers can create appointment slots.'
    });
  }

  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.type !== 'admin' || req.user.active !== true) {
    return res.status(403).json({
      message: 'Only administrators can access this resource.'
    });
  }
  next();
}

// Carter: Admins can book too, not just customers and providers.
function requireBooker(req, res, next) {
  if (req.user.type !== 'customer' && req.user.type !== 'provider' && req.user.type !== 'admin') {
    return res.status(403).json({
      message: 'Only customers, providers, and administrators can book appointments.'
    });
  }

  next();
}

// Carter: Providers create their own slots. Admins create slots for the provider they pick, using that provider's service types and timezone.
function requireProviderOrAdmin(req, res, next) {
  if (req.user.type !== 'provider' && req.user.type !== 'admin') {
    return res.status(403).json({
      message: 'Only providers can create appointment slots.'
    });
  }

  next();
}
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

// Carter: Turns a typed in date and time into UTC using the given timezone. Providers' slot times are read in their own timezone.
function centralTimeToUTC(date, time, timeZone = 'America/Chicago') {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);

  const desiredUTC = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  let timestamp = desiredUTC;

  for (let i = 0; i < 3; i++) {
    const parts = formatter.formatToParts(new Date(timestamp));
    const values = Object.fromEntries(
      parts.map(part => [part.type, part.value])
    );

    const displayedAsUTC = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute)
    );

    timestamp += desiredUTC - displayedAsUTC;
  }

  return new Date(timestamp);
}

// Create an available appointment slot
router.post(
  '/slots',
  requireLogin,
  requireProviderOrAdmin,
  async (req, res, next) => {
    try {
      const {
        serviceType,
        appointmentTitle,
        date,
        startTime,
        endTime,
        description
      } = req.body;

      let slotProvider = req.user;

      if (req.user.type === 'admin') {
        if (!req.body.providerId) {
          return res.status(400).json({
            message: 'Please choose a provider.'
          });
        }

        slotProvider = await User.findOne({
          _id: req.body.providerId,
          type: 'provider',
          active: true
        });

        if (!slotProvider) {
          return res.status(404).json({
            message: 'Provider not found.'
          });
        }
      }

      if (
        !serviceType ||
        !appointmentTitle ||
        !date ||
        !startTime ||
        !endTime
      ) {
        return res.status(400).json({
          message: 'Please fill in all required fields.'
        });
      }

      const category = serviceType.toLowerCase();

      if (!['beauty', 'medical', 'fitness'].includes(category)) {
        return res.status(400).json({
          message: 'Invalid service type.'
        });
      }

      // Verify the provider is creating an appointment for their registered service type.
      const registeredServiceTypes = slotProvider.serviceType;

      if (
        !Array.isArray(registeredServiceTypes) ||
        !registeredServiceTypes.some(
          type => typeof type === 'string' &&
            type.toLowerCase() === category
        )
      ) {
        return res.status(403).json({
          message: 'You can only create appointments for your registered service type.'
        });
      }
      // Combine the selected date and times.
      const start = centralTimeToUTC(date, startTime, slotProvider.timezone || 'America/Chicago');
      const end = centralTimeToUTC(date, endTime, slotProvider.timezone || 'America/Chicago');

      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        return res.status(400).json({
          message: 'End time must be later than start time.'
        });
      }
      // Carter: My conflict fix. This matches appointments where the person is the provider OR the booker, so nobody can double-book against themselves. Keep it the same as the booking check.
      const existingAppointment = await Appointment.findOne({
        $or: [{ provider: slotProvider._id }, { user: slotProvider._id }],
        status: { $ne: 'cancelled' },
        startTime: { $lt: end },
        endTime: { $gt: start }
      });

      if (existingAppointment) {
        return res.status(409).json({
          message: 'You already have an appointment during this time.'
        });
      }
      const appointment = await Appointment.create({
        title: appointmentTitle.trim(),
        provider: slotProvider._id,
        user: null,
        startTime: start,
        endTime: end,
        category,
        description: typeof description === 'string' ? description.trim() : ''
      });

      res.status(201).json({
        message: 'Appointment slot created successfully.',
        appointment
      });
    } catch (error) {
      next(error);
    }
  }
);
//Get all appointments (administrators only)
router.get('/admin/all', requireLogin, requireAdmin, async (req, res, next) => {
  try {
    const appointment = await Appointment.find({})
      .populate('provider', 'firstN lastN username serviceType')
      .populate('user', 'firstN lastN username')
      .sort({ startTime: 1 });

    res.json(appointment);
  } catch (error) {
    next(error);
  }
});

// Use in View Appointments code
router.get('/mine', requireLogin, async (req, res, next) => {
  try {
    const appointments = await Appointment.find({
      $or: [{ user: req.user._id }, { provider: req.user._id }]
    })
      .populate('provider', 'firstN lastN username serviceType')
      // Carter: I added email here so providers can see who booked them. Only this route sends it. Date of birth was here too until I removed it after the final demo feedback.
      .populate('user', 'firstN lastN username email')
      .sort({ startTime: 1 });

    res.json(appointments);
  } catch (error) {
    next(error);
  }
});

// Get appointment report data for the authenticated provider
router.get('/reports', requireLogin, requireProvider, async (req, res, next) => {
  try {
    const appointments = await Appointment.find({
      provider: req.user._id
    })
      .select('_id category startTime user provider')
      .populate('user', 'firstN lastN username')
      .populate('provider', 'firstN lastN username')
      .sort({ startTime: 1 })
      .lean();

    res.json(appointments);

  } catch (error) {
    next(error);
  }
});

// Get appointment report data for administrators
router.get('/admin/reports', requireLogin, requireAdmin, async (req, res, next) => {
  try {
    const appointments = await Appointment.find({})
      .select('_id category startTime user provider')
      .populate('user', 'firstN lastN username')
      .populate('provider', 'firstN lastN username')
      .sort({ startTime: 1 })
      .lean();

    res.json(appointments);

  } catch (error) {
    next(error);
  }
});

// Get all future appointment slots that are available
router.get('/available', requireLogin, async (req, res, next) => {
  try {
    const activeProviders = await User.find({
      type: 'provider',
      active: true,
      _id: { $ne: req.user._id }
    }).distinct('_id');

    const appointments = await Appointment.find({
      user: null,
      status: 'active',
      provider: { $in: activeProviders },
      startTime: { $gt: new Date() }
    })
      .populate('provider', 'firstN lastN username serviceType')
      .sort({ startTime: 1 });

    res.json(appointments);

  } catch (error) {
    next(error);
  }
});

// Carter: My search endpoint. Finds appointments by title or by provider or booker name, with an optional category filter.
router.get('/search', requireLogin, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim().toLowerCase();

    const filter = {};

    if (['beauty', 'fitness', 'medical'].includes(category)) {
      filter.category = category;
    }

    if (q) {
      const pattern = new RegExp(
        q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );

      const matchingUsers = await User.find({
        $or: [
          { username: pattern },
          { firstN: pattern },
          { lastN: pattern }
        ]
      })
        .select('_id')
        .lean();

      const ids = matchingUsers.map(user => user._id);

      filter.$or = [
        { title: pattern },
        { provider: { $in: ids } },
        { user: { $in: ids } }
      ];
    }

    const appointments = await Appointment.find(filter)
      .sort({ startTime: 1 })
      .limit(100)
      .populate('provider', 'firstN lastN username serviceType')
      .populate('user', 'firstN lastN username');

    res.json(appointments);
  } catch (error) {
    next(error);
  }
});

// Book an available appointment slot
router.post(
  '/:id/book',
  requireLogin,
  requireBooker,
  async (req, res, next) => {
    try {
      const ownSlot = await Appointment.findOne({
        _id: req.params.id,
        provider: req.user._id
      });

      if (ownSlot) {
        return res.status(409).json({
          message: 'You cannot book your own appointment slot.'
        });
      }

      // Find the appointment the user is trying to book.
      const requestedAppointment = await Appointment.findOne({
        _id: req.params.id,
        user: null,
        status: { $ne: 'cancelled' },
        startTime: { $gt: new Date() }
      });

      if (!requestedAppointment) {
        return res.status(409).json({
          message: 'This appointment is no longer available.'
        });
      }

      // Make sure the appointment provider is still active
      const activeProvider = await User.exists({
        _id: requestedAppointment.provider,
        type: 'provider',
        active: true
      });

      if (!activeProvider) {
        return res.status(409).json({
          message: 'This appointment provider is no longer available.'
        });
      }
      // Check whether the user already has an overlapping booking.
      // Carter: Same fix as the slot check above. Counts provider and booker appointments.
      const conflictingBooking = await Appointment.findOne({
        $or: [{ provider: req.user._id }, { user: req.user._id }],
        status: { $ne: 'cancelled' },
        startTime: { $lt: requestedAppointment.endTime },
        endTime: { $gt: requestedAppointment.startTime }
      });

      if (conflictingBooking) {
        return res.status(409).json({
          message: 'You already have an appointment during this time.'
        });
      }
      const appointment = await Appointment.findOneAndUpdate(
        {
          _id: req.params.id,
          user: null,
          status: { $ne: 'cancelled' },
          startTime: { $gt: new Date() }
        },
        {
          $set: { user: req.user._id, status: 'booked' }
        },
        {
          new: true,
          runValidators: true
        }
      ).populate('provider', 'firstN lastN username serviceType timezone');

      if (!appointment) {
        return res.status(409).json({
          message: 'This appointment is no longer available.'
        });
      }

      await createNotification({
        provider: appointment.provider._id,
        appointment: appointment._id,
        kind: 'booked',
        message: `"${appointment.title}" was booked for ${formatAppointmentTime(appointment.startTime, appointment.provider.timezone || 'America/Chicago')}.`
      });

      res.json({
        message: 'Appointment booked successfully.',
        appointment
      });
    } catch (error) {
      next(error);
    }
  }
);

// Unbook button: use in View Appointments code
router.post('/:id/unbook', requireLogin, async (req, res, next) => {
  try {
    // Carter: The booker unbooks their own appointment. An admin can unbook any booking.
    const isAdmin = req.user.type === 'admin';

    const appointment = await Appointment.findOne({
      _id: req.params.id,
      ...(isAdmin ? {} : { user: req.user._id }),
      status: 'booked'
    });

    if (!appointment) {
      return res.status(404).json({
        message: 'Booked appointment not found.'
      });
    }

    const bookerId = appointment.user;

    // Carter: My 30 minute cutoff. No unbook or cancel inside 30 minutes of the start time.
    if (appointment.startTime.getTime() - Date.now() <= 30 * 60 * 1000) {
      return res.status(400).json({
        message: 'Appointments cannot be changed within 30 minutes of the start time.'
      });
    }

    appointment.user = null;
    appointment.status = 'active';
    await appointment.save();

    await createNotification({
      provider: appointment.provider,
      appointment: appointment._id,
      kind: 'unbooked',
      message: `"${appointment.title}" on ${formatAppointmentTime(appointment.startTime, await userTimeZone(appointment.provider))} was unbooked and is open again.`
    });

    // Carter: If an admin unbooked someone else's appointment, the booker gets a note too.
    if (isAdmin && bookerId && String(bookerId) !== String(req.user._id)) {
      await createNotification({
        user: bookerId,
        appointment: appointment._id,
        kind: 'unbooked',
        message: `"${appointment.title}" on ${formatAppointmentTime(appointment.startTime, await userTimeZone(bookerId))} was unbooked by an administrator.`
      });
    }

    res.json({
      message: 'Appointment unbooked successfully.',
      appointment
    });
  } catch (error) {
    next(error);
  }
});


// Cancel any appointment (administrators only)
router.post(
  '/admin/:id/cancel',
  requireLogin,
  requireAdmin,
  async (req, res, next) => {
    try {
      const appointment = await Appointment.findOne({
        _id: req.params.id,
        status: { $ne: 'cancelled' }
      });

      if (!appointment) {
        return res.status(404).json({
          message: 'Appointment not found or already cancelled.'
        });
      }

      // Keep the existing 30-minute cancellation restriction
      if (
        appointment.startTime.getTime() - Date.now()
        <= 30 * 60 * 1000
      ) {
        return res.status(400).json({
          message: 'Appointments cannot be changed within 30 minutes of the start time.'
        });
      }

      const booker = appointment.user;
      const provider = appointment.provider;

      appointment.status = 'cancelled';
      await appointment.save();

      // Notify the customer if the slot was booked
      if (booker) {
        await createNotification({
          user: booker,
          appointment: appointment._id,
          kind: 'cancelled',
          message: `"${appointment.title}" on ${formatAppointmentTime(appointment.startTime, await userTimeZone(booker))} was cancelled by an administrator.`
        });
      }

      // Notify the provider
      if (provider) {
        await createNotification({
          provider,
          appointment: appointment._id,
          kind: 'cancelled',
          message: `"${appointment.title}" on ${formatAppointmentTime(appointment.startTime, await userTimeZone(provider))} was cancelled by an administrator.`
        });
      }

      res.json({
        message: 'Appointment cancelled successfully.',
        appointment
      });
    } catch (error) {
      next(error);
    }
  }
);

// Cancel button: use in View Appointments code
router.post('/:id/cancel', requireLogin, async (req, res, next) => {
  try {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      provider: req.user._id,
      status: { $ne: 'cancelled' }
    });

    if (!appointment) {
      return res.status(404).json({
        message: 'Appointment not found.'
      });
    }

    if (appointment.startTime.getTime() - Date.now() <= 30 * 60 * 1000) {
      return res.status(400).json({
        message: 'Appointments cannot be changed within 30 minutes of the start time.'
      });
    }

    const booker = appointment.user;
    appointment.status = 'cancelled';
    await appointment.save();

    if (booker) {
      await createNotification({
        user: booker,
        appointment: appointment._id,
        kind: 'cancelled',
        message: `"${appointment.title}" on ${formatAppointmentTime(appointment.startTime, await userTimeZone(booker))} was cancelled by the provider.`
      });
    }

    res.json({
      message: 'Appointment cancelled successfully.',
      appointment
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;