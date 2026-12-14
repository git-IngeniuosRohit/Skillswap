/* SkillSwap store — the single source of truth for all business rules.
 * Works in the browser (window.SkillSwapStore) and in Node (module.exports).
 * Wallet balances are never stored: balance = 10 + sum(member ledger entries).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SkillSwapStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'skillswap.v1';
  var BASE_CREDITS = 10;
  var ACTIVE_LIMIT = 3;
  var HOUR = 60 * 60 * 1000;
  var REFUND_WINDOW = 2 * HOUR;
  var LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
  var DURATIONS = [30, 60];
  var CATEGORIES = ['Design', 'Development', 'Music', 'Languages', 'Business', 'Data', 'Wellness', 'Photography'];

  var state = null;
  var memoryStorage = null;

  /* ----------------------------- infrastructure ---------------------------- */

  function storage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) { /* access can throw in private modes */ }
    if (!memoryStorage) {
      memoryStorage = {
        data: {},
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; },
        setItem: function (k, v) { this.data[k] = String(v); },
        removeItem: function (k) { delete this.data[k]; }
      };
    }
    return memoryStorage;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function array(v) { return Array.isArray(v) ? v : []; }

  function normalize(seed) {
    var s = clone(seed || {});
    s.version = 1;
    s.members = array(s.members);
    s.offers = array(s.offers);
    s.bookings = array(s.bookings);
    s.ledger = array(s.ledger);
    if (!isValidMemberId(s, s.currentMemberId)) {
      s.currentMemberId = s.members.length ? s.members[0].id : null;
    }
    return s;
  }

  function isValidMemberId(s, id) {
    return !!id && s.members.some(function (m) { return m.id === id; });
  }

  function isValidState(s) {
    return isObj(s) && Array.isArray(s.members) && Array.isArray(s.offers) &&
      Array.isArray(s.bookings) && Array.isArray(s.ledger) && s.members.length > 0;
  }

  function loadStored() {
    try {
      var raw = storage().getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return isValidState(parsed) ? normalize(parsed) : null;
    } catch (e) {
      return null;
    }
  }

  function persist(obj) {
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function init(seedBuilder) {
    var stored = loadStored();
    if (stored) {
      state = stored;
      return state;
    }
    var seed = typeof seedBuilder === 'function' ? seedBuilder() : seedBuilder;
    state = normalize(seed);
    persist(state);
    return state;
  }

  function ensure() {
    if (!state) {
      state = loadStored();
      if (!state) state = normalize({ members: [], currentMemberId: null });
    }
    return state;
  }

  /* Run a mutation on a clone; only persist + swap state if it fully succeeds.
     This keeps validation, data changes and ledger entries atomic. */
  function mutate(fn) {
    ensure();
    var draft = clone(state);
    var result;
    try {
      result = fn(draft, Date.now());
    } catch (e) {
      return { ok: false, message: 'Something went wrong. Please try again.' };
    }
    if (!result || result.ok === false) return result;
    if (!persist(draft)) {
      return { ok: false, message: 'Could not save your changes. Check browser storage and try again.' };
    }
    state = draft;
    return result;
  }

  /* -------------------------------- helpers -------------------------------- */

  function makeCode(len) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < len; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function uniqueBookingId(draft) {
    var id;
    do { id = 'BK-' + makeCode(6); } while (draft.bookings.some(function (b) { return b.id === id; }));
    return id;
  }

  function uniqueOfferId(draft) {
    var id;
    do { id = 'OF-' + makeCode(6); } while (draft.offers.some(function (o) { return o.id === id; }));
    return id;
  }

  function uniqueLedgerId(draft) {
    var id;
    do { id = 'LG-' + makeCode(8); } while (draft.ledger.some(function (e) { return e.id === id; }));
    return id;
  }

  function uniqueSlotId(draft, offer) {
    var id;
    do { id = 'SL-' + makeCode(6); } while (offer.slots.some(function (s) { return s.id === id; }) ||
      draft.offers.some(function (o) { return o.slots.some(function (s) { return s.id === id; }); }));
    return id;
  }

  function memberName(s, id) {
    var m = s.members.find(function (x) { return x.id === id; });
    return m ? m.name : 'Unknown member';
  }

  function ledgerSum(s, memberId) {
    return s.ledger.reduce(function (sum, e) {
      return e.memberId === memberId ? sum + Number(e.amount || 0) : sum;
    }, 0);
  }

  function balanceOf(s, memberId) {
    return BASE_CREDITS + ledgerSum(s, memberId);
  }

  function addLedger(draft, entry) {
    draft.ledger.push(Object.assign({
      id: uniqueLedgerId(draft),
      date: Date.now()
    }, entry));
  }

  function toTimestamp(value) {
    if (isNum(value)) return value;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'string' && value.trim()) {
      var t = Date.parse(value);
      return isNaN(t) ? null : t;
    }
    return null;
  }

  function formatCredits(n) {
    return n + ' credit' + (Math.abs(n) === 1 ? '' : 's');
  }

  /* ------------------------------ read-only API ---------------------------- */

  function getState() { return ensure(); }

  function getMembers() { return ensure().members.map(clone); }

  function getCurrentMemberId() { return ensure().currentMemberId; }

  function getCurrentMember() {
    var s = ensure();
    return clone(s.members.find(function (m) { return m.id === s.currentMemberId; }) || null);
  }

  function getBalance(memberId) { return balanceOf(ensure(), memberId || ensure().currentMemberId); }

  function getLedgerSum(memberId) { return ledgerSum(ensure(), memberId || ensure().currentMemberId); }

  function getLedger(memberId) {
    var id = memberId || ensure().currentMemberId;
    return ensure().ledger.filter(function (e) { return e.memberId === id; })
      .sort(function (a, b) { return b.date - a.date; })
      .map(clone);
  }

  function setCurrentMember(memberId) {
    return mutate(function (draft) {
      if (!isValidMemberId(draft, memberId)) {
        return { ok: false, message: 'That member does not exist.' };
      }
      draft.currentMemberId = memberId;
      return { ok: true, message: 'Viewing as ' + memberName(draft, memberId) + '.' };
    });
  }

  /* ------------------------------- mutations ------------------------------- */

  function bookSlot(input) {
    var offerId = input && input.offerId;
    var slotId = input && input.slotId;
    var learnerId = (input && input.learnerId) || null;

    return mutate(function (draft, now) {
      if (!learnerId) learnerId = draft.currentMemberId;
      if (!isValidMemberId(draft, learnerId)) {
        return { ok: false, message: 'Select a valid member first.' };
      }
      var offer = draft.offers.find(function (o) { return o.id === offerId; });
      if (!offer) return { ok: false, message: 'Offer not found.' };

      // 1. Own offer
      if (offer.mentorId === learnerId) {
        return { ok: false, message: 'You cannot book your own offer.' };
      }

      var slot = offer.slots.find(function (s) { return s.id === slotId; });
      if (!slot) return { ok: false, message: 'Slot not found.' };

      // 2. Already taken
      if (slot.learnerId || slot.bookingId) {
        return { ok: false, message: 'Slot unavailable.' };
      }

      // 3. Past
      if (slot.start <= now) {
        return { ok: false, message: 'This slot is in the past.' };
      }

      var active = draft.bookings.filter(function (b) {
        return b.learnerId === learnerId && b.status === 'Booked';
      });

      // 4. Active booking limit
      if (active.length >= ACTIVE_LIMIT) {
        return { ok: false, message: 'Booking limit reached (3 active).' };
      }

      var end = slot.start + Number(offer.duration) * 60 * 1000;

      // 5. Time clash (half-open intervals)
      var clash = active.some(function (b) {
        return slot.start < b.end && end > b.start;
      });
      if (clash) {
        return { ok: false, message: 'Time clash with another session.' };
      }

      // 6. Credits
      if (balanceOf(draft, learnerId) < Number(offer.cost)) {
        return { ok: false, message: 'Not enough credits.' };
      }

      var bookingId = uniqueBookingId(draft);
      var booking = {
        id: bookingId,
        offerId: offer.id,
        slotId: slot.id,
        learnerId: learnerId,
        mentorId: offer.mentorId,
        start: slot.start,
        end: end,
        cost: Number(offer.cost),
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now
      };

      slot.learnerId = learnerId;
      slot.bookingId = bookingId;
      draft.bookings.push(booking);
      addLedger(draft, {
        memberId: learnerId,
        type: 'booking',
        amount: -booking.cost,
        date: now,
        bookingId: bookingId,
        skillTitle: offer.title
      });

      return {
        ok: true,
        message: 'Booked “' + offer.title + '” with ' + memberName(draft, offer.mentorId) +
          '. Booking ID: ' + bookingId + '.',
        bookingId: bookingId,
        booking: clone(booking)
      };
    });
  }

  function cancelBooking(input) {
    var bookingId = input && input.bookingId;
    var memberId = (input && input.memberId) || null;

    return mutate(function (draft, now) {
      if (!memberId) memberId = draft.currentMemberId;
      var booking = draft.bookings.find(function (b) { return b.id === bookingId; });
      if (!booking) return { ok: false, message: 'Booking not found.' };
      if (booking.learnerId !== memberId) {
        return { ok: false, message: 'You can only cancel your own bookings.' };
      }
      if (booking.status === 'Completed') {
        return { ok: false, message: 'Completed sessions cannot be cancelled.' };
      }
      if (booking.status === 'Cancelled') {
        return { ok: false, message: 'This booking is already cancelled.' };
      }
      if (booking.status !== 'Booked') {
        return { ok: false, message: 'Only active bookings can be cancelled.' };
      }

      var refund = (booking.start - now) >= REFUND_WINDOW
        ? Number(booking.cost)
        : Math.floor(Number(booking.cost) * 0.5);

      var offer = draft.offers.find(function (o) { return o.id === booking.offerId; });
      if (offer) {
        var slot = offer.slots.find(function (s) { return s.id === booking.slotId; });
        if (slot) {
          slot.learnerId = null;
          slot.bookingId = null;
        }
      }

      booking.status = 'Cancelled';
      booking.cancelledAt = now;
      booking.refundAmount = refund;

      addLedger(draft, {
        memberId: booking.learnerId,
        type: 'refund',
        amount: refund,
        date: now,
        bookingId: booking.id,
        skillTitle: offer ? offer.title : 'Session'
      });

      return {
        ok: true,
        message: 'Booking cancelled. ' + formatCredits(refund) + ' refunded.',
        refund: refund,
        booking: clone(booking)
      };
    });
  }

  function completeBooking(input) {
    var bookingId = input && input.bookingId;
    var mentorId = (input && input.mentorId) || null;

    return mutate(function (draft, now) {
      if (!mentorId) mentorId = draft.currentMemberId;
      var booking = draft.bookings.find(function (b) { return b.id === bookingId; });
      if (!booking) return { ok: false, message: 'Booking not found.' };
      if (booking.mentorId !== mentorId) {
        return { ok: false, message: 'You can only complete sessions on your own offers.' };
      }
      if (booking.status === 'Cancelled') {
        return { ok: false, message: 'Cancelled bookings cannot be completed.' };
      }
      if (booking.status === 'Completed') {
        return { ok: false, message: 'This session is already completed.' };
      }
      if (booking.status !== 'Booked') {
        return { ok: false, message: 'Only booked sessions can be completed.' };
      }
      if (now < booking.start) {
        return { ok: false, message: 'You can only complete a session after it has started.' };
      }

      var offer = draft.offers.find(function (o) { return o.id === booking.offerId; });
      booking.status = 'Completed';
      booking.completedAt = now;

      addLedger(draft, {
        memberId: booking.mentorId,
        type: 'earning',
        amount: Number(booking.cost),
        date: now,
        bookingId: booking.id,
        skillTitle: offer ? offer.title : 'Session'
      });

      return {
        ok: true,
        message: 'Session completed. ' + formatCredits(booking.cost) +
          ' added to ' + memberName(draft, booking.mentorId) + '’s wallet.',
        booking: clone(booking)
      };
    });
  }

  function rateBooking(input) {
    var bookingId = input && input.bookingId;
    var memberId = (input && input.memberId) || null;
    var rating = Number(input && input.rating);

    return mutate(function (draft, now) {
      if (!memberId) memberId = draft.currentMemberId;
      var booking = draft.bookings.find(function (b) { return b.id === bookingId; });
      if (!booking) return { ok: false, message: 'Booking not found.' };
      if (booking.learnerId !== memberId) {
        return { ok: false, message: 'You can only rate your own sessions.' };
      }
      if (booking.status !== 'Completed') {
        return { ok: false, message: 'Only completed sessions can be rated.' };
      }
      if (booking.rated) {
        return { ok: false, message: 'You have already rated this session.' };
      }
      if (!isNum(rating) || rating < 1 || rating > 5 || Math.floor(rating) !== rating) {
        return { ok: false, message: 'Choose a rating from 1 to 5.' };
      }

      var offer = draft.offers.find(function (o) { return o.id === booking.offerId; });
      if (!offer) return { ok: false, message: 'Offer not found.' };
      if (!Array.isArray(offer.ratings)) offer.ratings = [];

      booking.rated = true;
      booking.rating = rating;
      booking.ratedAt = now;
      offer.ratings.push({
        memberId: memberId,
        rating: rating,
        bookingId: booking.id,
        date: now
      });

      var values = offer.ratings.map(function (r) { return Number(r.rating || r); });
      var average = values.reduce(function (a, b) { return a + b; }, 0) / values.length;

      return {
        ok: true,
        message: 'Thanks! You rated this session ' + rating + '/5.',
        average: Math.round(average * 100) / 100,
        booking: clone(booking)
      };
    });
  }

  function createOffer(input) {
    var data = input || {};
    var mentorId = data.mentorId || null;

    return mutate(function (draft, now) {
      if (!mentorId) mentorId = draft.currentMemberId;
      if (!isValidMemberId(draft, mentorId)) {
        return { ok: false, message: 'Select a valid mentor first.' };
      }

      var errors = {};
      var title = typeof data.title === 'string' ? data.title.trim() : '';
      var category = typeof data.category === 'string' ? data.category.trim() : '';
      var level = data.level;
      var duration = Number(data.duration);
      var cost = Number(data.cost);

      if (!title) errors.title = 'Enter a title for your offer.';
      else if (title.length > 80) errors.title = 'Keep the title under 80 characters.';
      if (!category) errors.category = 'Choose a category.';
      else if (CATEGORIES.indexOf(category) === -1) errors.category = 'Choose a category from the list.';
      if (LEVELS.indexOf(level) === -1) errors.level = 'Choose a level.';
      if (DURATIONS.indexOf(duration) === -1) errors.duration = 'Choose 30 or 60 minutes.';
      if (!isNum(cost) || cost < 1 || cost > 5 || Math.floor(cost) !== cost) {
        errors.cost = 'Cost must be a whole number from 1 to 5.';
      }

      var rawSlots = [];
      if (Array.isArray(data.slotStarts)) rawSlots = data.slotStarts;
      else if (Array.isArray(data.slots)) {
        rawSlots = data.slots.map(function (s) { return isObj(s) ? s.start : s; });
      }
      var starts = [];
      for (var i = 0; i < rawSlots.length; i++) {
        var raw = rawSlots[i];
        if (raw === '' || raw === null || typeof raw === 'undefined') continue;
        var ts = toTimestamp(raw);
        if (ts === null) {
          errors.slots = 'Add a valid date and time for every slot.';
          break;
        }
        if (ts <= now) {
          errors.slots = 'Slots must be in the future.';
          break;
        }
        if (starts.indexOf(ts) === -1) starts.push(ts);
      }
      if (!errors.slots && starts.length === 0) {
        errors.slots = 'Add at least one time slot.';
      }
      if (Object.keys(errors).length) {
        return { ok: false, message: 'Please fix the highlighted fields.', errors: errors };
      }

      starts.sort(function (a, b) { return a - b; });
      var offer = {
        id: uniqueOfferId(draft),
        title: title,
        mentorId: mentorId,
        category: category,
        level: level,
        duration: duration,
        cost: cost,
        slots: starts.map(function (start) {
          return { id: 'SL-' + makeCode(6), start: start, learnerId: null, bookingId: null };
        }),
        ratings: [],
        createdAt: now
      };
      // Ensure generated slot ids are globally unique.
      offer.slots.forEach(function (slot) {
        var id = slot.id;
        while (draft.offers.some(function (o) {
          return o.slots.some(function (s) { return s.id === id; });
        })) {
          id = 'SL-' + makeCode(6);
        }
        slot.id = id;
      });
      draft.offers.push(offer);
      return {
        ok: true,
        message: '“' + offer.title + '” is live with ' + offer.slots.length + ' slot' +
          (offer.slots.length === 1 ? '' : 's') + '.',
        offer: clone(offer)
      };
    });
  }

  function resetDemo(seedBuilder) {
    var seed = typeof seedBuilder === 'function' ? seedBuilder() : seedBuilder;
    if (!seed || !isValidState(seed)) {
      return { ok: false, message: 'Could not load demo data.' };
    }
    var next = normalize(seed);
    if (!persist(next)) {
      return { ok: false, message: 'Could not reset demo data. Check browser storage and try again.' };
    }
    state = next;
    return { ok: true, message: 'Demo data reset to now.', state: clone(next) };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BASE_CREDITS: BASE_CREDITS,
    ACTIVE_LIMIT: ACTIVE_LIMIT,
    HOUR: HOUR,
    REFUND_WINDOW: REFUND_WINDOW,
    LEVELS: LEVELS.slice(),
    DURATIONS: DURATIONS.slice(),
    CATEGORIES: CATEGORIES.slice(),
    init: init,
    resetDemo: resetDemo,
    getState: getState,
    getMembers: getMembers,
    getCurrentMemberId: getCurrentMemberId,
    getCurrentMember: getCurrentMember,
    getBalance: getBalance,
    getLedgerSum: getLedgerSum,
    getLedger: getLedger,
    setCurrentMember: setCurrentMember,
    bookSlot: bookSlot,
    cancelBooking: cancelBooking,
    completeBooking: completeBooking,
    rateBooking: rateBooking,
    createOffer: createOffer
  };
});
