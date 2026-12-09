const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { photoUpload } = require('../middleware/upload');
const { CATEGORIES, CONDITIONS } = require('../models/Item');
const { parseDateOnly } = require('../utils/dates');
const items = require('../controllers/itemController');

const router = express.Router();

const idRule = param('id').isMongoId().withMessage('Invalid item id');

// partial = true for PATCH, where every field is optional.
function itemRules(partial) {
  const field = (name) => (partial ? body(name).optional() : body(name));
  return [
    field('name').isString().trim().notEmpty().withMessage('Item name is required').bail()
      .isLength({ min: 2, max: 80 }).withMessage('Item name must be 2 to 80 characters'),
    field('category').isIn(CATEGORIES).withMessage('Choose a category'),
    body('condition').optional().isIn(CONDITIONS).withMessage('Choose a valid condition'),
    body('description').optional().isString().trim().isLength({ max: 1000 }).withMessage('Description must be 1000 characters or fewer'),
    field('maxLoanDays').isInt({ min: 1, max: 30 }).withMessage('Max loan length must be a whole number from 1 to 30 days').toInt(),
    body('pickupSpot').optional().isString().trim().isLength({ max: 100 }).withMessage('Pickup spot must be 100 characters or fewer'),
    body('isAvailable').optional().isBoolean().withMessage('Available must be true or false').toBoolean(),
    // Multipart sends one value per field, or several when repeated; always use an array.
    body('removePhotoIds').optional().customSanitizer((v) => (Array.isArray(v) ? v : [v])),
    body('removePhotoIds.*').isMongoId().withMessage('Invalid photo id'),
    body('coverPhotoId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid photo id'),
    // Or: make one of the newly uploaded photos the cover (0 = first new file).
    body('coverNewIndex').optional().isInt({ min: 0, max: 4 }).withMessage('Invalid cover photo').toInt()
  ];
}

// Public: photos are loaded by <img> tags, which cannot send the auth header.
router.get('/:id/photos/:photoId', idRule, param('photoId').isMongoId().withMessage('Invalid photo id'), validate, items.getItemPhoto);

router.use(requireAuth);

router.get('/',
  query('q').optional({ values: 'falsy' }).trim().isLength({ max: 100 }).withMessage('Search must be 100 characters or fewer'),
  query('category').optional({ values: 'falsy' }).isIn(CATEGORIES).withMessage('Unknown category'),
  query('availableOn').optional({ values: 'falsy' })
    .custom((v) => parseDateOnly(v) !== null).withMessage('availableOn must be a date like 2026-11-20')
    .customSanitizer(parseDateOnly),
  query('sort').optional({ values: 'falsy' }).isIn(['newest', 'name']).withMessage('Sort must be newest or name'),
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be 1 or more').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be 1 to 50').toInt(),
  validate,
  items.listItems);

router.get('/mine', items.listMyItems);
router.get('/:id', idRule, validate, items.getItem);
router.post('/', photoUpload, itemRules(false), validate, items.createItem);
router.put('/:id', idRule, photoUpload, itemRules(false), validate, items.updateItem);
router.patch('/:id', idRule, photoUpload, itemRules(true), validate, items.updateItem);
router.delete('/:id', idRule, validate, items.deleteItem);

module.exports = router;
