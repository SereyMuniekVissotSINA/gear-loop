// Generates demo data as MongoDB Extended JSON files for import with Compass or mongoimport:
//   data/import/users.json, items.json, requests.json
// Run: npm run data:generate   (dates are relative to the day you run it)
// Every account's password is: GearLoop123
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { ObjectId, EJSON } = require('mongoose').mongo.BSON;

const PASSWORD = 'GearLoop123';
const OUT_DIR = path.join(__dirname, '..', 'data', 'import');
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const day = (offset) => new Date(today.getTime() + offset * DAY);
// A time on a given day, for createdAt/updatedAt/pickedUpAt values.
const at = (offset, hour = 10) => new Date(day(offset).getTime() + hour * 60 * 60 * 1000);

const passwordHash = bcrypt.hashSync(PASSWORD, 10);

// ---------- users ----------
const USERS = [
  ['jordan', 'Jordan Miles', 'Wiest Hall'],
  ['priya', 'Priya Shah', 'Agnew Hall'],
  ['sam', 'Sam Torres', 'McMindes Hall'],
  ['casey', 'Casey Dunn', 'Victor Hall'],
  ['riley', 'Riley Park', 'Wiest Hall'],
  ['alex', 'Alex Reyes', 'Off campus'],
  ['mia', 'Mia Lopez', 'Victor Hall'],
  ['leo', 'Leo Kim', 'Agnew Hall'],
  ['nora', 'Nora Bennett', 'McMindes Hall'],
  ['omar', 'Omar Haddad', 'Off campus'],
];
const users = {};
USERS.forEach(([key, name, residence], i) => {
  const createdAt = at(-90 + i * 3, 9 + i);
  users[key] = {
    _id: new ObjectId(),
    name,
    email: `${key}@campus.edu`,
    passwordHash,
    residence,
    createdAt,
    updatedAt: createdAt,
  };
});

// ---------- items ----------
// [key, owner, name, category, condition, maxLoanDays, pickupSpot, description, isAvailable]
const ITEMS = [
  ['tent', 'jordan', 'Camping tent (4-person)', 'outdoors', 'good', 7, 'Wiest Hall lobby', 'Includes poles, stakes and rain fly. Please dry it before returning.', true],
  ['drill', 'jordan', 'Cordless drill set', 'tools', 'fair', 2, 'Wiest Hall lobby', 'Drill, charger and a basic bit set. Battery lasts about an hour.', true],
  ['sleepingbag', 'jordan', 'Sleeping bag (0°C rated)', 'outdoors', 'good', 7, 'Wiest Hall lobby', 'Mummy style, comes with a compression sack.', true],
  ['calc', 'priya', 'TI-84 Plus calculator', 'electronics', 'like_new', 3, 'Agnew Hall front desk', 'Fresh batteries. Exam-mode friendly.', true],
  ['ricecooker', 'priya', 'Rice cooker (6 cup)', 'kitchen', 'good', 5, 'Agnew Hall kitchen', 'Measuring cup and paddle included.', true],
  ['chemtext', 'priya', 'Organic Chemistry textbook (9th ed.)', 'books', 'fair', 14, 'Agnew Hall front desk', 'Some highlighting in chapters 1-6.', true],
  ['projector', 'sam', 'Portable projector', 'electronics', 'good', 4, 'McMindes Hall lobby', 'HDMI cable and remote included. Great for club movie nights.', true],
  ['catan', 'sam', 'Board game: Catan', 'games', 'good', 7, 'McMindes Hall lobby', 'All pieces counted and bagged.', true],
  ['speaker', 'sam', 'Bluetooth party speaker', 'electronics', 'like_new', 3, 'McMindes Hall lobby', 'Loud and waterproof. Charger included.', true],
  ['gown', 'casey', 'Graduation gown (size M)', 'clothing', 'good', 5, 'Victor Hall', 'Black gown, size M. Cap not included.', true],
  ['blazer', 'casey', 'Navy blazer (men\'s 40R)', 'clothing', 'like_new', 3, 'Victor Hall', 'Good for interviews and presentations.', true],
  ['soccer', 'casey', 'Soccer ball and cones', 'sports', 'worn', 3, 'Victor Hall', 'Size 5 ball, 8 training cones.', true],
  ['camera', 'riley', 'Canon DSLR camera', 'electronics', 'good', 3, 'Wiest Hall room 214', '18-55mm lens, 2 batteries, 64 GB card. Handle with care!', true],
  ['tripod', 'riley', 'Camera tripod', 'electronics', 'good', 5, 'Wiest Hall room 214', 'Extends to 160 cm, phone mount included.', true],
  ['ladder', 'alex', 'Step ladder (6 ft)', 'tools', 'good', 2, 'Off campus – arrange pickup', 'Aluminum, folds flat.', true],
  ['toolbox', 'alex', 'Basic toolbox', 'tools', 'good', 4, 'Off campus – arrange pickup', 'Hammer, screwdrivers, pliers, tape measure, level.', true],
  ['bike', 'alex', 'Mountain bike + helmet', 'sports', 'fair', 2, 'Off campus – arrange pickup', 'Medium frame. Lock included.', false],
  ['iron', 'mia', 'Steam iron and board', 'clothing', 'good', 2, 'Victor Hall laundry room', 'Full-size board.', true],
  ['airfryer', 'mia', 'Air fryer', 'kitchen', 'like_new', 4, 'Victor Hall kitchen', '4-quart basket, easy to clean.', true],
  ['switch', 'leo', 'Nintendo Switch + 2 controllers', 'games', 'good', 3, 'Agnew Hall lounge', 'Mario Kart and Smash installed.', true],
  ['monopoly', 'leo', 'Board game: Monopoly', 'games', 'worn', 7, 'Agnew Hall lounge', 'Box is taped but all pieces are there.', true],
  ['yoga', 'nora', 'Yoga mat and blocks', 'sports', 'good', 7, 'McMindes Hall lobby', 'Mat cleaned after every loan.', true],
  ['calcbook', 'nora', 'Calculus: Early Transcendentals', 'books', 'good', 14, 'McMindes Hall lobby', 'Stewart, 8th edition. Solutions manual included.', true],
  ['cooler', 'omar', 'Cooler (48 qt)', 'outdoors', 'good', 4, 'Off campus – arrange pickup', 'Keeps ice for 3 days.', true],
  ['hammock', 'omar', 'Hammock with straps', 'outdoors', 'like_new', 5, 'Off campus – arrange pickup', 'Two-person nylon hammock, tree-friendly straps.', true],
];
const items = {};
ITEMS.forEach(([key, owner, name, category, condition, maxLoanDays, pickupSpot, description, isAvailable], i) => {
  const createdAt = at(-60 + i * 2, 12);
  items[key] = {
    _id: new ObjectId(),
    ownerId: users[owner]._id,
    name,
    category,
    condition,
    description,
    photoIds: [],
    maxLoanDays,
    pickupSpot,
    isAvailable,
    createdAt,
    updatedAt: createdAt,
  };
});

// ---------- requests ----------
// [item, borrower, startOffset, endOffset, status, message]
// Active loans (approved / picked_up) never overlap on the same item.
const REQUESTS = [
  // On loan now
  ['calc', 'jordan', -1, 1, 'picked_up', 'Need it for my stats exam.'],
  ['camera', 'mia', -2, 0, 'picked_up', 'Photography class assignment.'],
  ['switch', 'omar', 0, 2, 'picked_up', 'Tournament night on my floor!'],
  // Overdue (end date passed, not returned)
  ['drill', 'priya', -6, -5, 'picked_up', 'Putting up shelves.'],
  ['ladder', 'nora', -4, -3, 'picked_up', 'Hanging string lights for an event.'],
  // Approved, waiting for pickup
  ['projector', 'leo', 2, 4, 'approved', 'Club movie screening on Friday.'],
  ['tent', 'riley', 5, 9, 'approved', 'Weekend camping at the state park.'],
  // Pending (show up as incoming requests)
  ['projector', 'casey', 3, 5, 'pending', 'Film club screening.'],
  ['tent', 'casey', 12, 15, 'pending', 'Weekend camping trip.'],
  ['gown', 'nora', 8, 10, 'pending', 'Need it for the December ceremony.'],
  ['airfryer', 'sam', 1, 3, 'pending', ''],
  ['speaker', 'alex', 4, 5, 'pending', 'Birthday party, will keep it dry.'],
  ['hammock', 'priya', 6, 9, 'pending', 'Studying outside if the weather holds.'],
  // Declined (auto-declined overlap with the approved tent loan, and a manual decline)
  ['tent', 'mia', 6, 8, 'declined', 'Hiking with friends.'],
  ['bike', 'jordan', -10, -9, 'declined', 'Ride to the lake.'],
  // Returned (history)
  ['catan', 'jordan', -20, -15, 'returned', 'Game night!'],
  ['ricecooker', 'leo', -14, -10, 'returned', 'Cooking for a potluck.'],
  ['blazer', 'omar', -25, -23, 'returned', 'Career fair.'],
  ['yoga', 'casey', -18, -12, 'returned', ''],
  ['chemtext', 'sam', -40, -27, 'returned', 'Midterm prep.'],
];
const requests = REQUESTS.map(([itemKey, borrower, start, end, status, message]) => {
  const item = items[itemKey];
  if (item.ownerId.equals(users[borrower]._id)) throw new Error(`${borrower} cannot borrow own ${itemKey}`);
  const createdAt = at(Math.min(start, 0) - 3, 15);
  const doc = {
    _id: new ObjectId(),
    itemId: item._id,
    ownerId: item.ownerId,
    borrowerId: users[borrower]._id,
    startDate: day(start),
    endDate: day(end),
    message,
    status,
    createdAt,
    updatedAt: createdAt,
  };
  if (status === 'picked_up' || status === 'returned') doc.pickedUpAt = at(start, 11);
  if (status === 'returned') doc.returnedAt = at(end, 17);
  if (status !== 'pending') doc.updatedAt = doc.returnedAt ?? doc.pickedUpAt ?? at(Math.min(start, 0) - 1, 9);
  return doc;
});

// Sanity check: no two active loans overlap on the same item.
const active = requests.filter((r) => ['approved', 'picked_up'].includes(r.status));
for (const a of active) {
  for (const b of active) {
    if (a !== b && a.itemId.equals(b.itemId) && a.startDate <= b.endDate && b.startDate <= a.endDate) {
      throw new Error('Overlapping active loans in demo data');
    }
  }
}

// ---------- write ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
const write = (name, docs) => {
  // Relaxed Extended JSON: {"$oid": ...} and {"$date": ...} so Compass/mongoimport keep the types.
  fs.writeFileSync(path.join(OUT_DIR, name), EJSON.stringify(docs, null, 2, { relaxed: true }) + '\n');
  console.log(`  ${name.padEnd(14)} ${docs.length} documents`);
};
console.log(`Writing to ${OUT_DIR}`);
write('users.json', Object.values(users));
write('items.json', Object.values(items));
write('requests.json', requests);
console.log(`Password for every account: ${PASSWORD}`);
