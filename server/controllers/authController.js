const bcrypt = require('bcryptjs');
const { matchedData } = require('express-validator');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');

const SALT_ROUNDS = 10;

async function register(req, res) {
  const { name, email, password, residence } = matchedData(req);
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists.');

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash, residence });
  res.status(201).json({ token: signToken(user), user });
}

async function login(req, res) {
  const { email, password } = matchedData(req);
  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message whether the email or the password is wrong.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.unauthorized('Incorrect email or password.');
  }
  res.json({ token: signToken(user), user });
}

function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { register, login, me };
