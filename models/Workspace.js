const mongoose = require('mongoose');
const { generateInviteCode, normalizeInviteCode } = require('../utils/inviteCode');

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
    },
  },
  {
    timestamps: true,
  }
);

/**
 * Returns an invite code that no other workspace uses. Older workspaces may
 * still hold 12-character hex codes; those keep working.
 */
workspaceSchema.statics.createUniqueInviteCode = async function createUniqueInviteCode(
  name,
  preferred
) {
  const candidates = [];
  if (preferred) candidates.push(preferred);
  for (let i = 0; i < 12; i += 1) candidates.push(generateInviteCode(name));
  // After a few name-based attempts, fall back to fully random prefixes.
  for (let i = 0; i < 12; i += 1) candidates.push(generateInviteCode(''));

  for (const code of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const taken = await this.exists({ inviteCode: code });
    if (!taken) return code;
  }
  throw new Error('Could not generate a unique invite code');
};

workspaceSchema.statics.findByInviteCode = function findByInviteCode(rawCode) {
  const code = normalizeInviteCode(rawCode);
  if (!code) return null;
  // Legacy codes were stored lowercase hex.
  return this.findOne({ inviteCode: { $in: [code, code.toLowerCase()] } });
};

workspaceSchema.pre('validate', async function ensureInviteCode() {
  if (!this.inviteCode) {
    this.inviteCode = await this.constructor.createUniqueInviteCode(this.name);
  }
});

module.exports = mongoose.model('Workspace', workspaceSchema);

