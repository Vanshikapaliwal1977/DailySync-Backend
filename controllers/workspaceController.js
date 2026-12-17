const Workspace = require('../models/Workspace');

const populateWorkspace = (query) =>
  query
    .populate('owner', 'name email')
    .populate('members', 'name email');

/**
 * GET /api/workspaces
 * Returns all workspaces the authenticated user belongs to.
 */
const getMyWorkspaces = async (req, res, next) => {
  try {
    const workspaces = await populateWorkspace(
      Workspace.find({ members: req.user._id }).sort({ createdAt: 1 })
    );

    return res.status(200).json({ workspaces });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/workspaces
 * Creates a new workspace with the current user as owner and initial member.
 */
const createWorkspace = async (req, res, next) => {
  try {
    const { name, color, category } = req.body || {};
    const trimmedName = String(name || '').trim();

    if (trimmedName.length < 2) {
      return res.status(400).json({ message: 'Workspace name must be at least 2 characters' });
    }

    const workspace = await Workspace.create({
      name: trimmedName,
      color: color ? String(color).trim() : '#5A8F76',
      category: category ? String(category).trim() : 'Design',
      owner: req.user._id,
      members: [req.user._id],
    });

    const populated = await populateWorkspace(Workspace.findById(workspace._id));
    return res.status(201).json({ workspace: populated });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstMessage = Object.values(error.errors)[0]?.message || 'Invalid workspace data';
      return res.status(400).json({ message: firstMessage });
    }
    return next(error);
  }
};

/**
 * POST /api/workspaces/join
 * Adds the authenticated user to a workspace using its inviteCode.
 */
const joinWorkspace = async (req, res, next) => {
  try {
    const { inviteCode } = req.body || {};
    const normalizedCode = String(inviteCode || '').trim().toLowerCase();

    if (!normalizedCode) {
      return res.status(400).json({ message: 'Invite code is required' });
    }

    const workspace = await Workspace.findOneAndUpdate(
      { inviteCode: normalizedCode },
      { $addToSet: { members: req.user._id } },
      { new: true }
    );

    if (!workspace) {
      return res.status(404).json({ message: 'Invalid or expired invite code' });
    }

    const populated = await populateWorkspace(Workspace.findById(workspace._id));
    return res.status(200).json({ workspace: populated });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/workspaces/:id
 * Returns details for a single workspace (member-only).
 */
const getWorkspaceById = async (req, res, next) => {
  try {
    const workspace = await populateWorkspace(Workspace.findById(req.workspace._id));
    return res.status(200).json({ workspace });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/workspaces/:id/regenerate-invite
 * Rotates the workspace invite code (owner-only).
 */
const regenerateInviteCode = async (req, res, next) => {
  try {
    if (!req.workspace.owner.equals(req.user._id)) {
      return res.status(403).json({ message: 'Only the workspace owner can regenerate the invite code' });
    }

    req.workspace.inviteCode = Workspace.generateInviteCode();
    await req.workspace.save();

    const populated = await populateWorkspace(Workspace.findById(req.workspace._id));
    return res.status(200).json({ workspace: populated });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/workspaces/:id/leave
 * Removes the authenticated user from the workspace members list.
 */
const leaveWorkspace = async (req, res, next) => {
  try {
    if (req.workspace.owner.equals(req.user._id)) {
      return res.status(400).json({ message: 'Workspace owner cannot leave their own workspace' });
    }

    req.workspace.members = req.workspace.members.filter(
      (memberId) => !memberId.equals(req.user._id)
    );
    await req.workspace.save();

    return res.status(200).json({ message: 'Left workspace successfully' });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getMyWorkspaces,
  createWorkspace,
  joinWorkspace,
  getWorkspaceById,
  regenerateInviteCode,
  leaveWorkspace,
};

