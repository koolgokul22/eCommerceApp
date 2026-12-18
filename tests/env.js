// Settings the app reads from .env, fixed for tests.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.JWT_EXPIRY = "1h";
process.env.COOKIE_EXPIRY = "1";
