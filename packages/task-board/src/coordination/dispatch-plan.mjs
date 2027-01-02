/** Select compatible work from a snapshot of candidates and available host seats. */

function compareCandidates(a, b) {
  if (a.tier !== b.tier) return (a.tier ?? 0) - (b.tier ?? 0);
  if (a.priority !== b.priority) {
    // Zero means unspecified, after every explicitly ranked candidate.
    return (a.priority || Infinity) - (b.priority || Infinity);
  }
  if (a.unlocks !== b.unlocks) return b.unlocks - a.unlocks;
  // Bring long test tails forward only within an equally urgent and equally unblocking tier.
  const cost = (b.estimatedMinutes ?? -1) - (a.estimatedMinutes ?? -1);
  if (cost) return cost;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

/** Find a free compatible seat, moving prior selections only along a successful path. */
function place(item, slotOwners, visitedSlots) {
  const freeSlot = item.options.find(slot => slotOwners[slot] === null);
  if (freeSlot !== undefined) {
    slotOwners[freeSlot] = item;
    return true;
  }

  // Each seat is explored at most once per candidate, even when several paths reach it.
  for (const slot of item.options) {
    if (!slotOwners[slot] || visitedSlots.has(slot)) continue;
    visitedSlots.add(slot);
    if (place(slotOwners[slot], slotOwners, visitedSlots)) {
      slotOwners[slot] = item;
      return true;
    }
  }
  return false;
}

/**
 * Plan from prevalidated candidates and up to six individual seats. Each candidate's
 * options are compatible seat indexes in preference order, and conflicts compares each
 * candidate against previously selected original items.
 * Return selected IDs and seat indexes, plus deferred IDs and reasons, both in rank order.
 * Empty options take precedence over a batch conflict, which takes precedence over capacity.
 * This function does not mutate inputs, reserve seats or start work.
 */
export function chooseBatch(items, slots, conflicts, developmentBudget = Infinity, unblock,
  invitationBudget = Infinity) {
  const accepted = [];
  const deferred = [];
  const slotOwners = Array(slots.length).fill(null);
  const local = slots.findIndex(slot => slot.role === 'lead');
  for (const item of items.toSorted(compareCandidates)) {
    if (item.development && developmentBudget <= 0 &&
        !(developmentBudget === 0 && unblock?.has(item.id))) {
      deferred.push({ id: item.id, reason: 'wip-limit' });
    } else if (item.options.length === 0) {
      deferred.push({ id: item.id, reason: 'no-compatible-slot' });
    } else if (accepted.some(other => conflicts(item, other))) {
      deferred.push({ id: item.id, reason: 'batch-conflict' });
    } else {
      const match = matchWithinBudget(item, slotOwners, local, accepted.length, invitationBudget);
      if (match) {
        deferred.push({ id: item.id, reason: match });
        continue;
      }
      accepted.push(item);
      if (item.development) developmentBudget--;
    }
  }

  const selected = accepted.map(item => ({ id: item.id, slot: slotOwners.indexOf(item) }));
  return { selected, deferred };
}

// At the invitation boundary a batch of budget + 1 must include the Lead. A flexible
// earlier choice may move locally so the last specialist can still take a remote seat.
function matchWithinBudget(item, owners, local, size, budget) {
  if (size > budget || (size === budget && local < 0)) return 'dispatch-capacity';
  if (size < budget || owners[local]) {
    return place(item, owners, new Set()) ? null : 'capacity';
  }
  if (item.options.includes(local)) {
    owners[local] = item;
    return null;
  }
  // At most six seats. Try each eligible Lead owner without disturbing the prior match.
  for (const [index, owner] of owners.entries()) {
    if (!owner?.options.includes(local)) continue;
    owners[local] = owner;
    owners[index] = null;
    if (place(item, owners, new Set([local]))) return null;
    owners[index] = owner;
    owners[local] = null;
  }
  return 'dispatch-capacity';
}
