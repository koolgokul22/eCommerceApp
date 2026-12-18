const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { connect, clear, close, makeUser, expectRefused } = require("./helpers");

process.env.FORGOT_PASSWORD_TOKEN_EXPIRY_DURATION = "10"; // minutes

beforeAll(connect);
afterEach(clear);
afterAll(close);

// Gives the user a reset token the way POST /forgotpassword does,
// and returns the plain token that would go in the emailed link.
const startReset = async (user) => {
  const token = await user.getForgotPasswordToken();
  await user.save({ validateBeforeSave: false });
  return token;
};

const reset = (token, password, confirmPassword = password) =>
  request(app).post(`/api/v1/password/reset/${token}`).send({ password, confirmPassword });

const canLogIn = async (password) =>
  (await request(app).post("/api/v1/login").send({ email: "user@example.com", password }))
    .status === 200;

describe("POST /api/v1/password/reset/:token", () => {
  it("sets the new password for the user the token belongs to and logs them in", async () => {
    const user = await makeUser();
    const token = await startReset(user);

    const res = await reset(token, "new-password-1");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(await canLogIn("new-password-1")).toBe(true);
    expect(await canLogIn("password123")).toBe(false);

    const saved = await User.findById(user._id);
    expect(saved.forgotPasswordToken).toBeUndefined();
    expect(saved.forgotPasswordExpiry).toBeUndefined();
  });

  it("refuses a token that was never issued", async () => {
    const user = await makeUser();
    await startReset(user); // a real reset is pending, but with a different token

    expectRefused(await reset("not-the-token", "new-password-1"));
    expect(await canLogIn("password123")).toBe(true);
  });

  it("only resets the user whose token it is", async () => {
    const asha = await makeUser({ name: "Asha", email: "asha@example.com" });
    const ravi = await makeUser();
    await startReset(asha);
    const raviToken = await startReset(ravi);

    expect((await reset(raviToken, "new-password-1")).status).toBe(200);

    const ashaLogin = await request(app)
      .post("/api/v1/login")
      .send({ email: "asha@example.com", password: "password123" });
    expect(ashaLogin.status).toBe(200);
    expect(await canLogIn("new-password-1")).toBe(true);
  });

  it("refuses an expired token", async () => {
    const user = await makeUser();
    const token = await startReset(user);
    await User.updateOne({ _id: user._id }, { forgotPasswordExpiry: Date.now() - 1000 });

    expectRefused(await reset(token, "new-password-1"));
    expect(await canLogIn("password123")).toBe(true);
  });

  it("refuses passwords that don't match", async () => {
    const user = await makeUser();
    const token = await startReset(user);

    expectRefused(await reset(token, "new-password-1", "new-password-2"));
    expect(await canLogIn("password123")).toBe(true);
  });
});
