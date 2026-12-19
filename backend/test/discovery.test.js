const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const app = require('../src/app');
const Auction = require('../src/models/Auction');
const User = require('../src/models/User');
const { generateAccessToken } = require('../src/utils/jwt');

const dbName = 'auction_test_' + randomUUID().replaceAll('-', '');
let server, alice, bob, camera, lens;

before(async () => {
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', {
    dbName, serverSelectionTimeoutMS: 4000,
  });
  server = app.listen(0, '127.0.0.1');
  [alice, bob] = await User.create(['Alice', 'Bob'].map(name => ({
    name, email: name + '@example.org', password_hash: 'unused',
  })));
  const times = { start_time: new Date(), end_time: new Date(Date.now() + 60000) };
  [camera, lens] = await Auction.create([
    { ...times, title: 'Camera', starting_price: 50, current_highest_bid: 200, status: 'live' },
    { ...times, title: 'Lens', starting_price: 100 },
  ]);
});

after(async () => {
  server?.close();
  if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function request(path, user, method = 'GET', status = 200) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/auctions' + path, {
    method, headers: user ? { Authorization: 'Bearer ' + generateAccessToken(user) } : {},
  });
  assert.equal(response.status, status);
  if (status === 200) return response.json();
}

test('price uses the winning bid or starting price before pagination', async () => {
  const page = await request('?sort=price_asc&limit=1&page=2');
  assert.equal(page.auctions[0].id, camera.id);
  assert.equal(page.pagination.total, 2);
  assert.deepEqual((await request('?maxPrice=100')).auctions.map(a => a.id), [lens.id]);
  assert.equal((await request('?sort=price_desc')).auctions[0].id, camera.id);
});

test('rejects invalid queries and anonymous access', async () => {
  for (const query of ['?sort=unknown', '?maxPrice=-1', '?maxPrice=NaN']) {
    await request(query, null, 'GET', 400);
  }
  await request('/watchlist', null, 'GET', 401);
  await request('/bad/watchlist', alice, 'PUT', 404);
  await request('/' + camera.id + '/watchlist', null, 'PUT', 401);
});

test('concurrent saves, filtering, account isolation and repeated removal', async () => {
  const path = '/' + camera.id + '/watchlist';
  const ids = async user => (await request('/watchlist?idsOnly=true', user)).ids;
  await Promise.all([1, 2].map(() => request(path, alice, 'PUT', 204)));
  assert.deepEqual(await ids(alice), [camera.id]);
  assert.deepEqual(await ids(bob), []);
  assert.equal((await request('/watchlist?status=live&search=cam&sort=price_asc', alice)).pagination.total, 1);
  assert.equal((await request('/watchlist?maxPrice=150', alice)).pagination.total, 0);
  await request(path, alice, 'DELETE', 204);
  await request(path, alice, 'DELETE', 204);
  assert.deepEqual(await ids(alice), []);
});

test('deleting a lot removes it from saved lists', async () => {
  await request('/' + lens.id + '/watchlist', bob, 'PUT', 204);
  await request('/' + lens.id, { id: alice.id, role: 'admin' }, 'DELETE', 204);
  assert.deepEqual((await request('/watchlist?idsOnly=true', bob)).ids, []);
});

test('at capacity a retry succeeds but a new lot is rejected', async () => {
  const ids = Array.from({ length: 200 }, () => new mongoose.Types.ObjectId());
  const user = await User.create({
    name: 'Carol', email: 'carol@example.org', password_hash: 'unused', watchlist: ids,
  });
  await request('/' + camera.id + '/watchlist', user, 'PUT', 409);
  await User.updateOne({ _id: user.id }, { $pull: { watchlist: ids[0] } });
  const path = '/' + camera.id + '/watchlist';
  await request(path, user, 'PUT', 204);
  await request(path, user, 'PUT', 204);
  assert.equal((await request('/watchlist?idsOnly=true', user)).ids.length, 200);
});
