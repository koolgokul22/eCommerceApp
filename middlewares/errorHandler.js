// Turns any error passed to next() into a JSON response with the right status.
// Controllers pass a CustomError with a status in .code; errors thrown by
// libraries are mapped below. Anything else is a 500.
module.exports = (err, req, res, next) => {
  let status = 500;

  if (Number.isInteger(err.code) && err.code >= 400 && err.code < 600) {
    status = err.code;
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    status = 401; // missing, tampered with or expired login token
  } else if (err.name === "CastError" || err.name === "ValidationError") {
    status = 400; // malformed id or a field that fails the schema
  }

  if (status >= 500) console.error(err);

  res.status(status).json({
    success: false,
    message: status >= 500 ? "Something went wrong on the server" : err.message,
  });
};
