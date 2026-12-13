/** An error with an HTTP status and a message that is safe to show to users. */
class AppError extends Error {
  constructor(status, message, { code, field, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
    this.details = details;
  }
}

const badRequest = (message, opts) => new AppError(400, message, { code: 'BAD_REQUEST', ...opts });
const validationError = (message, field, details) =>
  new AppError(422, message, { code: 'VALIDATION_ERROR', field, details });
const unauthorized = (message = 'Please log in to continue.') =>
  new AppError(401, message, { code: 'UNAUTHORIZED' });
const forbidden = (message = 'You do not have access to this.') =>
  new AppError(403, message, { code: 'FORBIDDEN' });
const notFound = (message = 'Not found.') => new AppError(404, message, { code: 'NOT_FOUND' });
const conflict = (message, opts) => new AppError(409, message, { code: 'CONFLICT', ...opts });

module.exports = { AppError, badRequest, validationError, unauthorized, forbidden, notFound, conflict };
