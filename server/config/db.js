const mongoose = require('mongoose');

function configError(message) {
  const error = new Error(message);
  error.code = 'DB_CONFIG';
  return error;
}

async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) throw configError('Set MONGODB_URI in your environment or .env file.');
  if (/<(?:db_)?(?:password|username)>|YOUR_ATLAS_CONNECTION_STRING/i.test(uri)) {
    throw configError('Replace the placeholder username/password in MONGODB_URI with your Atlas database-user credentials.');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
