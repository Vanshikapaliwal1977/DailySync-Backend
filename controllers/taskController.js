const mongoose = require('mongoose');
const Task = require('../models/Task');
const Workspace = require('../models/Workspace');
const { getPresence } = require('../utils/presence');

const { PRIORITIES, STATUSES, getDefaultDueDate } = Task;

const parseDueDate = (value) => {
  if (value === undefined || value === null || value === '') {
    return getDefaultDueDate();
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
};

/**
 * GET /api/workspaces/:workspaceId/tasks
 * Lists all tasks in the workspace, populated with creator details, along with
 * who is online. The app polls this, so both stay fresh with one request.
 */
const getWorkspaceTasks = async (req, res, next) => {
  try {
    const [tasks, presence] = await Promise.all([
      Task.find({ workspace: req.workspace._id })
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 }),
      getPresence(req.workspace.members, req.user._id),
    ]);

    return res.status(200).json({ tasks, presence });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/workspaces/:workspaceId/tasks
 * Creates a task owned by the authenticated user inside the workspace.
 */
const createWorkspaceTask = async (req, res, next) => {
  try {
    const { title, description, priority, dueDate, status, tag } = req.body || {};

    const trimmedTitle = String(title || '').trim();
    if (!trimmedTitle) {
      return res.status(400).json({ message: 'Task title is required' });
    }

    const resolvedPriority = priority || 'Medium';
    if (!PRIORITIES.includes(resolvedPriority)) {
      return res.status(400).json({ message: 'Priority must be High, Medium, or Low' });
    }

    const resolvedStatus = status || 'Pending';
    if (!STATUSES.includes(resolvedStatus)) {
      return res.status(400).json({ message: 'Status must be Pending, In Progress, or Done' });
    }

    const resolvedDueDate = parseDueDate(dueDate);
    if (!resolvedDueDate) {
      return res.status(400).json({ message: 'Invalid due date' });
    }

    const resolvedTag =
      tag && tag.name && String(tag.name).trim()
        ? {
            name: String(tag.name).trim().slice(0, 24),
            color: tag.color ? String(tag.color).trim() : '#5B6B7C',
          }
        : { name: '', color: '' };

    const task = await Task.create({
      workspace: req.workspace._id,
      createdBy: req.user._id,
      title: trimmedTitle,
      description: description !== undefined ? String(description).trim() : '',
      priority: resolvedPriority,
      dueDate: resolvedDueDate,
      status: resolvedStatus,
      tag: resolvedTag,
    });

    const populated = await Task.findById(task._id).populate('createdBy', 'name email');
    return res.status(201).json({ task: populated });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstMessage = Object.values(error.errors)[0]?.message || 'Invalid task data';
      return res.status(400).json({ message: firstMessage });
    }
    return next(error);
  }
};

/**
 * PATCH /api/tasks/:taskId
 * Updates a task. Only the task creator (who is still a workspace member) may edit it.
 */
const updateTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({ message: 'Invalid task ID' });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const workspace = await Workspace.findById(task.workspace);
    if (!workspace || !workspace.members.some((id) => id.equals(req.user._id))) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (!task.createdBy.equals(req.user._id)) {
      return res.status(403).json({ message: 'You can only edit your own tasks' });
    }

    const { title, description, priority, dueDate, status, tag } = req.body || {};

    if (title !== undefined) {
      const trimmedTitle = String(title).trim();
      if (!trimmedTitle) {
        return res.status(400).json({ message: 'Task title cannot be empty' });
      }
      task.title = trimmedTitle;
    }

    if (description !== undefined) {
      task.description = String(description).trim();
    }

    if (priority !== undefined) {
      if (!PRIORITIES.includes(priority)) {
        return res.status(400).json({ message: 'Priority must be High, Medium, or Low' });
      }
      task.priority = priority;
    }

    if (status !== undefined) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Status must be Pending, In Progress, or Done' });
      }
      task.status = status;
    }

    if (dueDate !== undefined) {
      const parsedDueDate = parseDueDate(dueDate);
      if (!parsedDueDate) {
        return res.status(400).json({ message: 'Invalid due date' });
      }
      task.dueDate = parsedDueDate;
    }

    if (tag !== undefined) {
      task.tag =
        tag && tag.name && String(tag.name).trim()
          ? {
              name: String(tag.name).trim().slice(0, 24),
              color: tag.color ? String(tag.color).trim() : '#5B6B7C',
            }
          : { name: '', color: '' };
    }

    await task.save();

    const populated = await Task.findById(task._id).populate('createdBy', 'name email');
    return res.status(200).json({ task: populated });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstMessage = Object.values(error.errors)[0]?.message || 'Invalid task data';
      return res.status(400).json({ message: firstMessage });
    }
    return next(error);
  }
};

/**
 * DELETE /api/tasks/:taskId
 * Deletes a task. Only the task creator (who is still a workspace member) may delete it.
 */
const deleteTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({ message: 'Invalid task ID' });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const workspace = await Workspace.findById(task.workspace);
    if (!workspace || !workspace.members.some((id) => id.equals(req.user._id))) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (!task.createdBy.equals(req.user._id)) {
      return res.status(403).json({ message: 'You can only delete your own tasks' });
    }

    await task.deleteOne();
    return res.status(200).json({ message: 'Task deleted', taskId });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getWorkspaceTasks,
  createWorkspaceTask,
  updateTask,
  deleteTask,
};
