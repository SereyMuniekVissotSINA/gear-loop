const path = require('node:path');

// Pinned mongod binary shared by `npm run db:start` and the integration tests.
module.exports = {
  version: '8.2.6',
  downloadDir: path.join(__dirname, '..', '.cache', 'mongodb')
};
