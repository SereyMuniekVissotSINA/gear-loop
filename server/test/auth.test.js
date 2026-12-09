const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const { app, request, startDB, stopDB, clearDB, registerUser } = require('./helpers');

describe('Auth API', () => {
  before(startDB);
  after(stopDB);
  beforeEach(clearDB);

  it('registers a campus user, returns a JWT, and stores only a password hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Casey Dunn', email: 'Casey@Uni.EDU', password: 'Password123', residence: 'Victor Hall'
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'casey@uni.edu');
    assert.equal(res.body.user.passwordHash, undefined, 'hash must never be sent to the client');

    const stored = await User.findOne({ email: 'casey@uni.edu' }).select('+passwordHash');
    assert.notEqual(stored.passwordHash, 'Password123');
    assert.match(stored.passwordHash, /^\$2[aby]\$/, 'stored as a bcrypt hash');
  });

  it('rejects a non-.edu email with 400 and a field message', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Casey', email: 'casey@gmail.com', password: 'Password123'
    });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.error.details, [{ field: 'email', message: 'Use your campus (.edu) email address' }]);
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser({ email: 'dup@test.edu' });
    const res = await request(app).post('/api/auth/register').send({ name: 'Other', email: 'dup@test.edu', password: 'Password123' });
    assert.equal(res.status, 409);
  });

  it('logs in with the right password and refuses the wrong one', async () => {
    await registerUser({ email: 'login@test.edu' });
    const ok = await request(app).post('/api/auth/login').send({ email: 'login@test.edu', password: 'Password123' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);

    const bad = await request(app).post('/api/auth/login').send({ email: 'login@test.edu', password: 'wrong-pass1' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.message, 'Incorrect email or password.');
  });

  it('protects routes: 401 without a token or with a bad token', async () => {
    assert.equal((await request(app).get('/api/items')).status, 401);
    assert.equal((await request(app).get('/api/dashboard').set('Authorization', 'Bearer not-a-jwt')).status, 401);
  });
});
