import mongoose from "mongoose";

/**
 * Schedules work (emails, provisioning, webhooks) to run only after the request's
 * transaction commits; inside a rolled-back request it never runs. Outside
 * withTransaction it just runs on the next tick.
 */
export const afterCommit = (res, fn) => {
  const run = () =>
    Promise.resolve()
      .then(fn)
      .catch((err) => console.error("afterCommit task failed:", err.message));
  if (Array.isArray(res.locals?.afterCommit)) res.locals.afterCommit.push(run);
  else setImmediate(run);
};

/**
 * Runs a handler inside a MongoDB transaction. The handler's response is held
 * back until the commit succeeds, so a client never sees "success" for writes
 * that were rolled back.
 */
export const withTransaction = (handler) => {
  return async (req, res, next) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    res.locals.afterCommit = [];

    // Buffer res.json/res.send calls made by the handler
    let pending = null;
    const original = { json: res.json.bind(res), send: res.send.bind(res) };
    res.json = (body) => { pending = { method: "json", body }; return res; };
    res.send = (body) => { pending = { method: "send", body }; return res; };

    // Errors passed to next() inside the handler abort the transaction
    let forwardedError = null;
    const captureNext = (err) => { forwardedError = err || null; };

    let committed = false;
    try {
      await handler(req, res, captureNext, session);

      if (forwardedError) {
        await session.abortTransaction();
      } else {
        await session.commitTransaction();
        committed = true;
      }
    } catch (err) {
      if (session.inTransaction()) await session.abortTransaction();
      forwardedError = err;
    } finally {
      session.endSession();
      res.json = original.json;
      res.send = original.send;
    }

    const tasks = res.locals.afterCommit;
    res.locals.afterCommit = null;
    if (committed) for (const task of tasks) setImmediate(task);

    if (forwardedError) return next(forwardedError);
    if (pending) return original[pending.method](pending.body);
  };
};
