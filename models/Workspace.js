const crypto = require('crypto');
const mongoose = require('mongoose');

const generateInviteCode = () => crypto.randomBytes(6).toString('hex');

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Workspace name is required'],
      trim: true,
      minlength: [2, 'Workspace name must be at least 2 characters'],
      maxlength: [60, 'Workspace name must be at most 60 characters'],
    },
    color: {
      type: String,
      trim: true,
      default: '#5A8F76',
    },
    category: {
      type: String,
      trim: true,
      default: 'Design',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    inviteCode: {
      type: String,
      unique: true,
      index: true,
      default: generateInviteCode,
    },
  },
  {
    timestamps: true,
  }
);

workspaceSchema.statics.generateInviteCode = generateInviteCode;

module.exports = mongoose.model('Workspace', workspaceSchema);

