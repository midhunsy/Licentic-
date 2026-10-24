// The license handlers live in ./license/, one file per feature area.
// This file re-exports them so routes keep importing from here.
export * from "./license/core.controller.js";
export * from "./license/allocation.controller.js";
export * from "./license/hierarchy.controller.js";
export * from "./license/transactions.controller.js";
export * from "./license/suspension.controller.js";
