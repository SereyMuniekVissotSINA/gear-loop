// Adds demo users, items and requests for a class demo. Run: npm run seed
// Safe to re-run: it only removes the demo accounts it created and their data.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Item = require('../models/Item');
const BorrowRequest = require('../models/BorrowRequest');
const { startOfTodayUTC, DAY_MS } = require('../utils/dates');

const PASSWORD = 'GearLoop123';
const day = (offset) => new Date(startOfTodayUTC().getTime() + offset * DAY_MS);

const USERS = [
  { key: 'jordan', name: 'Jordan Miles', email: 'jordan@demo.edu', residence: 'Wiest Hall' },
  { key: 'priya', name: 'Priya Shah', email: 'priya@demo.edu', residence: 'Agnew Hall' },
  { key: 'sam', name: 'Sam Torres', email: 'sam@demo.edu', residence: 'McMindes Hall' },
  { key: 'casey', name: 'Casey Dunn', email: 'casey@demo.edu', residence: 'Victor Hall' }
];

const ITEMS = [
  { key: 'tent', owner: 'jordan', name: 'Camping tent (4-person)', category: 'outdoors', condition: 'good', maxLoanDays: 7, pickupSpot: 'Wiest Hall lobby', description: 'Includes poles, stakes and rain fly. Please dry it before returning.' },
  { key: 'calc', owner: 'priya', name: 'TI-84 Plus calculator', category: 'electronics', condition: 'like_new', maxLoanDays: 3, pickupSpot: 'Agnew Hall front desk', description: 'Fresh batteries. Exam mode friendly.' },
  { key: 'projector', owner: 'sam', name: 'Portable projector', category: 'electronics', condition: 'good', maxLoanDays: 4, pickupSpot: 'McMindes Hall lobby', description: 'HDMI cable and remote included. Great for club movie nights.' },
  { key: 'drill', owner: 'jordan', name: 'Cordless drill set', category: 'tools', condition: 'fair', maxLoanDays: 2, pickupSpot: 'Wiest Hall lobby', description: 'Drill, charger and a basic bit set.' },
  { key: 'gown', owner: 'casey', name: 'Graduation gown', category: 'clothing', condition: 'good', maxLoanDays: 5, pickupSpot: 'Victor Hall', description: 'Size M, black. Cap not included.' },
  { key: 'catan', owner: 'sam', name: 'Board game: Catan', category: 'games', condition: 'good', maxLoanDays: 7, pickupSpot: 'McMindes Hall lobby', description: 'All pieces counted and bagged.' }
];

async function run() {
  await connectDB();
  const emails = USERS.map((u) => u.email);
  const old = await User.find({ email: { $in: emails } }).select('_id');
  const oldIds = old.map((u) => u._id);
  await BorrowRequest.deleteMany({ $or: [{ ownerId: { $in: oldIds } }, { borrowerId: { $in: oldIds } }] });
  await Item.deleteMany({ ownerId: { $in: oldIds } });
  await User.deleteMany({ _id: { $in: oldIds } });

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const users = {};
  for (const { key, ...data } of USERS) users[key] = await User.create({ ...data, passwordHash });

  const items = {};
  for (const { key, owner, ...data } of ITEMS) items[key] = await Item.create({ ...data, ownerId: users[owner]._id });

  const req = (item, borrower, start, end, status, message = '') => ({
    itemId: items[item]._id, ownerId: items[item].ownerId, borrowerId: users[borrower]._id,
    startDate: day(start), endDate: day(end), status, message
  });
  await BorrowRequest.create([
    req('calc', 'jordan', -1, 2, 'picked_up', 'Need it for my stats exam.'),
    req('drill', 'priya', -6, -4, 'picked_up', 'Putting up shelves.'),
    req('projector', 'casey', 3, 5, 'pending', 'Film club screening on Friday.'),
    req('tent', 'casey', 10, 14, 'pending', 'Weekend camping trip.'),
    req('catan', 'jordan', -20, -15, 'returned', 'Game night!')
  ]);

  console.log(`Seeded ${USERS.length} users, ${ITEMS.length} items and 5 requests.`);
  console.log(`Log in as any of: ${emails.join(', ')}  (password: ${PASSWORD})`);
  await disconnectDB();
}

run().catch(async (error) => {
  console.error('Seeding failed:', error.message);
  await disconnectDB();
  process.exitCode = 1;
});
