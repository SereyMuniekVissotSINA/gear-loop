require('dotenv').config({ quiet: true });
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');

async function start() {
  if (!process.env.JWT_SECRET) {
    throw Object.assign(new Error('Set JWT_SECRET in your environment or .env file.'), { code: 'CONFIG' });
  }
  await connectDB();
  // Hosts such as Render assign the port through the PORT environment variable.
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => console.log(`GearLoop API listening on port ${port}`));

  const shutdown = () => server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((error) => {
  // Print a safe message only: never the connection string or raw driver output.
  const hint = ['CONFIG', 'DB_CONFIG'].includes(error.code) ? error.message
    : error.code === 8000 || error.code === 18 ? 'MongoDB authentication failed. Check the database user and password in MONGODB_URI.'
      : error.name === 'MongoParseError' ? 'MONGODB_URI is not a valid connection string.'
        : error.code === 'ENOTFOUND' ? 'MongoDB host not found. Check the cluster address in MONGODB_URI (copy it again from Atlas > Connect).'
        : error.name === 'MongooseServerSelectionError' ? 'Could not reach MongoDB. For Atlas, add your IP under Network Access; for local, run npm run db:start.'
        : `Could not start: ${error.name}. Check MONGODB_URI and that the database is reachable.`;
  console.error(hint);
  process.exit(1);
});
