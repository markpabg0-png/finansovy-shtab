// Transfers are financial entries. The shift journal derives its remaining balances from them.
const ShiftPayments = (() => {
  function toCents(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100);
  }

  function parts(entry) {
    if (entry.type !== 'income') return [];
    if (Array.isArray(entry.shiftPayments)) return entry.shiftPayments;
    // Earlier versions stored only one shift ID on a full payment.
    return entry.n7ShiftId ? [{shiftId: entry.n7ShiftId, cents: toCents(entry.amount)}] : [];
  }

  function balances(shifts, entries) {
    const paid = new Map();
    for (const entry of entries) {
      for (const {shiftId, cents} of parts(entry)) {
        paid.set(shiftId, (paid.get(shiftId) || 0) + cents);
      }
    }
    return shifts.map(shift => {
      // Both input fields accept two decimal places. Round the product once, to kopecks.
      const earned = Math.round(toCents(shift.meters) * toCents(shift.rate) / 100);
      const received = paid.get(shift.id) || 0;
      return {shift, earned, received, due: Math.max(0, earned - received)};
    });
  }

  function allocate(rows, cents) {
    if (!Number.isSafeInteger(cents) || cents <= 0) return null;
    const allocations = [];
    let left = cents;
    for (const {shift, due} of rows) {
      if (!due) continue;
      const used = Math.min(due, left);
      allocations.push({shiftId: shift.id, cents: used});
      left -= used;
      if (!left) return allocations;
    }
    return null;
  }

  function resize(entry, amount, shifts, entries) {
    const original = parts(entry);
    if (!original.length || toCents(entry.amount) === toCents(amount)) return true;
    const others = entries.filter(item => item.id !== entry.id);
    const available = new Map(balances(shifts, others).map(row => [row.shift.id, row]));
    const targets = original.map(part => available.get(part.shiftId) ||
      {shift: {id: part.shiftId}, due: part.cents});
    const updated = allocate(targets, toCents(amount));
    if (!updated) return false;
    if (Array.isArray(entry.shiftPayments)) entry.shiftPayments = updated;
    return true;
  }

  return {toCents, balances, allocate, resize};
})();
