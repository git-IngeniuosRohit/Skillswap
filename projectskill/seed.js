/* Seed data for SkillSwap. All timestamps are generated relative to build(now). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SkillSwapSeed = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var HOUR = 60 * 60 * 1000;
  var DAY = 24 * HOUR;

  var MEMBERS = [
    { id: 'M1', name: 'Aarav Mehta', initials: 'AM', role: 'Product designer', color: '#154c3b' },
    { id: 'M2', name: 'Sofia Ramirez', initials: 'SR', role: 'Full-stack developer', color: '#334a8f' },
    { id: 'M3', name: 'Kenji Tanaka', initials: 'KT', role: 'Music producer', color: '#a14a32' },
    { id: 'M4', name: 'Amara Okafor', initials: 'AO', role: 'Data analyst', color: '#6a3f8f' },
    { id: 'M5', name: 'Luca Bianchi', initials: 'LB', role: 'Language coach', color: '#8a5a16' }
  ];

  function build(now) {
    now = now || Date.now();

    var members = MEMBERS.map(function (m) { return Object.assign({}, m); });
    var offers = [];
    var bookings = [];
    var ledger = [];
    var offerSeq = 1001;
    var slotSeq = 1;
    var bookingSeq = 1;
    var ledgerSeq = 1;

    function slots(offsets) {
      return offsets.map(function (offset) {
        return {
          id: 'SL-' + String(slotSeq++).padStart(4, '0'),
          start: now + offset,
          learnerId: null,
          bookingId: null
        };
      });
    }

    function addOffer(cfg) {
      var offer = {
        id: 'OF-' + offerSeq++,
        title: cfg.title,
        mentorId: cfg.mentorId,
        category: cfg.category,
        level: cfg.level,
        duration: cfg.duration,
        cost: cfg.cost,
        slots: slots(cfg.offsets),
        ratings: [],
        createdAt: now - 12 * DAY
      };
      offers.push(offer);
      return offer;
    }

    function findOffer(id) {
      return offers.find(function (o) { return o.id === id; });
    }

    function addLedger(type, memberId, amount, date, bookingId, skillTitle) {
      ledger.push({
        id: 'LG-' + String(ledgerSeq++).padStart(4, '0'),
        memberId: memberId,
        type: type,
        amount: amount,
        date: date,
        bookingId: bookingId,
        skillTitle: skillTitle
      });
    }

    function seedBooking(cfg) {
      var offer = findOffer(cfg.offerId);
      var slot = offer.slots[cfg.slotIndex];
      var booking = {
        id: 'BK-SEED' + String(bookingSeq++).padStart(2, '0'),
        offerId: offer.id,
        slotId: slot.id,
        learnerId: cfg.learnerId,
        mentorId: offer.mentorId,
        start: slot.start,
        end: slot.start + offer.duration * 60 * 1000,
        cost: offer.cost,
        status: cfg.status || 'Booked',
        rated: !!cfg.rated,
        rating: cfg.rating || null,
        createdAt: cfg.createdAt
      };

      if (booking.status === 'Cancelled') {
        slot.learnerId = null;
        slot.bookingId = null;
        booking.cancelledAt = cfg.cancelledAt || (cfg.createdAt + HOUR);
        booking.refundAmount = offer.cost;
      } else {
        slot.learnerId = cfg.learnerId;
        slot.bookingId = booking.id;
      }
      if (booking.status === 'Completed') {
        booking.completedAt = cfg.completedAt || (slot.start + offer.duration * 60 * 1000);
      }

      bookings.push(booking);
      addLedger('booking', cfg.learnerId, -offer.cost, cfg.createdAt, booking.id, offer.title);

      if (booking.status === 'Completed') {
        addLedger('earning', offer.mentorId, offer.cost, booking.completedAt, booking.id, offer.title);
        if (booking.rated && booking.rating != null && booking.learnerId !== offer.mentorId) {
          offer.ratings.push({
            memberId: booking.learnerId,
            rating: booking.rating,
            bookingId: booking.id,
            date: booking.completedAt
          });
        }
      }
      if (booking.status === 'Cancelled') {
        addLedger('refund', cfg.learnerId, booking.refundAmount, booking.cancelledAt, booking.id, offer.title);
      }
      return booking;
    }

    /* --- offers: 15 across 8 categories, all levels, both durations, costs 1–5 --- */
    addOffer({
      title: 'Design Systems in Figma', mentorId: 'M1', category: 'Design',
      level: 'Intermediate', duration: 60, cost: 3,
      offsets: [-120 * HOUR, 20 * HOUR, 24 * HOUR, 55 * HOUR, 100 * HOUR]
    });
    addOffer({
      title: 'Portfolio Review for Designers', mentorId: 'M1', category: 'Design',
      level: 'Beginner', duration: 30, cost: 2,
      offsets: [-0.5 * HOUR, 26 * HOUR, 72 * HOUR]
    });
    addOffer({
      title: 'Intro to React Hooks', mentorId: 'M2', category: 'Development',
      level: 'Intermediate', duration: 60, cost: 4,
      offsets: [30 * HOUR, 78 * HOUR, 130 * HOUR, 1.5 * HOUR]
    });
    addOffer({
      title: 'Git & GitHub Rescue Session', mentorId: 'M2', category: 'Development',
      level: 'Beginner', duration: 30, cost: 1,
      offsets: [18 * HOUR, 52 * HOUR, 100 * HOUR]
    });
    addOffer({
      title: 'Beat Making Fundamentals', mentorId: 'M3', category: 'Music',
      level: 'Beginner', duration: 60, cost: 3,
      offsets: [1 * HOUR, 40 * HOUR, 88 * HOUR]
    });
    addOffer({
      title: 'Mixing Vocals Like a Pro', mentorId: 'M3', category: 'Music',
      level: 'Advanced', duration: 60, cost: 5,
      offsets: [36 * HOUR, 84 * HOUR]
    });
    addOffer({
      title: 'Spanish Conversation Practice', mentorId: 'M5', category: 'Languages',
      level: 'Beginner', duration: 30, cost: 1,
      offsets: [14 * HOUR, 44 * HOUR, 92 * HOUR]
    });
    addOffer({
      title: 'Italian for Travel', mentorId: 'M5', category: 'Languages',
      level: 'Beginner', duration: 60, cost: 2,
      offsets: [5 * HOUR, 60 * HOUR, 120 * HOUR]
    });
    addOffer({
      title: 'SQL for Analysts', mentorId: 'M4', category: 'Data',
      level: 'Intermediate', duration: 60, cost: 3,
      offsets: [-26 * HOUR, 32 * HOUR, 76 * HOUR]
    });
    addOffer({
      title: 'Dashboards that Tell Stories', mentorId: 'M4', category: 'Data',
      level: 'Advanced', duration: 60, cost: 4,
      offsets: [50 * HOUR, 98 * HOUR]
    });
    addOffer({
      title: 'Public Speaking Confidence', mentorId: 'M1', category: 'Business',
      level: 'Beginner', duration: 30, cost: 2,
      offsets: [-72 * HOUR, 12 * HOUR, 46 * HOUR, 94 * HOUR]
    });
    addOffer({
      title: 'Pitch Deck Teardown', mentorId: 'M2', category: 'Business',
      level: 'Advanced', duration: 60, cost: 5,
      offsets: [34 * HOUR, 82 * HOUR, 126 * HOUR]
    });
    addOffer({
      title: 'Mindful Breathing & Focus', mentorId: 'M3', category: 'Wellness',
      level: 'Beginner', duration: 30, cost: 1,
      offsets: [20 * HOUR, 58 * HOUR, 104 * HOUR]
    });
    addOffer({
      title: 'Photo Editing in Lightroom', mentorId: 'M4', category: 'Photography',
      level: 'Intermediate', duration: 60, cost: 3,
      offsets: [28 * HOUR, 70 * HOUR, 118 * HOUR]
    });
    addOffer({
      title: 'Street Photography Walkthrough', mentorId: 'M5', category: 'Photography',
      level: 'Beginner', duration: 60, cost: 2,
      offsets: [42 * HOUR, 86 * HOUR, 132 * HOUR]
    });

    /* --- seeded test scenarios ------------------------------------------------ */
    // Mentor M1 can complete this now (started 30 minutes ago).
    seedBooking({
      offerId: 'OF-1002', slotIndex: 0, learnerId: 'M2', status: 'Booked',
      createdAt: now - 2 * DAY
    });
    // M1 learner: under 2 hours, 50% refund (floor(3 * .5) = 1).
    seedBooking({
      offerId: 'OF-1005', slotIndex: 0, learnerId: 'M1', status: 'Booked',
      createdAt: now - 20 * HOUR
    });
    // M1 learner: more than 2 hours out, full refund.
    seedBooking({
      offerId: 'OF-1008', slotIndex: 0, learnerId: 'M1', status: 'Booked',
      createdAt: now - 16 * HOUR
    });
    // M1 learner: completed yesterday, not yet rated.
    seedBooking({
      offerId: 'OF-1009', slotIndex: 0, learnerId: 'M1', status: 'Completed',
      createdAt: now - 4 * DAY, completedAt: now - 25 * HOUR
    });
    // Fully booked offer 1 (0 open slots).
    seedBooking({
      offerId: 'OF-1006', slotIndex: 0, learnerId: 'M4', status: 'Booked',
      createdAt: now - 10 * HOUR
    });
    seedBooking({
      offerId: 'OF-1006', slotIndex: 1, learnerId: 'M5', status: 'Booked',
      createdAt: now - 9 * HOUR
    });
    // Fully booked offer 2 (0 open slots).
    seedBooking({
      offerId: 'OF-1010', slotIndex: 0, learnerId: 'M2', status: 'Booked',
      createdAt: now - 8 * HOUR
    });
    seedBooking({
      offerId: 'OF-1010', slotIndex: 1, learnerId: 'M3', status: 'Booked',
      createdAt: now - 7 * HOUR
    });
    // M1 mentor history — a completed, rated session.
    seedBooking({
      offerId: 'OF-1001', slotIndex: 0, learnerId: 'M4', status: 'Completed',
      createdAt: now - 8 * DAY, completedAt: now - 119 * HOUR,
      rated: true, rating: 5
    });
    // M1 mentor history — second completed, rated session.
    seedBooking({
      offerId: 'OF-1011', slotIndex: 0, learnerId: 'M5', status: 'Completed',
      createdAt: now - 6 * DAY, completedAt: now - 71 * HOUR,
      rated: true, rating: 4
    });
    // Upcoming session on M1's offer (before-start completion blocking).
    seedBooking({
      offerId: 'OF-1011', slotIndex: 1, learnerId: 'M3', status: 'Booked',
      createdAt: now - 5 * HOUR
    });
    // Cancelled session on M1's offer (cancelled bookings cannot be completed).
    seedBooking({
      offerId: 'OF-1001', slotIndex: 2, learnerId: 'M4', status: 'Cancelled',
      createdAt: now - 30 * HOUR, cancelledAt: now - 20 * HOUR
    });

    return {
      version: 1,
      members: members,
      currentMemberId: 'M1',
      offers: offers,
      bookings: bookings,
      ledger: ledger
    };
  }

  return {
    build: build,
    MEMBERS: MEMBERS.map(function (m) { return Object.assign({}, m); })
  };
});
