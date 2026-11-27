export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const badRequest = (m, c = 'BAD_REQUEST') => new HttpError(400, m, c);
export const unauthorized = (m = 'Please sign in', c = 'UNAUTHORIZED') => new HttpError(401, m, c);
export const forbidden = (m = 'Forbidden', c = 'FORBIDDEN') => new HttpError(403, m, c);
export const notFound = (m = 'Not found') => new HttpError(404, m, 'NOT_FOUND');
export const conflict = (m, c = 'CONFLICT') => new HttpError(409, m, c);

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
