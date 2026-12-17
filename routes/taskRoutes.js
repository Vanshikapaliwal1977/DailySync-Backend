const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { updateTask, deleteTask } = require('../controllers/taskController');

const router = express.Router();

router.use(protect);

router.patch('/:taskId', updateTask);
router.delete('/:taskId', deleteTask);

module.exports = router;

