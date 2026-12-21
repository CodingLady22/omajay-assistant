// A record the caller named doesn't exist (or is no longer in the state the
// action needs). Routes answer it with a 404 instead of a 500.
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}
