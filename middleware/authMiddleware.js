const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { touchLastSeen } = require('../utils/presence');

/**
 * Express middleware that verifies the Bearer JWT and attaches the authenticated user.
 */
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized: missing token' });
    }

    const token = authHeader.split(' ')[1];
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: 'Server configuration error' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'Not authorized: user not found' });
    }

    req.user = user;
    touchLastSeen(user);
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized: invalid or expired token' });
  }
};

module.exports = {
  protect,
};
