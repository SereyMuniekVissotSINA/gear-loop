// Shared setup: a throwaway real mongod per test file, and API helpers.
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const binary = require('../config/localMongo');
const { connectDB, disconnectDB } = require('../config/db');

process.env.JWT_SECRET = 'test-secret';
const app = require('../app');

let mongod;

async function startDB() {
  mongod = await MongoMemoryServer.create({ binary, spawn: { windowsHide: true } });
  await connectDB(mongod.getUri('gearloop-test'));
}

async function stopDB() {
  await disconnectDB();
  await mongod.stop();
}

async function clearDB() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

let counter = 0;
async function registerUser(overrides = {}) {
  counter += 1;
  const res = await request(app).post('/api/auth/register').send({
    name: `Student ${counter}`,
    email: `student${counter}@test.edu`,
    password: 'Password123',
    residence: 'Wiest Hall',
    ...overrides
  });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token, user: res.body.user, auth: { Authorization: `Bearer ${res.body.token}` } };
}

async function createItem(owner, fields = {}) {
  const res = await request(app).post('/api/items').set(owner.auth).send({
    name: 'Camping tent', category: 'outdoors', condition: 'good', maxLoanDays: 7, pickupSpot: 'Lobby', ...fields
  });
  if (res.status !== 201) throw new Error(`create item failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

// YYYY-MM-DD for today + offset days (UTC calendar dates, matching the API).
function dateFromToday(offset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

module.exports = { app, request, startDB, stopDB, clearDB, registerUser, createItem, dateFromToday };
