// Starts a real local mongod (no install needed) with data saved in .local-mongodb/.
const fs = require('node:fs');
const path = require('node:path');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const binary = require('../config/localMongo');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

async function run() {
  const port = Number(process.env.LOCAL_MONGODB_PORT || 27017);
  const dbPath = path.join(__dirname, '..', '.local-mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  const mongod = await MongoMemoryServer.create({
    binary,
    instance: { ip: '127.0.0.1', port, portGeneration: false, dbPath, storageEngine: 'wiredTiger' },
    spawn: { windowsHide: true }
  });
  console.log(`Local MongoDB running at mongodb://127.0.0.1:${port} (data in .local-mongodb/). Ctrl+C to stop.`);

  const shutdown = async () => {
    await mongod.stop({ doCleanup: false, force: false });
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

run().catch((error) => {
  console.error('Local MongoDB could not start:', error.message);
  process.exitCode = 1;
});
