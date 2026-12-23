const express = require('express');
const {
  listRollbackHistory,
  getRollbackCandidates,
  executeRollback,
} = require('../controllers/rollbackController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', listRollbackHistory);
router.get('/candidates/:applicationId', getRollbackCandidates);
router.post('/', executeRollback);

module.exports = router;
