const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Item = require('../models/Item');
const Photo = require('../models/Photo');
const { app, request, startDB, stopDB, clearDB, registerUser, createItem } = require('./helpers');

// Smallest valid PNG (1x1 pixel).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

describe('Items API', () => {
  let owner;
  let other;

  before(startDB);
  after(stopDB);
  beforeEach(async () => {
    await clearDB();
    owner = await registerUser();
    other = await registerUser();
  });

  it('creates an item (201) and saves it in MongoDB', async () => {
    const res = await request(app).post('/api/items').set(owner.auth).send({
      name: 'TI-84 Plus calculator', category: 'electronics', condition: 'like_new', maxLoanDays: 3, pickupSpot: 'Agnew Hall'
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.name, 'TI-84 Plus calculator');
    assert.equal(res.body.ownerId._id, owner.user._id);
    assert.equal(res.body.isAvailable, true);
    assert.match(res.headers.location, /^\/api\/items\/[a-f0-9]{24}$/);

    const saved = await Item.findById(res.body._id);
    assert.equal(saved.maxLoanDays, 3);
  });

  it('uploads several photos, serves them publicly, and puts the cover first', async () => {
    const res = await request(app).post('/api/items').set(owner.auth)
      .field('name', 'Projector').field('category', 'electronics').field('maxLoanDays', '4').field('isAvailable', 'true')
      .attach('photos', PNG, { filename: 'a.png', contentType: 'image/png' })
      .attach('photos', PNG, { filename: 'b.png', contentType: 'image/png' });
    assert.equal(res.status, 201);
    assert.equal(res.body.photos.length, 2);
    assert.equal(res.body.photoUrl, res.body.photos[0].url, 'cover is the first photo');
    assert.equal(res.body.data, undefined, 'raw photo bytes are not sent in JSON');
    assert.equal(await Photo.countDocuments({ itemId: res.body._id }), 2);

    const photo = await request(app).get(res.body.photos[1].url); // no auth header, like an <img>
    assert.equal(photo.status, 200);
    assert.equal(photo.headers['content-type'], 'image/png');

    const other = await createItem(owner);
    const wrongItem = await request(app).get(`/api/items/${other._id}/photos/${res.body.photos[0]._id}`);
    assert.equal(wrongItem.status, 404, 'a photo is only served under its own item');
  });

  it('edits photos: add, remove and choose a new cover', async () => {
    const created = (await request(app).post('/api/items').set(owner.auth)
      .field('name', 'Tent').field('category', 'outdoors').field('maxLoanDays', '5')
      .attach('photos', PNG, { filename: 'a.png', contentType: 'image/png' })
      .attach('photos', PNG, { filename: 'b.png', contentType: 'image/png' })).body;
    const [first, second] = created.photos;

    const res = await request(app).put(`/api/items/${created._id}`).set(owner.auth)
      .field('name', 'Tent').field('category', 'outdoors').field('maxLoanDays', '5')
      .field('removePhotoIds', first._id).field('coverPhotoId', second._id)
      .attach('photos', PNG, { filename: 'c.png', contentType: 'image/png' });
    assert.equal(res.status, 200);
    assert.equal(res.body.photos.length, 2);
    assert.equal(res.body.photos[0]._id, second._id, 'chosen cover moved to the front');
    assert.equal(await Photo.exists({ _id: first._id }), null, 'removed photo deleted from MongoDB');

    const newCover = await request(app).patch(`/api/items/${created._id}`).set(owner.auth)
      .field('coverNewIndex', '0')
      .attach('photos', PNG, { filename: 'd.png', contentType: 'image/png' });
    assert.equal(newCover.status, 200);
    assert.equal(newCover.body.photos.length, 3);
    assert.notEqual(newCover.body.photos[0]._id, second._id, 'newly uploaded photo became the cover');
  });

  it('rejects more than 5 photos and files that are not really images', async () => {
    let req = request(app).post('/api/items').set(owner.auth)
      .field('name', 'Camera').field('category', 'electronics').field('maxLoanDays', '3');
    for (let i = 0; i < 6; i += 1) req = req.attach('photos', PNG, { filename: `p${i}.png`, contentType: 'image/png' });
    const tooMany = await req;
    assert.equal(tooMany.status, 400);
    assert.equal(tooMany.body.error.details[0].field, 'photos');

    const fake = await request(app).post('/api/items').set(owner.auth)
      .field('name', 'Camera').field('category', 'electronics').field('maxLoanDays', '3')
      .attach('photos', Buffer.from('definitely not an image'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(fake.status, 400);
    assert.match(fake.body.error.message, /not a valid JPEG, PNG or WebP image/);
    assert.equal(await Item.countDocuments(), 0);
    assert.equal(await Photo.countDocuments(), 0, 'nothing stored after a rejected upload');
  });

  it('deleting an item also deletes its photos', async () => {
    const created = (await request(app).post('/api/items').set(owner.auth)
      .field('name', 'Drill').field('category', 'tools').field('maxLoanDays', '2')
      .attach('photos', PNG, { filename: 'a.png', contentType: 'image/png' })).body;
    assert.equal((await request(app).delete(`/api/items/${created._id}`).set(owner.auth)).status, 204);
    assert.equal(await Photo.countDocuments(), 0);
  });

  it('rejects invalid item data with 400 and per-field messages', async () => {
    const res = await request(app).post('/api/items').set(owner.auth).send({ name: '', category: 'spaceships', maxLoanDays: 99 });
    assert.equal(res.status, 400);
    const fields = res.body.error.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['category', 'maxLoanDays', 'name']);
    assert.equal(await Item.countDocuments(), 0, 'nothing saved');
  });

  it('returns 404 for an item that does not exist, and 400 for a malformed id', async () => {
    const missing = await request(app).get('/api/items/64b000000000000000000000').set(owner.auth);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.message, 'Item not found.');

    const malformed = await request(app).get('/api/items/not-an-id').set(owner.auth);
    assert.equal(malformed.status, 400);
  });

  it('lets only the owner update or delete an item', async () => {
    const item = await createItem(owner);

    const forbidden = await request(app).patch(`/api/items/${item._id}`).set(other.auth).send({ isAvailable: false });
    assert.equal(forbidden.status, 403);

    const updated = await request(app).put(`/api/items/${item._id}`).set(owner.auth).send({
      name: 'Camping tent (2-person)', category: 'outdoors', maxLoanDays: 5, isAvailable: false
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.name, 'Camping tent (2-person)');
    assert.equal(updated.body.isAvailable, false);

    assert.equal((await request(app).delete(`/api/items/${item._id}`).set(other.auth)).status, 403);
    assert.equal((await request(app).delete(`/api/items/${item._id}`).set(owner.auth)).status, 204);
    assert.equal((await request(app).get(`/api/items/${item._id}`).set(owner.auth)).status, 404);
  });

  it('searches, filters by category, sorts by name and hides unavailable items', async () => {
    await createItem(owner, { name: 'Zebra tent', category: 'outdoors' });
    await createItem(owner, { name: 'Alpine tent', category: 'outdoors', description: 'lightweight' });
    await createItem(owner, { name: 'Tent pegs', category: 'tools' });
    await createItem(owner, { name: 'Hidden tent', category: 'outdoors', isAvailable: false });
    await createItem(owner, { name: 'Drill', category: 'tools' });

    const res = await request(app).get('/api/items').query({ q: 'tent', category: 'outdoors', sort: 'name' }).set(other.auth);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items.map((i) => i.name), ['Alpine tent', 'Zebra tent']);
    assert.equal(res.body.total, 2);

    const bad = await request(app).get('/api/items').query({ availableOn: '2026-02-31' }).set(other.auth);
    assert.equal(bad.status, 400);
  });
});
