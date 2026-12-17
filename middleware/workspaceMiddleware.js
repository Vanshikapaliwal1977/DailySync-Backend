const mongoose = require('mongoose');
const Workspace = require('../models/Workspace');

/**
 * Ensures the workspace exists and the authenticated user is one of its members.
 */
const requireWorkspaceMember = async (req, res, next) => {
  try {
    const workspaceId = req.params.workspaceId || req.params.id;
    if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
      return res.status(400).json({ message: 'Invalid workspace ID' });
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({ message: 'Workspace not found' });
    }

    const isMember = workspace.members.some((memberId) => memberId.equals(req.user._id));
    if (!isMember) {
      return res.status(403).json({ message: 'Access denied: you are not a member of this workspace' });
    }

    req.workspace = workspace;
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  requireWorkspaceMember,
};

