const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { STATUSES } = require('../utils/requestStatus');
const { parseDateOnly } = require('../utils/dates');
const requests = require('../controllers/requestController');

const router = express.Router();
router.use(requireAuth);

const idRule = param('id').isMongoId().withMessage('Invalid request id');
const dateRule = (name, label) => body(name)
  .custom((v) => parseDateOnly(v) !== null).withMessage(`${label} must be a valid date (YYYY-MM-DD)`)
  .customSanitizer(parseDateOnly);

router.get('/',
  query('role').optional({ values: 'falsy' }).isIn(['sent', 'received']).withMessage('Role must be sent or received'),
  query('status').optional({ values: 'falsy' }).isIn(STATUSES).withMessage('Unknown status'),
  validate,
  requests.listRequests);

router.get('/unread-count', requests.unreadTotal);
router.get('/:id', idRule, validate, requests.getRequest);

router.get('/:id/messages',
  idRule,
  query('after').optional().isISO8601().withMessage('after must be a date-time').toDate(),
  validate,
  requests.listMessages);

router.post('/:id/messages',
  idRule,
  body('body').isString().withMessage('Write a message').bail()
    .trim().notEmpty().withMessage('Write a message').bail()
    .isLength({ max: 1000 }).withMessage('Messages must be 1000 characters or fewer'),
  validate,
  requests.sendMessage);

router.post('/',
  body('itemId').isMongoId().withMessage('Choose an item to borrow'),
  dateRule('startDate', 'Start date'),
  dateRule('endDate', 'End date').bail()
    .custom((end, { req }) => !(req.body.startDate instanceof Date) || end >= req.body.startDate)
    .withMessage('End date must be on or after the start date'),
  body('message').optional().isString().trim().isLength({ max: 500 }).withMessage('Message must be 500 characters or fewer'),
  validate,
  requests.createRequest);

router.patch('/:id',
  idRule,
  body('status').isIn(STATUSES.filter((s) => s !== 'pending')).withMessage('Status must be approved, declined, picked_up or returned'),
  validate,
  requests.updateRequestStatus);

router.delete('/:id', idRule, validate, requests.cancelRequest);

module.exports = router;
