const express = require('express');
const { getMonitoringOverview, runHealthCheck } = require('../controllers/monitoringController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', getMonitoringOverview);
router.post('/check', runHealthCheck);

module.exports = router;
