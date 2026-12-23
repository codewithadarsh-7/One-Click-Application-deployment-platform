const express = require('express');
const {
  listDeployments,
  getDeployment,
  createDeployment,
} = require('../controllers/deploymentController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', listDeployments);
router.get('/:id', getDeployment);
router.post('/', createDeployment);

module.exports = router;
