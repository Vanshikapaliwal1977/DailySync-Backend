const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { requireWorkspaceMember } = require('../middleware/workspaceMiddleware');
const {
  getMyWorkspaces,
  createWorkspace,
  joinWorkspace,
  getWorkspaceById,
  regenerateInviteCode,
  leaveWorkspace,
  previewInvite,
} = require('../controllers/workspaceController');
const {
  getWorkspaceTasks,
  createWorkspaceTask,
} = require('../controllers/taskController');

const router = express.Router();

router.use(protect);

router.get('/', getMyWorkspaces);
router.post('/', createWorkspace);
router.post('/join', joinWorkspace);
router.get('/invite/:code', previewInvite);

router.get('/:id', requireWorkspaceMember, getWorkspaceById);
router.post('/:id/regenerate-invite', requireWorkspaceMember, regenerateInviteCode);
router.post('/:id/leave', requireWorkspaceMember, leaveWorkspace);

router.get('/:workspaceId/tasks', requireWorkspaceMember, getWorkspaceTasks);
router.post('/:workspaceId/tasks', requireWorkspaceMember, createWorkspaceTask);

module.exports = router;

