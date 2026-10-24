import catchAsync from "../utils/catchAsync.js";
import { syncCustomerService, checkCustomerExistsService, loginCustomerService, syncCustomerPasswordService  } from "../services/customerSync.service.js";

export const syncCustomer = catchAsync(async (req, res) => {
  const response = await syncCustomerService(req.body);

  res.status(201).json({
    success: true,
    message: "Customer synced successfully",
    data: response
  });
});

export const checkCustomerExists = catchAsync(async (req, res) => {
  const { email, source } = req.body;

  const exists = await checkCustomerExistsService(email, source);

  res.status(200).json({
    success: true,
    exists,
  });
});

// New login endpoint with password validation
export const loginCustomer = catchAsync(async (req, res) => {
  const { email, password, source } = req.body;

  // Validate input
  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required"
    });
  }

  const result = await loginCustomerService(email, password, source);

  if (!result.success) {
    return res.status(401).json({
      success: false,
      message: result.message || "Invalid credentials"
    });
  }

  res.status(200).json({
    success: true,
    message: "Login successful",
    customer: result.customer
  });
});

export const syncCustomerPassword = catchAsync(async (req, res) => {
  const { email, passwordHash, source } = req.body;

  if (!email || !passwordHash) {
    return res.status(400).json({
      success: false,
      message: "Email and passwordHash are required"
    });
  }

  const user = await syncCustomerPasswordService(email, passwordHash, source);

  res.status(200).json({
    success: true,
    message: "Password synced successfully",
    userId: user._id
  });
});
