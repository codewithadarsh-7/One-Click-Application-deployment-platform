const express = require('express');
const {
  listApplications,
  getApplication,
  createApplication,
  updateApplication,
  deleteApplication,
  promoteApplication,
} = require('../controllers/appController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', listApplications);
router.get('/:id', getApplication);
router.post('/', createApplication);
router.post('/:id/promote', promoteApplication);
router.put('/:id', updateApplication);
router.delete('/:id', deleteApplication);

module.exports = router;
