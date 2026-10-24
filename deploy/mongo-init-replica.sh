#!/usr/bin/env bash
# Runs on every start (safe to repeat):
#   1. initiates the single-node replica set "rs0" if it isn't already;
#   2. when MONGO_APP_USER / MONGO_APP_PASSWORD are set, creates that user with readWrite on
#      MONGO_APP_DB, or resets its password to the one in .env if it already exists.
#      backend/.env's MONGODB_URI then logs in as this user (authSource=<MONGO_APP_DB>).
set -euo pipefail

mongosh --quiet --host mongo -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin --eval '
  try {
    const status = rs.status();
    print("Replica set already initiated: " + status.set);
  } catch (e) {
    if (e.codeName !== "NotYetInitialized") throw e;
    rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "mongo:27017" }] });
    print("Replica set rs0 initiated");
  }

  const user = process.env.MONGO_APP_USER;
  const pwd = process.env.MONGO_APP_PASSWORD;
  if (user && pwd) {
    for (let i = 0; i < 60 && !db.hello().isWritablePrimary; i++) sleep(1000);
    const name = process.env.MONGO_APP_DB || "licentic_lms";
    const appDb = db.getSiblingDB(name);
    if (appDb.getUser(user)) {
      appDb.changeUserPassword(user, pwd);
      print("App user " + user + " on " + name + ": password synced with .env");
    } else {
      appDb.createUser({ user, pwd, roles: [{ role: "readWrite", db: name }] });
      print("App user " + user + " created with readWrite on " + name);
    }
  }
'
