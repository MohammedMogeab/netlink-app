/**
 * Lives in its own module so `routes.mjs` and `index.mjs` do not have to import
 * each other. Its shape is the contract's error body: handlers throw, the
 * server serialises.
 */
export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
