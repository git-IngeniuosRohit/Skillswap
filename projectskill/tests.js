/* SkillSwap business-logic tests — run with: node tests.js
 * Uses a mocked localStorage so the browser store runs unchanged in Node.
 */
'use strict';

const assert = require('assert');

const mockStorage = (() => {
  let data = {};
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; },
    clear() { data = {}; }
  };
})();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  configurable: true,
  writable: true
});

const Store = require('./store.js');
const Seed = require('./seed.js');

const HOUR = 60 * 60 * 1000;

/* ------------------------------- fixtures -------------------------------- */

function offer(id, title, mentorId, category, level, duration, cost, offsets, ratings, now) {
  return {
    id,
    title,
    mentorId,
    category,
    level,
    duration,
    cost,
    slots: offsets.map((offset, i) => ({
      id: `SL-${id.replace(/^OF-/, '')}-${i}`,
      start: now + offset,
      learnerId: null,
      bookingId: null
    })),
    ratings: (ratings || []).map((value, i) => ({
      memberId: ['M3', 'M4', 'M5'][i % 3],
      rating: value,
      bookingId: null,
      date: now - (i + 2) * 24 * HOUR
    })),
    createdAt: now - 10 * 24 * HOUR
  };
}

function fixture(now = Date.now()) {
  const members = [
    { id: 'M1', name: 'Aarav Mehta', initials: 'AM', role: 'Designer', color: '#154c3b' },
    { id: 'M2', name: 'Sofia Ramirez', initials: 'SR', role: 'Developer', color: '#334a8f' },
    { id: 'M3', name: 'Kenji Tanaka', initials: 'KT', role: 'Producer', color: '#a14a32' },
    { id: 'M4', name: 'Amara Okafor', initials: 'AO', role: 'Analyst', color: '#6a3f8f' },
    { id: 'M5', name: 'Luca Bianchi', initials: 'LB', role: 'Coach', color: '#8a5a16' }
  ];

  const offers = [
    offer('OF-OWN', 'Own Offer', 'M1', 'Design', 'Beginner', 60, 2, [3 * HOUR, 7 * HOUR], [5, 4], now),
    offer('OF-A', 'Alpha Session', 'M2', 'Development', 'Intermediate', 60, 3,
      [1 * HOUR, 4.5 * HOUR, 9 * HOUR, 11 * HOUR], [5], now),
    offer('OF-B', 'Beta Session', 'M3', 'Music', 'Beginner', 60, 2,
      [2 * HOUR, 5 * HOUR, 8 * HOUR, 10 * HOUR], [], now),
    offer('OF-C', 'Gamma Session', 'M4', 'Data', 'Advanced', 60, 5,
      [16 * HOUR, 22 * HOUR], [4], now),
    offer('OF-D', 'Delta Session', 'M5', 'Languages', 'Intermediate', 60, 4,
      [18 * HOUR, 24 * HOUR], [5], now),
    offer('OF-CHEAP', 'Quick Session', 'M3', 'Wellness', 'Beginner', 30, 1,
      [13 * HOUR, 14 * HOUR, 15 * HOUR, 16.5 * HOUR], [4], now),
    offer('OF-PAST', 'Past Session', 'M2', 'Business', 'Beginner', 60, 1, [-1 * HOUR], [3], now),
    offer('OF-COMPLETE', 'Completed Session', 'M2', 'Photography', 'Advanced', 60, 2,
      [-3 * HOUR], [4], now),
    offer('OF-PASTOWN', 'Past Mentor Session', 'M1', 'Business', 'Beginner', 60, 2,
      [-20 / 60 * HOUR], [], now)
  ];

  const bookings = [];
  const ledger = [];

  function seedBooking(config) {
    const target = offers.find(o => o.id === config.offerId);
    const slot = target.slots[config.slotIndex];
    const booking = {
      id: config.id,
      offerId: target.id,
      slotId: slot.id,
      learnerId: config.learnerId,
      mentorId: target.mentorId,
      start: slot.start,
      end: slot.start + target.duration * 60 * 1000,
      cost: target.cost,
      status: config.status,
      rated: !!config.rated,
      rating: config.rating || null,
      createdAt: config.createdAt
    };
    if (config.status === 'Completed') booking.completedAt = config.completedAt || now - 2 * HOUR;
    slot.learnerId = config.learnerId;
    slot.bookingId = config.id;
    bookings.push(booking);
    ledger.push({
      id: 'LG-' + config.id,
      memberId: config.learnerId,
      type: 'booking',
      amount: -target.cost,
      date: config.createdAt,
      bookingId: config.id,
      skillTitle: target.title
    });
    if (config.status === 'Completed') {
      ledger.push({
        id: 'LG-EARN-' + config.id,
        memberId: target.mentorId,
        type: 'earning',
        amount: target.cost,
        date: booking.completedAt,
        bookingId: config.id,
        skillTitle: target.title
      });
    }
    return booking;
  }

  seedBooking({
    id: 'BK-PAST01', offerId: 'OF-PASTOWN', slotIndex: 0,
    learnerId: 'M2', status: 'Booked', createdAt: now - 2 * HOUR
  });
  seedBooking({
    id: 'BK-CMP001', offerId: 'OF-COMPLETE', slotIndex: 0,
    learnerId: 'M1', status: 'Completed', rated: false,
    createdAt: now - 4 * HOUR, completedAt: now - 2 * HOUR
  });

  return {
    version: 1,
    members,
    currentMemberId: 'M1',
    offers,
    bookings,
    ledger
  };
}

/* ------------------------------- harness --------------------------------- */

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
  try {
    mockStorage.clear();
    fn();
    pass += 1;
    console.log('  ✓ ' + name);
  } catch (err) {
    fail += 1;
    failures.push({ name, err });
    console.log('  ✗ ' + name);
    console.log('    ' + (err && err.message ? err.message : String(err)));
  }
}

function setup(builder) {
  const now = Date.now();
  const data = builder(now);
  mockStorage.clear();
  Store.init(() => data);
  return { now, state: Store.getState(), data };
}

function offerById(id) {
  return Store.getState().offers.find(o => o.id === id);
}

function slotById(offerId, slotId) {
  return offerById(offerId).slots.find(s => s.id === slotId);
}

function ledgerFor(bookingId, type) {
  return Store.getState().ledger.filter(e => e.bookingId === bookingId && (!type || e.type === type));
}

function reconcile(label) {
  const state = Store.getState();
  state.members.forEach(member => {
    assert.strictEqual('balance' in member, false, `${label}: no stored balance on member ${member.id}`);
    const sum = state.ledger
      .filter(entry => entry.memberId === member.id)
      .reduce((total, entry) => total + Number(entry.amount), 0);
    assert.strictEqual(
      Store.getBalance(member.id),
      10 + sum,
      `${label}: balance for ${member.id} must equal 10 + ledger sum`
    );
  });
  state.ledger.forEach(entry => {
    assert.ok(entry.id, `${label}: ledger entry needs an id`);
    assert.ok(['booking', 'refund', 'earning'].includes(entry.type), `${label}: bad ledger type`);
    assert.ok(Number.isFinite(entry.amount), `${label}: ledger amount must be numeric`);
    assert.ok(Number.isFinite(entry.date), `${label}: ledger date must be a timestamp`);
    assert.ok(typeof entry.bookingId === 'string' && entry.bookingId, `${label}: ledger bookingId required`);
    assert.ok(typeof entry.skillTitle === 'string', `${label}: ledger skillTitle required`);
    if (entry.type === 'booking') assert.ok(entry.amount < 0, `${label}: booking must be negative`);
    if (entry.type === 'refund' || entry.type === 'earning') assert.ok(entry.amount >= 0, `${label}: credit must be positive`);
  });
}

function assertActiveBookingCount(memberId) {
  const state = Store.getState();
  const active = state.bookings.filter(b => b.learnerId === memberId && b.status === 'Booked');
  assert.strictEqual(active.length, 3, 'expected exactly 3 active bookings');
  return active;
}

function book(offerId, slotIndex, learnerId = 'M1') {
  const target = offerById(offerId);
  return Store.bookSlot({ offerId, slotId: target.slots[slotIndex].id, learnerId });
}

console.log('\nSkillSwap store tests\n');

/* --------------------------------- tests --------------------------------- */

test('demo seed is complete, reconciled, and includes the time-rule scenarios', () => {
  const now = Date.now();
  mockStorage.clear();
  Store.init(() => Seed.build(now));
  const state = Store.getState();
  reconcile('seed');

  assert.ok(state.offers.length >= 12, 'seed needs at least 12 offers');
  assert.ok(state.members.length === 5, 'seed needs five members');
  const categories = new Set(state.offers.map(o => o.category));
  assert.ok(categories.size >= 5, 'seed needs at least five categories');
  ['Beginner', 'Intermediate', 'Advanced'].forEach(level => {
    assert.ok(state.offers.some(o => o.level === level), 'missing level ' + level);
  });
  [30, 60].forEach(duration => {
    assert.ok(state.offers.some(o => o.duration === duration), 'missing duration ' + duration);
  });
  [1, 2, 3, 4, 5].forEach(cost => {
    assert.ok(state.offers.some(o => o.cost === cost), 'missing cost ' + cost);
  });

  const fullyBooked = state.offers.filter(o => o.slots.filter(s => s.start > now && !s.learnerId && !s.bookingId).length === 0);
  assert.ok(fullyBooked.length >= 1 && fullyBooked.length <= 2,
    `expected 1–2 fully booked offers, found ${fullyBooked.length}`);

  const mentorReady = state.bookings.find(b => b.id === 'BK-SEED01');
  assert.ok(mentorReady && mentorReady.status === 'Booked' && mentorReady.mentorId === 'M1');
  assert.ok(mentorReady.start <= now && mentorReady.start > now - HOUR, 'mentor completion session should have started recently');

  const m1Booked = state.bookings.filter(b => b.learnerId === 'M1' && b.status === 'Booked');
  assert.ok(m1Booked.some(b => b.start > now + 30 * 60 * 1000 && b.start < now + 2 * HOUR), 'missing 50% refund scenario');
  assert.ok(m1Booked.some(b => b.start > now + 4 * HOUR), 'missing full refund scenario');
  assert.ok(state.bookings.some(b => b.learnerId === 'M1' && b.status === 'Completed' && !b.rated), 'missing unrated completed scenario');

  state.bookings.forEach(booking => {
    const target = state.offers.find(o => o.id === booking.offerId);
    assert.ok(target, 'seed booking refers to missing offer');
    const slot = target.slots.find(s => s.id === booking.slotId);
    assert.ok(slot, 'seed booking refers to missing slot');
    if (booking.status === 'Booked' || booking.status === 'Completed') {
      assert.strictEqual(slot.bookingId, booking.id, 'slot state must match seeded booking');
      assert.strictEqual(slot.learnerId, booking.learnerId, 'slot learner must match seeded booking');
    }
  });

  const nonCompletedEarnings = state.ledger.filter(e => e.type === 'earning' &&
    state.bookings.some(b => b.id === e.bookingId && b.status !== 'Completed'));
  assert.strictEqual(nonCompletedEarnings.length, 0, 'no mentor earning before completion');
});

test('successful booking deducts credits, marks the slot, and records a ledger entry', () => {
  setup(fixture);
  const before = Store.getBalance('M1');
  const target = offerById('OF-A');
  const slot = target.slots[0];
  const result = Store.bookSlot({ offerId: 'OF-A', slotId: slot.id, learnerId: 'M1' });

  assert.strictEqual(result.ok, true, result.message);
  assert.match(result.bookingId, /^BK-[A-Z0-9]{6}$/);
  assert.ok(result.message.includes(result.bookingId), 'confirmation should include the booking id');
  assert.strictEqual(Store.getBalance('M1'), before - target.cost);
  assert.strictEqual(slotById('OF-A', slot.id).learnerId, 'M1');
  assert.strictEqual(slotById('OF-A', slot.id).bookingId, result.bookingId);

  const created = Store.getState().bookings.find(b => b.id === result.bookingId);
  assert.ok(created);
  assert.strictEqual(created.status, 'Booked');
  assert.strictEqual(created.rated, false);
  assert.strictEqual(created.cost, target.cost);
  assert.strictEqual(created.mentorId, target.mentorId);
  assert.strictEqual(created.end - created.start, target.duration * 60 * 1000);

  const entries = ledgerFor(result.bookingId, 'booking');
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].memberId, 'M1');
  assert.strictEqual(entries[0].amount, -target.cost);
  reconcile('after booking');
});

test('booking block 1: own offer', () => {
  setup(fixture);
  const before = JSON.stringify(Store.getState().bookings);
  const result = book('OF-OWN', 0, 'M1');
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.message, 'You cannot book your own offer.');
  assert.strictEqual(JSON.stringify(Store.getState().bookings), before);
  reconcile('own-offer block');
});

test('booking block 2: slot unavailable', () => {
  setup(fixture);
  const first = book('OF-A', 0, 'M1');
  assert.strictEqual(first.ok, true, first.message);
  const balance = Store.getBalance('M1');
  const count = Store.getState().bookings.length;
  const second = book('OF-A', 0, 'M1');
  assert.strictEqual(second.ok, false);
  assert.strictEqual(second.message, 'Slot unavailable.');
  assert.strictEqual(Store.getState().bookings.length, count);
  assert.strictEqual(Store.getBalance('M1'), balance);
  reconcile('slot-unavailable block');
});

test('booking block 3: slot in the past', () => {
  setup(fixture);
  const result = book('OF-PAST', 0, 'M1');
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.message, 'This slot is in the past.');
  reconcile('past-slot block');
});

test('booking block 4: three active bookings', () => {
  setup(fixture);
  for (let i = 0; i < 3; i++) {
    const res = book('OF-CHEAP', i, 'M1');
    assert.strictEqual(res.ok, true, res.message);
    reconcile(`after active booking ${i + 1}`);
  }
  assertActiveBookingCount('M1');
  const balance = Store.getBalance('M1');
  const result = book('OF-B', 0, 'M1');
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.message, 'Booking limit reached (3 active).');
  assert.strictEqual(Store.getBalance('M1'), balance);
  assertActiveBookingCount('M1');
  reconcile('active-limit block');
});

test('booking block 5: overlapping session', () => {
  setup(fixture);
  const first = book('OF-A', 1, 'M1'); // 4.5h → 5.5h
  assert.strictEqual(first.ok, true, first.message);
  const balance = Store.getBalance('M1');
  const result = book('OF-B', 1, 'M1'); // 5h → 6h
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.message, 'Time clash with another session.');
  assert.strictEqual(Store.getBalance('M1'), balance);
  reconcile('overlap block');
});

test('booking block 6: insufficient credits', () => {
  setup(fixture);
  const first = book('OF-C', 0, 'M1'); // cost 5 → balance 3
  assert.strictEqual(first.ok, true, first.message);
  const balance = Store.getBalance('M1');
  assert.strictEqual(balance, 3);
  const result = book('OF-D', 0, 'M1'); // cost 4
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.message, 'Not enough credits.');
  assert.strictEqual(Store.getBalance('M1'), balance);
  reconcile('insufficient-credit block');
});

test('full refund for cancellation at least 2 hours ahead, and the slot reopens', () => {
  setup(fixture);
  const booking = book('OF-A', 2, 'M1'); // +9h
  assert.strictEqual(booking.ok, true, booking.message);
  const afterBooking = Store.getBalance('M1');
  const result = Store.cancelBooking({ bookingId: booking.bookingId, memberId: 'M1' });

  assert.strictEqual(result.ok, true, result.message);
  assert.strictEqual(result.refund, 3);
  assert.ok(result.message.includes('3 credits'));
  assert.strictEqual(Store.getBalance('M1'), afterBooking + 3);
  assert.strictEqual(Store.getState().bookings.find(b => b.id === booking.bookingId).status, 'Cancelled');

  const refunds = ledgerFor(booking.bookingId, 'refund');
  assert.strictEqual(refunds.length, 1);
  assert.strictEqual(refunds[0].amount, 3);
  const slot = offerById('OF-A').slots[2];
  assert.strictEqual(slot.learnerId, null, 'slot learner must be cleared');
  assert.strictEqual(slot.bookingId, null, 'slot booking must be cleared');

  const rebooked = book('OF-A', 2, 'M1');
  assert.strictEqual(rebooked.ok, true, 'slot should reopen after cancellation');
  reconcile('after full refund and rebook');
});

test('late cancellation refunds half, rounded down (cost 3 → 1)', () => {
  setup(fixture);
  const resultBooking = book('OF-A', 0, 'M1'); // +1h
  assert.strictEqual(resultBooking.ok, true, resultBooking.message);
  const balanceAfterBooking = Store.getBalance('M1');
  const result = Store.cancelBooking({ bookingId: resultBooking.bookingId, memberId: 'M1' });

  assert.strictEqual(result.ok, true, result.message);
  assert.strictEqual(result.refund, 1);
  assert.ok(result.message.includes('1 credit'));
  assert.strictEqual(Store.getBalance('M1'), balanceAfterBooking + 1);

  const refunds = ledgerFor(resultBooking.bookingId, 'refund');
  assert.strictEqual(refunds.length, 1);
  assert.strictEqual(refunds[0].amount, 1);
  const slot = offerById('OF-A').slots[0];
  assert.strictEqual(slot.learnerId, null);
  assert.strictEqual(slot.bookingId, null);
  reconcile('after late cancellation');
});

test('mentor is credited only on completion; early completion and double completion are blocked', () => {
  setup(fixture);
  const mentorBalanceBefore = Store.getBalance('M1');
  assert.strictEqual(ledgerFor('BK-PAST01', 'earning').length, 0, 'must not earn at booking time');

  // A future booking does not credit the mentor.
  const future = Store.bookSlot({
    offerId: 'OF-OWN',
    slotId: offerById('OF-OWN').slots[0].id,
    learnerId: 'M2'
  });
  assert.strictEqual(future.ok, true, future.message);
  assert.strictEqual(Store.getBalance('M1'), mentorBalanceBefore, 'mentor must not be credited on booking');

  const early = Store.completeBooking({ bookingId: future.bookingId, mentorId: 'M1' });
  assert.strictEqual(early.ok, false);
  assert.ok(/after it has started/i.test(early.message), early.message);
  assert.strictEqual(Store.getBalance('M1'), mentorBalanceBefore, 'blocked completion must not credit');
  assert.strictEqual(Store.getState().bookings.find(b => b.id === future.bookingId).status, 'Booked');
  assert.strictEqual(ledgerFor(future.bookingId, 'earning').length, 0);
  reconcile('after blocked early completion');

  // The seeded booking started 20 minutes ago and can be completed now.
  const completed = Store.completeBooking({ bookingId: 'BK-PAST01', mentorId: 'M1' });
  assert.strictEqual(completed.ok, true, completed.message);
  assert.strictEqual(Store.getState().bookings.find(b => b.id === 'BK-PAST01').status, 'Completed');
  assert.strictEqual(Store.getBalance('M1'), mentorBalanceBefore + 2);
  const earnings = ledgerFor('BK-PAST01', 'earning');
  assert.strictEqual(earnings.length, 1);
  assert.strictEqual(earnings[0].amount, 2);
  assert.strictEqual(earnings[0].memberId, 'M1');
  reconcile('after mentor completion');

  const again = Store.completeBooking({ bookingId: 'BK-PAST01', mentorId: 'M1' });
  assert.strictEqual(again.ok, false);
  assert.ok(/already completed/i.test(again.message));
  assert.strictEqual(Store.getBalance('M1'), mentorBalanceBefore + 2, 'must not pay twice');
  assert.strictEqual(ledgerFor('BK-PAST01', 'earning').length, 1);
  reconcile('after double completion block');
});

test('cancelled bookings cannot be completed or earn credits', () => {
  setup(fixture);
  const booking = Store.bookSlot({
    offerId: 'OF-OWN',
    slotId: offerById('OF-OWN').slots[1].id,
    learnerId: 'M2'
  });
  assert.strictEqual(booking.ok, true, booking.message);
  const cancelled = Store.cancelBooking({ bookingId: booking.bookingId, memberId: 'M2' });
  assert.strictEqual(cancelled.ok, true, cancelled.message);

  const mentorBalance = Store.getBalance('M1');
  const result = Store.completeBooking({ bookingId: booking.bookingId, mentorId: 'M1' });
  assert.strictEqual(result.ok, false);
  assert.ok(/cancelled bookings cannot be completed/i.test(result.message), result.message);
  assert.strictEqual(Store.getBalance('M1'), mentorBalance);
  assert.strictEqual(ledgerFor(booking.bookingId, 'earning').length, 0);
  reconcile('after cancelled completion block');
});

test('rating is allowed once; offer average updates and balance is unaffected', () => {
  setup(fixture);
  const target = offerById('OF-COMPLETE');
  const beforeCount = target.ratings.length;
  const balance = Store.getBalance('M1');

  const result = Store.rateBooking({ bookingId: 'BK-CMP001', memberId: 'M1', rating: 5 });
  assert.strictEqual(result.ok, true, result.message);
  assert.strictEqual(result.average, 4.5);
  assert.strictEqual(offerById('OF-COMPLETE').ratings.length, beforeCount + 1);
  assert.strictEqual(Store.getState().bookings.find(b => b.id === 'BK-CMP001').rated, true);
  assert.strictEqual(Store.getState().bookings.find(b => b.id === 'BK-CMP001').rating, 5);
  assert.strictEqual(Store.getBalance('M1'), balance, 'rating must not move credits');

  const second = Store.rateBooking({ bookingId: 'BK-CMP001', memberId: 'M1', rating: 4 });
  assert.strictEqual(second.ok, false);
  assert.strictEqual(second.message, 'You have already rated this session.');
  assert.strictEqual(offerById('OF-COMPLETE').ratings.length, beforeCount + 1);
  reconcile('after one rating and a blocked second rating');
});

test('offer creation rejects a missing time slot and reports field errors', () => {
  setup(fixture);
  const offersBefore = Store.getState().offers.length;
  const balance = Store.getBalance('M1');
  const result = Store.createOffer({
    mentorId: 'M1',
    title: 'No-slot workshop',
    category: 'Design',
    level: 'Beginner',
    duration: 30,
    cost: 2,
    slotStarts: []
  });

  assert.strictEqual(result.ok, false);
  assert.ok(result.errors && result.errors.slots, 'expected a field-level slots error');
  assert.ok(/at least one time slot/i.test(result.errors.slots));
  assert.strictEqual(Store.getState().offers.length, offersBefore, 'invalid offer must not be saved');
  assert.strictEqual(Store.getBalance('M1'), balance);
  reconcile('after rejected offer');
});

test('offer creation succeeds with multiple future slots and validates each field', () => {
  setup(fixture);
  const now = Date.now();
  const result = Store.createOffer({
    mentorId: 'M1',
    title: 'Watercolor Warm-up',
    category: 'Design',
    level: 'Beginner',
    duration: 30,
    cost: 2,
    slotStarts: [new Date(now + 2 * HOUR).toISOString(), now + 5 * HOUR]
  });
  assert.strictEqual(result.ok, true, result.message);
  assert.strictEqual(result.offer.slots.length, 2);
  result.offer.slots.forEach(slot => {
    assert.ok(slot.start > now);
    assert.strictEqual(slot.learnerId, null);
    assert.strictEqual(slot.bookingId, null);
  });

  const bad = Store.createOffer({
    mentorId: 'M1', title: '', category: '', level: 'Expert',
    duration: 15, cost: 9, slotStarts: [now - HOUR]
  });
  assert.strictEqual(bad.ok, false);
  ['title', 'category', 'level', 'duration', 'cost', 'slots'].forEach(field => {
    assert.ok(bad.errors[field], 'missing field error for ' + field);
  });
  reconcile('after offer creation');
});

test('seeded ratings are backed by completed bookings and never self-ratings', () => {
  const now = Date.now();
  mockStorage.clear();
  Store.init(() => Seed.build(now));
  const state = Store.getState();
  const ratings = [];
  state.offers.forEach(offer => {
    offer.ratings.forEach(rating => ratings.push({ offer, rating }));
  });

  assert.ok(ratings.length >= 2, 'seed should contain at least two ratings');
  const seenBookingIds = new Set();
  ratings.forEach(({ offer, rating }) => {
    assert.notStrictEqual(rating.memberId, offer.mentorId, 'a mentor must not rate their own offer');
    assert.ok(rating.bookingId, 'every rating needs a bookingId');
    assert.strictEqual(seenBookingIds.has(rating.bookingId), false, 'a booking can only be rated once');
    seenBookingIds.add(rating.bookingId);

    const booking = state.bookings.find(b => b.id === rating.bookingId);
    assert.ok(booking, 'rating booking must exist');
    assert.strictEqual(booking.status, 'Completed', 'rating booking must be completed');
    assert.strictEqual(booking.offerId, offer.id, 'rating booking must belong to the rated offer');
    assert.strictEqual(booking.learnerId, rating.memberId, 'rating must come from the learner');
    assert.strictEqual(Number(rating.rating), Number(booking.rating), 'rating value must match the booking');
    assert.strictEqual(rating.date, booking.completedAt, 'rating date must match completion');
  });

  state.bookings.filter(b => b.rated).forEach(booking => {
    const offer = state.offers.find(o => o.id === booking.offerId);
    assert.ok(offer.ratings.some(r => r.bookingId === booking.id), 'rated booking needs a rating record');
  });
  reconcile('seed ratings');
});

test('invalid cancellations are blocked', () => {
  setup(fixture);

  const completed = Store.cancelBooking({ bookingId: 'BK-CMP001', memberId: 'M1' });
  assert.strictEqual(completed.ok, false);
  assert.strictEqual(completed.message, 'Completed sessions cannot be cancelled.');

  const otherMember = Store.cancelBooking({ bookingId: 'BK-PAST01', memberId: 'M1' });
  assert.strictEqual(otherMember.ok, false);
  assert.strictEqual(otherMember.message, 'You can only cancel your own bookings.');

  const missing = Store.cancelBooking({ bookingId: 'BK-MISSING', memberId: 'M1' });
  assert.strictEqual(missing.ok, false);
  assert.strictEqual(missing.message, 'Booking not found.');

  const booked = book('OF-A', 2, 'M1');
  assert.strictEqual(booked.ok, true, booked.message);
  const cancelled = Store.cancelBooking({ bookingId: booked.bookingId, memberId: 'M1' });
  assert.strictEqual(cancelled.ok, true, cancelled.message);
  const again = Store.cancelBooking({ bookingId: booked.bookingId, memberId: 'M1' });
  assert.strictEqual(again.ok, false);
  assert.strictEqual(again.message, 'This booking is already cancelled.');
  reconcile('invalid cancellations');
});

test('invalid ratings are blocked', () => {
  setup(fixture);

  const incomplete = Store.rateBooking({ bookingId: 'BK-PAST01', memberId: 'M2', rating: 5 });
  assert.strictEqual(incomplete.ok, false);
  assert.strictEqual(incomplete.message, 'Only completed sessions can be rated.');

  const otherMember = Store.rateBooking({ bookingId: 'BK-CMP001', memberId: 'M2', rating: 5 });
  assert.strictEqual(otherMember.ok, false);
  assert.strictEqual(otherMember.message, 'You can only rate your own sessions.');

  const offer = offerById('OF-COMPLETE');
  const ratingCount = offer.ratings.length;
  [0, 6, 4.5].forEach(value => {
    const result = Store.rateBooking({ bookingId: 'BK-CMP001', memberId: 'M1', rating: value });
    assert.strictEqual(result.ok, false, `rating ${value} should be rejected`);
    assert.strictEqual(result.message, 'Choose a rating from 1 to 5.');
  });
  const booking = Store.getState().bookings.find(b => b.id === 'BK-CMP001');
  assert.strictEqual(booking.rated, false);
  assert.strictEqual(booking.rating, null);
  assert.strictEqual(offerById('OF-COMPLETE').ratings.length, ratingCount);
  reconcile('invalid ratings');
});

test('booking validation precedence holds when multiple rules fail', () => {
  const now = Date.now();
  const data = fixture(now);
  const ownOffer = data.offers.find(o => o.id === 'OF-OWN');
  ownOffer.slots[0].start = now - HOUR;
  ownOffer.slots[0].learnerId = 'M3';
  ownOffer.slots[0].bookingId = 'BK-TAKEN-OWN';
  const pastOffer = data.offers.find(o => o.id === 'OF-PAST');
  pastOffer.slots[0].learnerId = 'M3';
  pastOffer.slots[0].bookingId = 'BK-TAKEN-PAST';
  mockStorage.clear();
  Store.init(() => data);

  // Own offer wins over taken and past.
  const own = book('OF-OWN', 0, 'M1');
  assert.strictEqual(own.message, 'You cannot book your own offer.');
  // Taken wins over past.
  const takenPast = book('OF-PAST', 0, 'M1');
  assert.strictEqual(takenPast.message, 'Slot unavailable.');

  setup(fixture);
  assert.strictEqual(book('OF-A', 1, 'M1').ok, true);
  assert.strictEqual(book('OF-CHEAP', 0, 'M1').ok, true);
  assert.strictEqual(book('OF-CHEAP', 1, 'M1').ok, true);
  // Active limit wins over the overlap and affordable credits.
  const limit = book('OF-B', 1, 'M1');
  assert.strictEqual(limit.message, 'Booking limit reached (3 active).');
  // Past wins over the active limit.
  const past = book('OF-PAST', 0, 'M1');
  assert.strictEqual(past.message, 'This slot is in the past.');

  setup(fixture);
  assert.strictEqual(book('OF-A', 1, 'M1').ok, true);
  assert.strictEqual(book('OF-C', 0, 'M1').ok, true);
  // Overlap wins over insufficient credits.
  const clash = book('OF-B', 1, 'M1');
  assert.strictEqual(clash.message, 'Time clash with another session.');

  setup(fixture);
  assert.strictEqual(book('OF-C', 0, 'M1').ok, true);
  const credits = book('OF-D', 0, 'M1');
  assert.strictEqual(credits.message, 'Not enough credits.');
  reconcile('booking precedence');
});

test('exact 2-hour cancellation boundary gives a full refund', () => {
  const fixedNow = Date.now();
  const realNow = Date.now;
  Date.now = () => fixedNow;
  try {
    const data = fixture(fixedNow);
    const target = data.offers.find(o => o.id === 'OF-A');
    target.slots[2].start = fixedNow + 2 * HOUR;
    mockStorage.clear();
    Store.init(() => data);

    const booked = Store.bookSlot({ offerId: 'OF-A', slotId: target.slots[2].id, learnerId: 'M1' });
    assert.strictEqual(booked.ok, true, booked.message);
    const afterBooking = Store.getBalance('M1');
    const cancelled = Store.cancelBooking({ bookingId: booked.bookingId, memberId: 'M1' });
    assert.strictEqual(cancelled.ok, true, cancelled.message);
    assert.strictEqual(cancelled.refund, 3);
    assert.strictEqual(Store.getBalance('M1'), afterBooking + 3);
    reconcile('exact two-hour refund');
  } finally {
    Date.now = realNow;
  }
});

test('cost 1 cancellation below two hours gives zero refund', () => {
  const fixedNow = Date.now();
  const realNow = Date.now;
  Date.now = () => fixedNow;
  try {
    const data = fixture(fixedNow);
    const target = data.offers.find(o => o.id === 'OF-CHEAP');
    target.slots[0].start = fixedNow + HOUR;
    mockStorage.clear();
    Store.init(() => data);

    const booked = Store.bookSlot({ offerId: 'OF-CHEAP', slotId: target.slots[0].id, learnerId: 'M1' });
    assert.strictEqual(booked.ok, true, booked.message);
    const afterBooking = Store.getBalance('M1');
    const cancelled = Store.cancelBooking({ bookingId: booked.bookingId, memberId: 'M1' });
    assert.strictEqual(cancelled.ok, true, cancelled.message);
    assert.strictEqual(cancelled.refund, 0);
    assert.strictEqual(Store.getBalance('M1'), afterBooking);
    reconcile('cost 1 late refund');
  } finally {
    Date.now = realNow;
  }
});

test('wallet reconciles after every successful mutation', () => {
  setup(fixture);

  const booked = book('OF-A', 2, 'M1');
  assert.strictEqual(booked.ok, true, booked.message);
  reconcile('after successful booking');

  const cancelled = Store.cancelBooking({ bookingId: booked.bookingId, memberId: 'M1' });
  assert.strictEqual(cancelled.ok, true, cancelled.message);
  reconcile('after successful refund');

  const rated = Store.rateBooking({ bookingId: 'BK-CMP001', memberId: 'M1', rating: 5 });
  assert.strictEqual(rated.ok, true, rated.message);
  reconcile('after successful rating');

  const completed = Store.completeBooking({ bookingId: 'BK-PAST01', mentorId: 'M1' });
  assert.strictEqual(completed.ok, true, completed.message);
  reconcile('after successful completion');

  const created = Store.createOffer({
    mentorId: 'M1',
    title: 'Reconciliation Workshop',
    category: 'Design',
    level: 'Beginner',
    duration: 30,
    cost: 2,
    slotStarts: [Date.now() + 4 * HOUR]
  });
  assert.strictEqual(created.ok, true, created.message);
  reconcile('after successful offer creation');
});

test('offer creation rejects a category outside the allowed list', () => {
  setup(fixture);
  const before = Store.getState().offers.length;
  const result = Store.createOffer({
    mentorId: 'M1',
    title: 'Astrology for Beginners',
    category: 'Astrology',
    level: 'Beginner',
    duration: 30,
    cost: 2,
    slotStarts: [Date.now() + 4 * HOUR]
  });

  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.errors.category, 'Choose a category from the list.');
  assert.strictEqual(Store.getState().offers.length, before);
  reconcile('invalid offer category');
});

/* -------------------------------- summary -------------------------------- */

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) {
  failures.forEach(({ name, err }) => {
    console.error('\nFAILED: ' + name);
    console.error(err && err.stack ? err.stack : err);
  });
  process.exitCode = 1;
} else {
  console.log('All business rules verified.');
}
