const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../models/User");
const Product = require("../models/Product");

let mongod;

// Each test file gets its own throwaway database. CI points MONGO_URL at a
// MongoDB service container; on a laptop, an in-memory MongoDB is started.
exports.connect = async () => {
  if (process.env.MONGO_URL) {
    const dbName = `ecom-test-${process.pid}-${Date.now()}`;
    await mongoose.connect(`${process.env.MONGO_URL}/${dbName}`);
    return;
  }
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
};

exports.clear = async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
};

exports.close = async () => {
  if (process.env.MONGO_URL) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
};

exports.makeUser = (overrides = {}) =>
  User.create({
    name: "Test User",
    email: "user@example.com",
    password: "password123",
    photo: { id: "users/u1", secure_url: "https://example.com/u1.jpg" },
    ...overrides,
  });

exports.makeProduct = (addedBy, overrides = {}) =>
  Product.create({
    name: "Plain Tee",
    price: 499,
    description: "Cotton t-shirt",
    category: "shortsleeves",
    brand: "Acme",
    stock: 10,
    photos: [{ id: "Products/p1", secure_url: "https://example.com/p1.jpg" }],
    addedBy: addedBy._id,
    ...overrides,
  });

exports.bearer = async (user) => `Bearer ${await user.getJWTToken()}`;

// The app has no error-handling middleware yet, so a refused request
// comes back from Express's default handler (status 500, HTML body)
// rather than the 400/401/403 the controllers pass to next().
// These helpers check that the request was refused, whatever the code.
exports.expectRefused = (res) => {
  expect(res.status).toBeGreaterThanOrEqual(400);
  expect(res.body.success).not.toBe(true);
  expect(res.body.token).toBeUndefined();
};
