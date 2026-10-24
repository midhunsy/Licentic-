// Allocation/transfer history
import licenseModel from "../../models/license.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";

// export const getTransactionHistory = catchAsync(async (req, res, next) => {
//   const userId = req.user.userid;

//   const user = await User.findById(userId).lean();

//   // Load all licenses once
//   const licenses = await licenseModel
//     .find()
//     .populate("ownerUserId", "name role")
//     .populate("licenseTypeId", "name")
//     .lean();

//   const transactions = [];

//   // ------------------------------------------------------------
//   // VISIBILITY RULE 
//   // ------------------------------------------------------------
 
//   const VISIBILITY_RULES = {
//     company: "*", // sees all

//     distributor: new Set([
//       "company:distributor",     
//       "distributor:channel_partner", 
//       "channel_partner:customer",   
//     ]),

//     channel_partner: new Set([
//       "distributor:channel_partner",
//       "channel_partner:customer",    
//     ]),

//     customer: new Set([
//       "*:customer", 
//     ]),
//   };

  
// const canSee = (txn) => {
//   const viewerRole = user.role;

//   if (viewerRole === "company") return true;

//   if (viewerRole === "customer") {
//     return txn.toUserId?.toString() === userId;
//   }
//   if (viewerRole === "channel_partner") {
//     if (txn.toUserId?.toString() === userId && txn.fromRole === "distributor") {
//       return true;
//     }

//     if (txn.fromUserId?.toString() === userId && txn.toRole === "customer") {
//       return true;
//     }

//     return false;
//   }

// if (viewerRole === "distributor") {
//     if (txn.toUserId?.toString() === userId && txn.fromRole === "company") return true;
//     if (txn.fromUserId?.toString() === userId && txn.toRole === "channel_partner") return true;
//     if (txn.fromUserId?.toString() === userId && txn.toRole === "customer") return true;
//     if (txn.fromRole === "channel_partner" && txn.toRole === "customer") {
//         const parentLicense = licenses.find(
//             (l) => String(l.ownerUserId?._id) === String(txn.fromUserId)
//         );
//         if (parentLicense && String(parentLicense.parentLicenseId) === userId) return true;
//     }

//     return false;
// }

//   return false;
// };

//   // ------------------------------------------------------------
//   // Build Transactions
//   // ------------------------------------------------------------
//   licenses.forEach((child, index) => {
//     if (!child.parentLicenseId) return;

//     const parent = licenses.find(
//       (p) => String(p._id) === String(child.parentLicenseId)
//     );
//     if (!parent) return;

//     const txn = {
//       transactionId: `TXN-${String(index + 1).padStart(3, "0")}`,
//       date: new Date(child.createdAt).toLocaleDateString("en-US", {
//         month: "short",
//         day: "numeric",
//         year: "numeric",
//       }),

//       type: "allocation",
//       quantity: child.totalUnits,
//       licenseType: child.licenseTypeId?.name,
//       status: child.status === "active" ? "completed" : "pending",

//       fromUserId: parent.ownerUserId?._id,
//       toUserId: child.ownerUserId?._id,

//       from: parent.ownerUserId?.name,
//       to: child.ownerUserId?.name,

//       fromRole: parent.ownerUserId?.role,
//       toRole: child.ownerUserId?.role,
//     };

//     if (canSee(txn)) transactions.push(txn);
//   });

//   sendResponse(res, 200, "Transaction history fetched successfully", {
//     transactions,
//   });
// });

export const getTransactionHistory = catchAsync(async (req, res) => {
  const userId = req.user.userid;

  const user = await User.findById(userId).lean()

  const licenses = await licenseModel
    .find()
    .populate("ownerUserId", "name role")
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .lean().sort({ createdAt: -1 });

  const transactions = [];

  // ------------------------------------------------------------
  // Build license maps
  // ------------------------------------------------------------
  const licenseById = new Map();
  const licenseByOwner = new Map();

  licenses.forEach((l) => {
    licenseById.set(String(l._id), l);
    if (l.ownerUserId?._id) {
      licenseByOwner.set(String(l.ownerUserId._id), l);
    }
  });

  // ------------------------------------------------------------
  // Helper: check if a license is under distributor subtree
  // ------------------------------------------------------------
  const isUnderDistributor = (license) => {
    let current = license;

    while (current?.parentLicenseId) {
      const parent = licenseById.get(String(current.parentLicenseId));
      if (!parent) return false;

      if (String(parent.ownerUserId?._id) === userId) {
        return true;
      }

      current = parent;
    }

    return false;
  };

  // ------------------------------------------------------------
  // VISIBILITY CHECK
  // ------------------------------------------------------------
  const canSee = (txn) => {
    const role = user.role;

    // Company sees everything
    if (role === "company") return true;

    // Customer sees only own incoming
    if (role === "customer") {
      return String(txn.toUserId) === userId;
    }

    // Channel Partner
    if (role === "channel_partner") {
      if (
        String(txn.toUserId) === userId &&
        txn.fromRole === "distributor"
      ) {
        return true;
      }

      if (
        String(txn.fromUserId) === userId &&
        txn.toRole === "customer"
      ) {
        return true;
      }

      return false;
    }

    // Distributor
    if (role === "distributor") {
      // Company → Distributor
      if (
        txn.fromRole === "company" &&
        String(txn.toUserId) === userId
      ) {
        return true;
      }

      // Distributor → anyone
      if (String(txn.fromUserId) === userId) {
        return true;
      }

      // CP → Customer (ONLY if CP is under this distributor)
      if (
        txn.fromRole === "channel_partner" &&
        txn.toRole === "customer"
      ) {
        const cpLicense = licenseByOwner.get(String(txn.fromUserId));
        if (!cpLicense) return false;

        return isUnderDistributor(cpLicense);
      }

      return false;
    }

    return false;
  };

  // ------------------------------------------------------------
  // Build Transactions
  // ------------------------------------------------------------
  licenses.forEach((child, index) => {
    if (!child.parentLicenseId) return;

    const parent = licenseById.get(String(child.parentLicenseId));
    if (!parent) return;

    const txn = {
      transactionId: `TXN-${String(index + 1).padStart(3, "0")}`,
      date: new Date(child.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      type: "allocation",
      quantity: child.totalUnits,
      licenseType: `${child.licenseTypeId?.name} - ${child.productId?.name}`,
      // status: child.status === "active" ? "completed" : "pending",
      status:
      child.status === "active"
        ? "completed"
        : child.status === "failed"
        ? "failed"
        : "pending",

      fromUserId: parent.ownerUserId?._id,
      toUserId: child.ownerUserId?._id,
      from: parent.ownerUserId?.name,
      to: child.ownerUserId?.name,
      fromRole: parent.ownerUserId?.role,
      toRole: child.ownerUserId?.role,
    };

    if (canSee(txn)) transactions.push(txn);
  });

  sendResponse(res, 200, "Transaction history fetched successfully", {
    transactions,
  });
});

// query based transaction
export const getTransactionHistory2 = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;
  const user = await User.findById(userId).lean();

  const { relation, fromDate, toDate, productId } = req.query;

  // ✅ Build base filter with product filter
  const licenseFilter = {};
  if (productId) {
    licenseFilter.productId = productId;
  }

  // ----------------------------------------
  // STEP 1 — Load all licenses with product filter
  // ----------------------------------------
  const licenses = await licenseModel
    .find(licenseFilter) // ✅ Apply product filter here
    .populate("ownerUserId", "name role createdAt")
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .sort({ createdAt: -1 })
    .lean();

  // ----------------------------------------
  // STEP 2 — Build raw transactions
  // ----------------------------------------
  const rawTransactions = [];

  licenses.forEach((child, index) => {
    if (!child.parentLicenseId) return;

    const parent = licenses.find(
      (p) => String(p._id) === String(child.parentLicenseId)
    );

    if (!parent) return;

    const isDirect = child?.isDirectPurchase === true;

    rawTransactions.push({
      transactionId: `TXN-${String(index + 1).padStart(3, "0")}`,
      dateObj: new Date(child.createdAt),
      date: new Date(child.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),

      type: "allocation",
      quantity: child.totalUnits,
      licenseType: `${child.licenseTypeId?.name} - ${child.productId?.name}`,
      status: child.status,

      fromUserId: isDirect ? null : parent?.ownerUserId?._id,
      toUserId: child.ownerUserId?._id,

      from: isDirect ? "Direct" : parent?.ownerUserId?.name ?? "Unknown",
      to: child.ownerUserId?.name,

      fromRole: parent.ownerUserId?.role,
      toRole: child.ownerUserId?.role,

      createdDate: child.createdAt,
      activatedDate: child.activatedAt,
      expiredDate: child.expiredAt,
      suspendedDate: child.suspendedAt,
      revokedDate: child.revokedAt,
      renewedDate: child.renewedAt,
      scheduledStartDate: child.scheduledStartDate,
      startDate: child.startDate,
      endDate: child.endDate,
    });
  });

  // ----------------------------------------
  // STEP 3 — ROLE-BASED VISIBILITY (ALWAYS)
  // ----------------------------------------
  const role = user.role;

  let visibleTransactions = rawTransactions.filter((txn) => {
    if (role === "company") return true;

    if (role === "customer") {
      return txn.toUserId?.toString() === userId;
    }

    if (role === "channel_partner") {
      if (
        txn.toUserId?.toString() === userId &&
        txn.fromRole === "distributor"
      )
        return true;

      if (
        txn.fromUserId?.toString() === userId &&
        txn.toRole === "customer"
      )
        return true;

      return false;
    }

    if (role === "distributor") {
      if (
        txn.toUserId?.toString() === userId &&
        txn.fromRole === "company"
      )
        return true;

      if (
        txn.fromUserId?.toString() === userId &&
        ["channel_partner", "customer"].includes(txn.toRole)
      )
        return true;

      return false;
    }

    return false;
  });

  // ----------------------------------------
  // STEP 4 — OPTIONAL QUERY FILTERS
  // ----------------------------------------

  // Relation filter (company-customer etc.)
  if (relation) {
    const [fromRole, toRole] = relation.split("-");

    visibleTransactions = visibleTransactions.filter(
      (t) => t.fromRole === fromRole && t.toRole === toRole
    );
  }

  // Date filter
  if (fromDate || toDate) {
    const start = fromDate ? new Date(fromDate) : null;
    const end = toDate ? new Date(toDate) : null;

    visibleTransactions = visibleTransactions.filter((t) => {
      if (start && t.dateObj < start) return false;
      if (end && t.dateObj > end) return false;
      return true;
    });
  }

  // ----------------------------------------
  // STEP 5 — SUMMARY (BASED ON FINAL RESULT)
  // ----------------------------------------
  const summary = {
    totalTransactions: visibleTransactions.length,
    totalUnitsTransferred: visibleTransactions.reduce(
      (sum, t) => sum + t.quantity,
      0
    ),
    uniqueSenders: new Set(
      visibleTransactions.map((t) => t.fromUserId?.toString())
    ).size,
    uniqueReceivers: new Set(
      visibleTransactions.map((t) => t.toUserId?.toString())
    ).size,
  };

  // ----------------------------------------
  // RESPONSE
  // ----------------------------------------
  sendResponse(res, 200, "Transaction history fetched", {
    summary,
    transactions: visibleTransactions,
    appliedFilters: { // ✅ Add applied filters info
      productId: productId || null,
      relation: relation || null,
      fromDate: fromDate || null,
      toDate: toDate || null,
    },
  });
});

// ----------------------------------------------------------------------
// GET TRANSFERRED LICENSES (For audit trail)
// ----------------------------------------------------------------------
export const getTransferredLicenses = catchAsync(async (req, res, next) => {
  const currentUserId = req.user.userid;
  const currentUser = await User.findById(currentUserId).lean();

  // Only company can view full transfer history
  if (currentUser.role !== "company") {
    return next(new ApiError(403, "Only company can view transfer history"));
  }

  const transferredLicenses = await licenseModel
    .find({
      transferredAt: { $exists: true, $ne: null },
    })
    .populate("ownerUserId", "name email role")
    .populate("transferredFrom", "name email role")
    .populate("parentLicenseId", "ownerUserId")
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .sort({ transferredAt: -1 })
    .lean();

  sendResponse(res, 200, "Transferred licenses fetched", {
    total: transferredLicenses.length,
    licenses: transferredLicenses,
  });
});

