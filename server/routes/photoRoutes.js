const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { fetchImage } = require('../utils/fetchImage');

const router = express.Router();

// POST /api/photos/from-url { url }: downloads an image link the user pasted and returns its
// bytes. Browsers usually cannot read images from other websites (CORS), so the API fetches
// it; the Angular app then resizes it and uploads it with the item like any chosen file.
// Nothing is saved here.
router.post('/from-url',
  requireAuth,
  body('url').isString().withMessage('Paste an image link').bail()
    .trim().notEmpty().withMessage('Paste an image link').bail()
    .isLength({ max: 2048 }).withMessage('That link is too long'),
  validate,
  async (req, res) => {
    const { buffer, contentType } = await fetchImage(req.body.url);
    res.set({ 'Content-Type': contentType, 'Cache-Control': 'no-store' }).send(buffer);
  });

module.exports = router;
