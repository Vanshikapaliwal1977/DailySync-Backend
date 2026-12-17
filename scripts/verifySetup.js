require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');

/**
 * Verifies that required environment variables are set and MongoDB Atlas is reachable.
 * Does not create any hardcoded users.
 */
const verifySetup = async () => {
  const requiredVars = ['MONGODB_URI', 'JWT_SECRET'];
  const missing = requiredVars.filter((name) => {
    const val = process.env[name];
    return !val || val.includes('<username>') || val.includes('replace_with');
  });

  if (missing.length > 0) {
    throw new Error(
      `Please configure the following variables in backend/.env: ${missing.join(', ')}`
    );
  }

  await connectDB();
  console.log('Environment and MongoDB connection verified successfully.');
  await mongoose.connection.close();
};

verifySetup().catch(async (error) => {
  console.error('Setup check failed:', error.message);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  process.exit(1);
});

