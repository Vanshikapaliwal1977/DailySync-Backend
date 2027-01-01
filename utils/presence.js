const User = require('../models/User');

// The app refreshes every 30s while it is on screen, so someone is online if
// we heard from them recently enough to allow for one missed refresh.
const ONLINE_WINDOW_MS = 75 * 1000;
const WRITE_INTERVAL_MS = 20 * 1000;

/** Notes that a user is active. Never awaited: requests don't depend on it. */
const touchLastSeen = (user) => {
  const now = new Date();
  if (user.lastSeenAt && now - user.lastSeenAt < WRITE_INTERVAL_MS) return;
  User.updateOne({ _id: user._id }, { $set: { lastSeenAt: now } }, { timestamps: false }).catch(
    (error) => console.error('Could not update last seen:', error.message)
  );
};

/**
 * Online / last seen for a list of members. "Online" is decided here so a
 * wrong clock on someone's device cannot skew it.
 */
const getPresence = async (memberIds, viewerId) => {
  const members = await User.find({ _id: { $in: memberIds } })
    .select('lastSeenAt')
    .lean();
  const now = Date.now();
  return members.map(({ _id, lastSeenAt = null }) => ({
    _id,
    lastSeenAt,
    online: _id.equals(viewerId) || (lastSeenAt !== null && now - lastSeenAt < ONLINE_WINDOW_MS),
  }));
};

module.exports = {
  getPresence,
  touchLastSeen,
};
