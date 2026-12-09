const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
}

// Verifies the Bearer token and loads the user. The user id always comes from the
// verified token, never from anything the client sends in the body or URL.
async function requireAuth(req, _res, next) {
  const header = req.get('Authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(ApiError.unauthorized());

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    const message = error.name === 'TokenExpiredError'
      ? 'Your session has expired. Please log in again.'
      : 'Invalid login token. Please log in again.';
    return next(ApiError.unauthorized(message));
  }

  const user = await User.findById(payload.sub);
  if (!user) return next(ApiError.unauthorized('This account no longer exists.'));
  req.user = user;
  next();
}

module.exports = { signToken, requireAuth };
