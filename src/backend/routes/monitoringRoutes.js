const express = require('express');
const {
  getMonitoringOverview,
  runHealthCheck,
  toggleServiceHealth,
} = require('../controllers/monitoringController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', getMonitoringOverview);
router.post('/check', runHealthCheck);
router.post('/service/:applicationId', toggleServiceHealth);

module.exports = router;
