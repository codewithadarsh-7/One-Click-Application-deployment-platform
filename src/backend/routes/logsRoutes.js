const express = require('express');
const { listLogs } = require('../controllers/logsController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', listLogs);

module.exports = router;
