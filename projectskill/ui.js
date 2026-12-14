/* SkillSwap UI — rendering and user interaction only. All mutations go through store.js. */
(function () {
  'use strict';

  var Store = window.SkillSwapStore;
  var Seed = window.SkillSwapSeed;
  if (!Store || !Seed) return;

  Store.init(function () { return Seed.build(Date.now()); });

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var VIEWS = ['marketplace', 'wallet', 'sessions', 'mentor'];
  var filters = { q: '', category: '', level: '', sort: 'rating-desc' };
  var slotSeq = 0;
  var toastTimers = new WeakMap();

  /* ------------------------------- utilities ------------------------------- */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeColor(c) {
    return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#154c3b';
  }

  function memberMap() {
    var map = {};
    Store.getMembers().forEach(function (m) { map[m.id] = m; });
    return map;
  }

  function avatar(member, small) {
    member = member || { initials: '?', name: 'Unknown member', color: '#154c3b' };
    var initials = member.initials || member.name.split(/\s+/).map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
    return '<span class="avatar' + (small ? ' small' : '') + '" style="background:' + safeColor(member.color) +
      '" aria-hidden="true">' + esc(initials) + '</span>';
  }

  function avgRating(offer) {
    var ratings = Array.isArray(offer.ratings) ? offer.ratings : [];
    var values = ratings.map(function (r) { return Number(r && typeof r === 'object' ? r.rating : r); })
      .filter(function (n) { return isFinite(n) && n >= 1 && n <= 5; });
    if (!values.length) return { avg: 0, count: 0 };
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    return { avg: Math.round((sum / values.length) * 10) / 10, count: values.length };
  }

  function openSlots(offer) {
    var now = Date.now();
    return (offer.slots || []).filter(function (s) {
      return s.start > now && !s.learnerId && !s.bookingId;
    }).sort(function (a, b) { return a.start - b.start; });
  }

  function openSlotCountAll() {
    return Store.getState().offers.reduce(function (total, offer) {
      return total + openSlots(offer).length;
    }, 0);
  }

  function startOfDay(ts) {
    var d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function dayLabel(ts) {
    var today = startOfDay(Date.now());
    var day = startOfDay(ts);
    if (day === today) return 'Today';
    if (day === today + 86400000) return 'Tomorrow';
    return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ts));
  }

  function timeLabel(ts) {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
  }

  function slotLabel(ts) {
    return dayLabel(ts) + ', ' + timeLabel(ts);
  }

  function fullDate(ts) {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    }).format(new Date(ts));
  }

  function shortDate(ts) {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    }).format(new Date(ts));
  }

  function sessionTime(start, end) {
    return dayLabel(start) + ', ' + timeLabel(start) + ' – ' + timeLabel(end) +
      (startOfDay(start) !== startOfDay(end) ? ' (' + dayLabel(end) + ')' : '');
  }

  function signed(n) { return n > 0 ? '+' + n : String(n); }

  function statusClass(status) { return status === 'Booked' ? 'booked' : status === 'Completed' ? 'completed' : 'cancelled'; }

  function statusBadge(status) {
    return '<span class="status-badge status-' + statusClass(status) + '">' + esc(status) + '</span>';
  }

  function currentMember() {
    return Store.getCurrentMember() || { id: null, name: 'Member', initials: '??', color: '#154c3b' };
  }

  function memberById(map, id) {
    return map[id] || { id: id, name: 'Unknown member', initials: '?', color: '#154c3b' };
  }

  /* --------------------------------- toasts -------------------------------- */

  function showToast(message, type, title) {
    var region = $('#toastRegion');
    if (!region) return;
    var toast = document.createElement('div');
    toast.className = 'toast' + (type === 'error' ? ' is-error' : '');
    toast.innerHTML =
      '<span class="toast-icon" aria-hidden="true">' + (type === 'error' ? '!' : '✓') + '</span>' +
      '<div class="toast-body"><strong class="toast-title">' +
        esc(title || (type === 'error' ? 'Heads up' : 'Done')) +
      '</strong><p class="toast-message">' + esc(message) + '</p></div>' +
      '<button type="button" class="toast-close" aria-label="Dismiss message">×</button>';
    region.appendChild(toast);
    var remove = function () {
      if (!toast.isConnected) return;
      toast.classList.add('is-hiding');
      setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
    };
    $('.toast-close', toast).addEventListener('click', remove);
    toastTimers.set(toast, setTimeout(remove, type === 'error' ? 6000 : 4600));
    while (region.children.length > 4) region.removeChild(region.firstElementChild);
  }

  /* ------------------------------ header / nav ----------------------------- */

  function renderMemberOptions() {
    var select = $('#memberSelect');
    var members = Store.getMembers();
    select.innerHTML = members.map(function (m) {
      return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>';
    }).join('');
    select.value = Store.getCurrentMemberId();
  }

  function updateHeader() {
    var current = currentMember();
    var select = $('#memberSelect');
    if (select && !select.options.length) renderMemberOptions();
    if (select) select.value = current.id;
    var balance = Store.getBalance(current.id);
    $('#balanceChipText').textContent = balance + ' credit' + (Math.abs(balance) === 1 ? '' : 's');
    $('#balanceChip').setAttribute('aria-label', 'Open wallet — ' + balance + ' credits available for ' + current.name);
  }

  function activateView(view, shouldScroll) {
    if (VIEWS.indexOf(view) === -1) view = 'marketplace';
    $$('.view').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-view-panel') !== view;
    });
    $$('.nav-link').forEach(function (link) {
      var active = link.getAttribute('data-nav') === view;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    var titles = {
      marketplace: 'Marketplace — SkillSwap',
      wallet: 'Credit Wallet — SkillSwap',
      sessions: 'My Sessions — SkillSwap',
      mentor: 'Mentor Desk — SkillSwap'
    };
    document.title = titles[view] || 'SkillSwap';
    if (view === 'marketplace') renderMarketplace();
    else if (view === 'wallet') renderWallet();
    else if (view === 'sessions') renderSessions();
    else if (view === 'mentor') renderMentorBookings();
    if (shouldScroll) window.scrollTo(0, 0);
  }

  /* ------------------------------- marketplace ----------------------------- */

  function filteredOffers() {
    var members = memberMap();
    var q = filters.q.trim().toLowerCase();
    var list = Store.getState().offers.filter(function (offer) {
      var mentor = members[offer.mentorId] || { name: '' };
      var matchQ = !q || offer.title.toLowerCase().indexOf(q) !== -1 ||
        mentor.name.toLowerCase().indexOf(q) !== -1;
      return matchQ &&
        (!filters.category || offer.category === filters.category) &&
        (!filters.level || offer.level === filters.level);
    });
    list = list.slice().sort(function (a, b) {
      if (filters.sort === 'cost-asc') return a.cost - b.cost || avgRating(b).avg - avgRating(a).avg;
      if (filters.sort === 'cost-desc') return b.cost - a.cost || avgRating(b).avg - avgRating(a).avg;
      if (filters.sort === 'rating-asc') return avgRating(a).avg - avgRating(b).avg || avgRating(a).count - avgRating(b).count;
      return avgRating(b).avg - avgRating(a).avg || avgRating(b).count - avgRating(a).count;
    });
    return list;
  }

  function renderOfferCard(offer, members) {
    var mentor = memberById(members, offer.mentorId);
    var isOwn = offer.mentorId === Store.getCurrentMemberId();
    var slots = openSlots(offer);
    var full = slots.length === 0;
    var rating = avgRating(offer);
    var ratingHtml = rating.count
      ? '<span class="meta-item" title="Average rating ' + rating.avg.toFixed(1) + ' from ' + rating.count + ' rating' + (rating.count === 1 ? '' : 's') + '">' +
          '<span class="star" aria-hidden="true">★</span>' + rating.avg.toFixed(1) + ' <span>(' + rating.count + ')</span></span>'
      : '<span class="meta-item no-rating">No ratings yet</span>';

    var tags = '<span class="tag">' + esc(offer.category) + '</span>' +
      '<span class="tag level-' + offer.level.toLowerCase() + '">' + esc(offer.level) + '</span>';
    if (full) tags += '<span class="tag tag-full">Fully Booked</span>';
    else if (isOwn) tags += '<span class="tag tag-own">Your offer</span>';

    var actionHtml;
    if (full) {
      actionHtml = '<p class="card-note is-full"><strong>Fully booked.</strong> All of this mentor’s slots are taken — check back after a cancellation.</p>';
    } else if (isOwn) {
      actionHtml =
        '<div class="booking-row">' +
          '<div class="slot-picker"><label for="slot-' + esc(offer.id) + '">Choose a slot</label>' +
            '<select id="slot-' + esc(offer.id) + '" class="slot-select" disabled>' +
              slots.map(function (s) { return '<option>' + esc(slotLabel(s.start)) + '</option>'; }).join('') +
            '</select></div>' +
          '<button class="btn btn-primary btn-book" type="button" disabled aria-describedby="own-' + esc(offer.id) + '">Book</button>' +
        '</div>' +
        '<p class="card-note is-own" id="own-' + esc(offer.id) + '">This is your offer — you cannot book your own offer.</p>';
    } else {
      actionHtml =
        '<div class="booking-row">' +
          '<div class="slot-picker"><label for="slot-' + esc(offer.id) + '">Choose a slot</label>' +
            '<select id="slot-' + esc(offer.id) + '" class="slot-select">' +
              slots.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(slotLabel(s.start)) + '</option>'; }).join('') +
            '</select></div>' +
          '<button class="btn btn-primary btn-book" type="button" data-book="' + esc(offer.id) + '">Book</button>' +
        '</div>';
    }

    return '<article class="offer-card' + (full ? ' is-full' : '') + '" aria-labelledby="title-' + esc(offer.id) + '">' +
      '<div class="offer-top">' + tags + '</div>' +
      '<h3 class="offer-title" id="title-' + esc(offer.id) + '">' + esc(offer.title) + '</h3>' +
      '<p class="mentor-line">' + avatar(mentor, true) + '<span>with <strong>' + esc(mentor.name) + '</strong></span></p>' +
      '<div class="offer-meta">' +
        '<span class="meta-item">' + (offer.duration === 60 ? '1 hr' : '30 min') + '</span>' +
        ratingHtml +
      '</div>' +
      '<div class="offer-split">' +
        '<span class="price">' + offer.cost + ' <span>credit' + (offer.cost === 1 ? '' : 's') + '</span></span>' +
        '<span class="open-slots' + (full ? ' none' : '') + '">' + (full ? '0 open slots' : slots.length + ' open slot' + (slots.length === 1 ? '' : 's')) + '</span>' +
      '</div>' +
      actionHtml +
    '</article>';
  }

  function renderMarketplace() {
    var s = Store.getState();
    var members = memberMap();
    var list = filteredOffers();
    var grid = $('#offerGrid');
    var empty = $('#offerEmpty');
    var hasFilters = !!(filters.q || filters.category || filters.level || filters.sort !== 'rating-desc');

    $('#statOffers').textContent = s.offers.length;
    $('#statMembers').textContent = s.members.length;
    $('#statOpenSlots').textContent = openSlotCountAll();
    $('#marketResultCount').textContent = hasFilters
      ? list.length + ' of ' + s.offers.length + ' offer' + (s.offers.length === 1 ? '' : 's')
      : s.offers.length + ' offer' + (s.offers.length === 1 ? '' : 's');

    if (!list.length) {
      grid.innerHTML = '';
      empty.hidden = false;
    } else {
      empty.hidden = true;
      grid.innerHTML = list.map(function (offer) { return renderOfferCard(offer, members); }).join('');
    }
  }

  function clearFilters() {
    filters = { q: '', category: '', level: '', sort: 'rating-desc' };
    $('#searchInput').value = '';
    $('#categoryFilter').value = '';
    $('#levelFilter').value = '';
    $('#sortFilter').value = 'rating-desc';
    renderMarketplace();
  }

  /* --------------------------------- wallet -------------------------------- */

  function renderWallet() {
    var member = currentMember();
    var ledger = Store.getLedger(member.id);
    var balance = Store.getBalance(member.id);
    var sum = Store.getLedgerSum(member.id);
    var earned = ledger.filter(function (e) { return e.type === 'earning'; }).reduce(function (n, e) { return n + Number(e.amount); }, 0);
    var spent = ledger.filter(function (e) { return e.type === 'booking'; }).reduce(function (n, e) { return n + Math.abs(Number(e.amount)); }, 0);
    var refunded = ledger.filter(function (e) { return e.type === 'refund'; }).reduce(function (n, e) { return n + Number(e.amount); }, 0);

    $('#walletBalance').textContent = balance;
    $('#walletRecon').textContent = '10 start + ledger sum (' + sum + ') = ' + balance + ' credits';
    $('#walletEarned').textContent = signed(earned);
    $('#walletSpent').textContent = '−' + spent;
    $('#walletRefunded').textContent = signed(refunded);
    $('#walletRecon').setAttribute('aria-label', 'Reconciliation: 10 starting credits plus ledger sum of ' + sum + ' equals ' + balance + ' credits');

    var table = $('#ledgerTable');
    var empty = $('#ledgerEmpty');
    var tbody = $('#ledgerRows');
    if (!ledger.length) {
      tbody.innerHTML = '';
      table.hidden = true;
      empty.hidden = false;
    } else {
      table.hidden = false;
      empty.hidden = true;
      tbody.innerHTML = ledger.map(function (entry) {
        var amountClass = entry.amount >= 0 ? 'positive' : 'negative';
        var label = entry.type === 'booking' ? 'Booking' : entry.type === 'refund' ? 'Refund' : 'Earning';
        return '<tr>' +
          '<td class="ledger-date">' + esc(shortDate(entry.date)) + '</td>' +
          '<td><span class="type-badge type-' + esc(entry.type) + '">' + esc(label) + '</span></td>' +
          '<td class="ledger-activity">' + esc(entry.skillTitle || 'Session') + '</td>' +
          '<td class="ledger-booking">' + esc(entry.bookingId || '—') + '</td>' +
          '<td class="num"><span class="amount ' + amountClass + '">' + signed(Number(entry.amount)) + '</span></td>' +
        '</tr>';
      }).join('');
    }
  }

  function exportLedgerCsv() {
    var member = currentMember();
    var ledger = Store.getLedger(member.id);
    if (!ledger.length) {
      showToast('There are no ledger entries to export yet.', 'error');
      return;
    }
    var header = ['Member', 'Date', 'Type', 'Credits', 'Booking ID', 'Skill'];
    var rows = ledger.map(function (e) {
      return [member.name, new Date(e.date).toISOString(), e.type, e.amount, e.bookingId || '', e.skillTitle || ''];
    });
    var csv = [header].concat(rows).map(function (row) {
      return row.map(function (cell) {
        return '"' + String(cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'skillswap-ledger-' + member.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Ledger exported as CSV.', 'success', 'Download ready');
  }

  /* -------------------------------- sessions ------------------------------- */

  function sortSessions(bookings) {
    return bookings.slice().sort(function (a, b) {
      var aActive = a.status === 'Booked', bActive = b.status === 'Booked';
      if (aActive !== bActive) return aActive ? -1 : 1;
      return aActive ? a.start - b.start : b.start - a.start;
    });
  }

  function rateButtons(bookingId) {
    var out = '<div class="rate-prompt"><span id="rate-label-' + esc(bookingId) + '">Rate this session</span><div class="rating-buttons" role="group" aria-labelledby="rate-label-' + esc(bookingId) + '">';
    for (var i = 1; i <= 5; i++) {
      out += '<button type="button" data-rate="' + i + '" data-booking="' + esc(bookingId) + '" aria-label="Rate ' + i + ' out of 5" title="' + i + ' out of 5">★</button>';
    }
    return out + '</div></div>';
  }

  function renderSessions() {
    var member = currentMember();
    var map = memberMap();
    var all = Store.getState().bookings.filter(function (b) { return b.learnerId === member.id; });
    var bookings = sortSessions(all);
    var activeCount = all.filter(function (b) { return b.status === 'Booked'; }).length;
    var list = $('#sessionsList');
    var empty = $('#sessionsEmpty');
    $('#activeBookingCount').textContent = activeCount;

    if (!bookings.length) {
      list.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.innerHTML = bookings.map(function (booking) {
      var offer = Store.getState().offers.find(function (o) { return o.id === booking.offerId; });
      var mentor = memberById(map, booking.mentorId);
      var title = offer ? offer.title : 'Session';
      var actions = '';
      var extra = '';

      if (booking.status === 'Booked') {
        var remaining = booking.start - Date.now();
        var refund = remaining >= Store.REFUND_WINDOW ? booking.cost : Math.floor(booking.cost * 0.5);
        extra = '<p class="refund-hint">Cancel now for ' + refund + ' credit' + (refund === 1 ? '' : 's') +
          (remaining >= Store.REFUND_WINDOW ? ' (full refund).' : ' (late cancellation: half, rounded down).') + '</p>';
        actions = '<button class="btn btn-danger btn-small" type="button" data-cancel="' + esc(booking.id) + '">Cancel booking</button>' + extra;
      } else if (booking.status === 'Completed') {
        actions = booking.rated
          ? '<span class="rated-line"><span class="star" aria-hidden="true">★</span> You rated this ' + booking.rating + '/5</span>'
          : rateButtons(booking.id);
      } else if (booking.status === 'Cancelled') {
        actions = '<span class="cancelled-note">Refunded ' + (booking.refundAmount || 0) + ' credit' + (booking.refundAmount === 1 ? '' : 's') + '.</span>';
      }

      return '<article class="session-card is-' + statusClass(booking.status) + '">' +
        '<div class="session-main">' +
          '<div class="session-heading"><h3 class="session-title">' + esc(title) + '</h3>' + statusBadge(booking.status) + '</div>' +
          '<div class="session-meta">' +
            '<span>with <strong>' + esc(mentor.name) + '</strong></span>' +
            '<span>' + esc(sessionTime(booking.start, booking.end)) + '</span>' +
          '</div>' +
          '<span class="session-id">' + esc(booking.id) + '</span>' +
        '</div>' +
        '<div class="session-side">' +
          '<div class="session-cost"><strong>' + booking.cost + '</strong><span>credit' + (booking.cost === 1 ? '' : 's') + '</span></div>' +
          '<div class="session-actions">' + actions + '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  /* ------------------------------ mentor desk ------------------------------ */

  function renderMentorBookings() {
    var member = currentMember();
    var map = memberMap();
    var bookings = Store.getState().bookings.filter(function (b) { return b.mentorId === member.id; })
      .sort(function (a, b) { return a.start - b.start; });
    var wrap = $('#mentorBookings');
    var empty = $('#mentorEmpty');
    $('#mentorBookingCount').textContent = bookings.length + ' booking' + (bookings.length === 1 ? '' : 's');

    if (!bookings.length) {
      wrap.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    wrap.innerHTML = bookings.map(function (booking) {
      var offer = Store.getState().offers.find(function (o) { return o.id === booking.offerId; });
      var learner = memberById(map, booking.learnerId);
      var title = offer ? offer.title : 'Session';
      var action = '';
      if (booking.status === 'Booked') {
        var beforeStart = Date.now() < booking.start;
        action = '<div class="mentor-booking-actions">' +
          '<p class="completion-note" id="complete-note-' + esc(booking.id) + '">' + (beforeStart
            ? 'Completion is available after the session starts (' + esc(slotLabel(booking.start)) + ').'
            : 'Ready to complete — ' + booking.cost + ' credits will be released.') + '</p>' +
          '<button class="btn ' + (beforeStart ? 'btn-outline' : 'btn-primary') + ' btn-small" type="button" data-complete="' + esc(booking.id) + '"' +
            (beforeStart ? ' disabled aria-describedby="complete-note-' + esc(booking.id) + '"' : '') + '>Mark Completed</button>' +
        '</div>';
      } else if (booking.status === 'Completed') {
        action = '<div class="mentor-booking-actions"><p class="completion-note earned">+' + booking.cost + ' credits earned' +
          (booking.rated ? ' · rated ' + booking.rating + '/5' : ' · awaiting learner rating') + '</p></div>';
      } else {
        action = '<div class="mentor-booking-actions"><p class="completion-note">Cancelled — no credits earned.</p></div>';
      }

      return '<article class="mentor-booking">' +
        '<div class="mentor-booking-main">' +
          '<div class="mentor-booking-top"><h3>' + esc(title) + '</h3>' + statusBadge(booking.status) + '</div>' +
          '<div class="booking-person">' + avatar(learner, true) + '<span>' + esc(learner.name) + ' · learner</span></div>' +
          '<div class="booking-when"><strong>' + esc(sessionTime(booking.start, booking.end)) + '</strong>' +
            '<span class="session-id">' + esc(booking.id) + '</span></div>' +
        '</div>' + action +
      '</article>';
    }).join('');
  }

  /* ------------------------------- offer form ------------------------------ */

  function toLocalInputValue(ts) {
    var d = new Date(ts);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function addSlotRow(value) {
    slotSeq += 1;
    var id = 'slotInput-' + slotSeq;
    var row = document.createElement('div');
    row.className = 'slot-row';
    row.innerHTML = '<label class="sr-only" for="' + id + '">Time slot ' + slotSeq + '</label>' +
      '<input class="slot-input" type="datetime-local" id="' + id + '" name="slots[]" step="900" aria-describedby="err-slots">' +
      '<button class="remove-slot" type="button" aria-label="Remove this time slot" title="Remove slot">×</button>';
    $('#slotList').appendChild(row);
    var input = $('input', row);
    input.min = toLocalInputValue(Date.now());
    if (value) input.value = value;
    renumberSlots();
    return input;
  }

  function renumberSlots() {
    $$('#slotList .slot-row').forEach(function (row, i) {
      var label = $('label', row);
      var input = $('input', row);
      label.textContent = 'Time slot ' + (i + 1);
      input.setAttribute('aria-label', 'Time slot ' + (i + 1) + ' date and time');
    });
  }

  function resetSlotRows() {
    $('#slotList').innerHTML = '';
    addSlotRow('');
  }

  function clearFormErrors() {
    $$('#createOfferForm [data-error-for]').forEach(function (el) {
      el.textContent = '';
      el.classList.remove('is-visible');
    });
    $$('#createOfferForm [aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
  }

  function showFormErrors(errors) {
    var focusTarget = null;
    Object.keys(errors || {}).forEach(function (field) {
      var err = document.querySelector('[data-error-for="' + field + '"]');
      if (err) {
        err.textContent = errors[field];
        err.classList.add('is-visible');
      }
      var input;
      if (field === 'slots') {
        $$('.slot-input').forEach(function (el) { el.setAttribute('aria-invalid', 'true'); });
        input = $('.slot-input');
      } else {
        input = $('#offer' + field.charAt(0).toUpperCase() + field.slice(1));
        if (input) input.setAttribute('aria-invalid', 'true');
      }
      if (!focusTarget && input) focusTarget = input;
    });
    if (focusTarget) focusTarget.focus();
  }

  function resetOfferForm(keepNote) {
    var form = $('#createOfferForm');
    if (!form) return;
    form.reset();
    $('#offerDuration').value = '60';
    $('#offerCost').value = '2';
    clearFormErrors();
    resetSlotRows();
    if (!keepNote) $('#formNote').textContent = '';
  }

  function submitOffer(event) {
    event.preventDefault();
    clearFormErrors();
    $('#formNote').textContent = '';
    updateSlotMins();

    var values = $$('.slot-input').map(function (input) { return input.value; });
    var result = Store.createOffer({
      mentorId: Store.getCurrentMemberId(),
      title: $('#offerTitle').value,
      category: $('#offerCategory').value,
      level: $('#offerLevel').value,
      duration: $('#offerDuration').value,
      cost: $('#offerCost').value,
      slotStarts: values
    });

    if (!result.ok) {
      showFormErrors(result.errors || {});
      $('#formNote').textContent = result.message;
      showToast(result.message, 'error', 'Offer not published');
      return;
    }
    resetOfferForm(true);
    $('#formNote').textContent = 'Offer published. Add another, or browse the marketplace.';
    showToast(result.message, 'success', 'Offer published');
    refreshDataViews();
  }

  function updateSlotMins() {
    var min = toLocalInputValue(Date.now());
    $$('.slot-input').forEach(function (input) { input.min = min; });
  }

  /* -------------------------------- actions -------------------------------- */

  function refreshDataViews() {
    updateHeader();
    renderMarketplace();
    renderWallet();
    renderSessions();
    renderMentorBookings();
  }

  function handleBooking(offerId) {
    var card = document.querySelector('.offer-card [data-book="' + offerId + '"]');
    var select = card ? card.closest('.offer-card').querySelector('.slot-select') : null;
    var slotId = select ? select.value : '';
    if (!slotId) {
      showToast('Choose a time slot before booking.', 'error');
      return;
    }
    var result = Store.bookSlot({
      offerId: offerId,
      slotId: slotId,
      learnerId: Store.getCurrentMemberId()
    });
    if (!result.ok) {
      showToast(result.message, 'error', 'Booking blocked');
      return;
    }
    showToast(result.message, 'success', 'Session booked');
    refreshDataViews();
  }

  function handleCancel(bookingId) {
    var result = Store.cancelBooking({ bookingId: bookingId, memberId: Store.getCurrentMemberId() });
    if (!result.ok) {
      showToast(result.message, 'error', 'Could not cancel');
      return;
    }
    showToast(result.message, 'success', 'Booking cancelled');
    refreshDataViews();
  }

  function handleComplete(bookingId) {
    var result = Store.completeBooking({ bookingId: bookingId, mentorId: Store.getCurrentMemberId() });
    if (!result.ok) {
      showToast(result.message, 'error', 'Could not complete');
      return;
    }
    showToast(result.message, 'success', 'Session completed');
    refreshDataViews();
  }

  function handleRate(bookingId, value) {
    var result = Store.rateBooking({
      bookingId: bookingId,
      memberId: Store.getCurrentMemberId(),
      rating: Number(value)
    });
    if (!result.ok) {
      showToast(result.message, 'error', 'Rating not saved');
      return;
    }
    showToast(result.message, 'success', 'Rating saved');
    updateHeader();
    renderSessions();
    renderMarketplace();
    renderMentorBookings();
  }

  function handleMemberSwitch() {
    var id = $('#memberSelect').value;
    var result = Store.setCurrentMember(id);
    if (!result.ok) {
      showToast(result.message, 'error');
      return;
    }
    resetOfferForm();
    refreshDataViews();
    showToast('Now viewing as ' + currentMember().name + '.', 'success', 'Member switched');
  }

  function handleReset() {
    var confirmed = window.confirm('Reset the demo? This clears local changes and regenerates offers and bookings relative to the current time.');
    if (!confirmed) return;
    var result = Store.resetDemo(function () { return Seed.build(Date.now()); });
    if (!result.ok) {
      showToast(result.message, 'error', 'Reset failed');
      return;
    }
    renderMemberOptions();
    filters = { q: '', category: '', level: '', sort: 'rating-desc' };
    $('#searchInput').value = '';
    $('#categoryFilter').value = '';
    $('#levelFilter').value = '';
    $('#sortFilter').value = 'rating-desc';
    resetOfferForm();
    refreshDataViews();
    showToast('Demo restored with fresh times relative to now.', 'success', 'Demo reset');
  }

  /* --------------------------------- wiring -------------------------------- */

  function populateFilters() {
    var category = $('#categoryFilter');
    category.innerHTML = '<option value="">All categories</option>' +
      Store.CATEGORIES.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    category.value = filters.category;
  }

  function bindEvents() {
    $('#memberSelect').addEventListener('change', handleMemberSwitch);
    $('#resetBtn').addEventListener('click', handleReset);
    $('#exportCsvBtn').addEventListener('click', exportLedgerCsv);

    $('#searchInput').addEventListener('input', function (e) {
      filters.q = e.target.value;
      renderMarketplace();
    });
    $('#categoryFilter').addEventListener('change', function (e) {
      filters.category = e.target.value;
      renderMarketplace();
    });
    $('#levelFilter').addEventListener('change', function (e) {
      filters.level = e.target.value;
      renderMarketplace();
    });
    $('#sortFilter').addEventListener('change', function (e) {
      filters.sort = e.target.value;
      renderMarketplace();
    });
    $('#clearFiltersBtn').addEventListener('click', clearFilters);

    $('#offerGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-book]');
      if (btn) handleBooking(btn.getAttribute('data-book'));
    });

    $('#sessionsList').addEventListener('click', function (e) {
      var cancel = e.target.closest('[data-cancel]');
      if (cancel) { handleCancel(cancel.getAttribute('data-cancel')); return; }
      var rate = e.target.closest('[data-rate]');
      if (rate) handleRate(rate.getAttribute('data-booking'), rate.getAttribute('data-rate'));
    });

    $('#mentorBookings').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-complete]');
      if (btn) handleComplete(btn.getAttribute('data-complete'));
    });

    $('#addSlotBtn').addEventListener('click', function () {
      var input = addSlotRow('');
      input.focus();
    });
    $('#slotList').addEventListener('click', function (e) {
      var btn = e.target.closest('.remove-slot');
      if (!btn) return;
      var rows = $$('#slotList .slot-row');
      if (rows.length === 1) {
        $('input', rows[0]).value = '';
        $('input', rows[0]).focus();
      } else {
        btn.closest('.slot-row').remove();
        renumberSlots();
      }
    });
    $('#slotList').addEventListener('input', function () {
      var err = $('[data-error-for="slots"]');
      if (err) { err.textContent = ''; err.classList.remove('is-visible'); }
      $$('.slot-input').forEach(function (input) { input.removeAttribute('aria-invalid'); });
    });
    $('#createOfferForm').addEventListener('input', function (e) {
      var field = e.target;
      if (!field.id) return;
      var key = field.id.replace(/^offer/, '').toLowerCase();
      if (key === 'duration' || key === 'cost') { /* select/number inputs */ }
      var err = document.querySelector('[data-error-for="' + key + '"]');
      if (err) { err.textContent = ''; err.classList.remove('is-visible'); }
      field.removeAttribute('aria-invalid');
    });
    $('#createOfferForm').addEventListener('submit', submitOffer);
    $('#createOfferForm').addEventListener('focusin', updateSlotMins);

    window.addEventListener('hashchange', function () {
      var view = (location.hash || '#marketplace').slice(1);
      activateView(view, true);
    });
  }

  function init() {
    renderMemberOptions();
    populateFilters();
    resetOfferForm();
    bindEvents();
    refreshDataViews();
    var initial = (location.hash || '').slice(1);
    if (VIEWS.indexOf(initial) === -1) {
      try { history.replaceState(null, '', '#marketplace'); } catch (e) { /* file:// safety */ }
      initial = 'marketplace';
    }
    activateView(initial, false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
