const Workspace = require('../models/Workspace');
const Task = require('../models/Task');
const { normalizeInviteCode, isValidInviteCode } = require('../utils/inviteCode');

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
    const { name, color, category, inviteCode } = req.body || {};
    const trimmedName = String(name || '').trim();

    if (trimmedName.length < 2) {
      return res.status(400).json({ message: 'Workspace name must be at least 2 characters' });
    }

    // The client may propose the code it already showed the user; it is kept
    // only when well-formed and unused.
    const proposed = normalizeInviteCode(inviteCode);
    const code = await Workspace.createUniqueInviteCode(
      trimmedName,
      isValidInviteCode(proposed) ? proposed : undefined
    );

    const workspace = await Workspace.create({
      inviteCode: code,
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

    if (!normalizeInviteCode(inviteCode)) {
      return res.status(400).json({ message: 'Invite code is required' });
    }

    const found = await Workspace.findByInviteCode(inviteCode);
    if (!found) {
      return res.status(404).json({ message: 'Invalid or expired invite code' });
    }

    const workspace = await Workspace.findByIdAndUpdate(
      found._id,
      { $addToSet: { members: req.user._id } },
      { new: true }
    );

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

    req.workspace.inviteCode = await Workspace.createUniqueInviteCode(req.workspace.name);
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

/**
 * GET /api/workspaces/invite/:code
 * Previews the workspace an invite code points to, so the user can confirm
 * before joining. Returns only what an invitee needs to recognise it.
 */
const previewInvite = async (req, res, next) => {
  try {
    const workspace = await Workspace.findByInviteCode(req.params.code);
    if (!workspace) {
      return res.status(404).json({ message: 'No workspace matches that code' });
    }

    await workspace.populate([
      { path: 'owner', select: 'name' },
      { path: 'members', select: 'name' },
    ]);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const postedToday = await Task.distinct('createdBy', {
      workspace: workspace._id,
      createdAt: { $gte: startOfToday },
    });

    return res.status(200).json({
      workspace: {
        _id: workspace._id,
        name: workspace.name,
        color: workspace.color,
        category: workspace.category,
        inviteCode: workspace.inviteCode,
        owner: { _id: workspace.owner._id, name: workspace.owner.name },
        memberCount: workspace.members.length,
        members: workspace.members.slice(0, 8).map((m) => ({ _id: m._id, name: m.name })),
        postedToday: postedToday.length,
        alreadyMember: workspace.members.some((m) => m._id.equals(req.user._id)),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  previewInvite,
  getMyWorkspaces,
  createWorkspace,
  joinWorkspace,
  getWorkspaceById,
  regenerateInviteCode,
  leaveWorkspace,
};

