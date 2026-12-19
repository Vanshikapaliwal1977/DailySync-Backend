const crypto = require('crypto');

// Codes are 3 letters + 3 digits (shown as "PIN-482"). Generated letters skip
// O and I so they are not confused with 0 and 1; any letters are accepted.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_PATTERN = /^[A-Z]{3}[0-9]{3}$/;

const randomLetter = () => LETTERS[crypto.randomInt(LETTERS.length)];

/**
 * Builds a 3-letter prefix from the workspace name: word initials first, then
 * the remaining letters, then random letters if the name is too short.
 */
const prefixFromName = (name = '') => {
  const cleaned = String(name)
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const pool = [];
  cleaned.forEach((word) => pool.push(word[0]));
  cleaned.forEach((word) => pool.push(...word.slice(1)));

  const letters = pool.filter((ch) => LETTERS.includes(ch));
  const prefix = letters.slice(0, 3);
  while (prefix.length < 3) prefix.push(randomLetter());
  return prefix.join('');
};

const generateInviteCode = (name) => {
  const digits = String(crypto.randomInt(1000)).padStart(3, '0');
  return `${prefixFromName(name)}${digits}`;
};

/**
 * Normalises user input ("nwl-730", " NWL 730 ") to the stored form ("NWL730").
 */
const normalizeInviteCode = (value) =>
  String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();

const isValidInviteCode = (value) => CODE_PATTERN.test(value);

module.exports = {
  generateInviteCode,
  normalizeInviteCode,
  isValidInviteCode,
};
