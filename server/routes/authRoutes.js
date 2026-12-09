const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { EDU_EMAIL } = require('../models/User');
const auth = require('../controllers/authController');

const router = express.Router();

const emailRule = () => body('email')
  .trim().toLowerCase()
  .notEmpty().withMessage('Email is required').bail()
  .isEmail().withMessage('Enter a valid email address').bail();

router.post('/register',
  body('name').trim().notEmpty().withMessage('Name is required').bail()
    .isLength({ min: 2, max: 60 }).withMessage('Name must be 2 to 60 characters'),
  emailRule().matches(EDU_EMAIL).withMessage('Use your campus (.edu) email address'),
  body('password').isString().withMessage('Password is required').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8 to 72 characters').bail()
    .matches(/[A-Za-z]/).withMessage('Password must include a letter').bail()
    .matches(/\d/).withMessage('Password must include a number'),
  body('residence').optional({ values: 'falsy' }).trim().isLength({ max: 80 }).withMessage('Residence must be 80 characters or fewer'),
  validate,
  auth.register);

router.post('/login',
  emailRule(),
  body('password').isString().notEmpty().withMessage('Password is required'),
  validate,
  auth.login);

router.get('/me', requireAuth, auth.me);

module.exports = router;
