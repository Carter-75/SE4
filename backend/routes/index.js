/*
 * @file Backend endpoint for retrieving the API.
 * @author Carter Moyer
 * Date last modified: 12/15/2026
 */

const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({ message: 'Welcome to the API' });
});

module.exports = router;
