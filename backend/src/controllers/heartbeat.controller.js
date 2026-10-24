import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { processHeartbeat } from "../services/heartbeat.service.js";

export const heartbeat = catchAsync(async (req, res) => {
  const result = await processHeartbeat(req);
  sendResponse(res, 200, "Heartbeat recorded", result);
});


