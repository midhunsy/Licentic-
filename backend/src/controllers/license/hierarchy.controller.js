// Hierarchy views of the license tree
import licenseModel from "../../models/license.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import { canAccessLicense } from "../../middleware/auth.middleware.js";

// ----------------------------------------------------------------------
// HIERARCHY VIEW
// ----------------------------------------------------------------------

export const getLicenseHierarchy = catchAsync(async (req, res, next) => {
  const licenseId = req.params.id;

  const license = await licenseModel.findById(licenseId).populate("licenseTypeId", "name");
  if (!license) return next(new ApiError(404, "License not found"));
  if (!(await canAccessLicense(req.user, license))) {
    return next(new ApiError(403, "You do not have access to this license"));
  }

  // Build hierarchy recursively with only necessary fields
  async function buildHierarchy(license) {
    const children = await licenseModel
      .find({ parentLicenseId: license._id })
      .populate("licenseTypeId", "name");

    const childHierarchies = await Promise.all(
      children.map((child) => buildHierarchy(child))
    );

    return {
      _id: license._id,
      licenseType: license.licenseTypeId?.name || null, // Only the name for hierarchy
      ownerUserId: license.ownerUserId,
      parentLicenseId: license.parentLicenseId,
      totalUnits: license.totalUnits,
      allocatedUnits: license.allocatedUnits,
      remainingUnits: license.remainingUnits,
      status: license.status,
      children: childHierarchies,
    };
  }

  const hierarchy = await buildHierarchy(license);

  sendResponse(res, 200, "License hierarchy retrieved successfully", {
    hierarchy,
  });
});

export const getLicenseHierarchy2 = catchAsync(async (req, res, next) => {

  const { productId } = req.query;
     // ✅ Build filter object
  const filter = { 
    status: { $ne: "revoked" } // Exclude revoked licenses
  };
  
  // ✅ Add product filter if provided
  if (productId) {
    filter.productId = productId;
  }
  
  const licenses = await licenseModel
    .find(filter)  // excludes revoked; optional product filter
    .populate("ownerUserId", "name role email") // <── pull user role & details
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .lean();

  // Map by ID
  const map = {};
  licenses.forEach((lic) => {
    map[lic._id] = {
      _id: lic._id,
      licenseType: lic.licenseTypeId?.name || "Unknown",
      product: lic.productId?.name || "N/A", 
      productId: lic.productId?._id || null,
      ownerUserId: lic.ownerUserId?._id || null,
      ownerUserRole: lic.ownerUserId?.role || null, // <── role included
      ownerUserName: lic.ownerUserId?.name || null,
      parentLicenseId: lic.parentLicenseId,
      totalUnits: lic.totalUnits,
      allocatedUnits: lic.allocatedUnits,
      remainingUnits: lic.remainingUnits,
      status: lic.status,
      createdAt: lic.createdAt,

      children: [],
    };
  });

  const roots = [];

  // Link children to parents
  licenses.forEach((lic) => {
    if (lic.parentLicenseId) {
      const parent = map[lic.parentLicenseId];
      if (parent) parent.children.push(map[lic._id]);
    } else {
      roots.push(map[lic._id]);
    }
  });

  sendResponse(res, 200, "Hierarchy fetched", { 
    hierarchy: roots,
    total: licenses.length,
    filteredBy: productId ? { productId } : null
  });
});

export const getLicenseHierarchy3 = catchAsync(async (req, res, next) => {
  const { productId } = req.query;
  
  // Every license, revoked ones included: the hierarchy is the full history of what was handed
  // out (the status filter on the page hides what isn't wanted)
  const filter = {};
  
  // ✅ Add product filter if provided
  if (productId) {
    filter.productId = productId;
  }

   const licenses = await licenseModel
    .find(filter)  // 👈 Use the filter here instead of hardcoded object
    .populate("ownerUserId", "name role")
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .lean()
    .sort({ createdAt: -1 });

  // -----------------------------------------
  // ROLE BASED FILTERING
  // -----------------------------------------
  const loggedInUserId = req.user.userid;
  const loggedUser = await User.findById(loggedInUserId).lean();

  let filteredLicenses = licenses;
  const seesEverything = ["company", "admin"].includes(loggedUser.role);

  if (!seesEverything) {
    const allowedIds = new Set();

    // Start from licenses allocated to the logged-in user
    const allocatedLicenses = licenses.filter(
      (lic) =>
        lic.ownerUserId?._id &&
        String(lic.ownerUserId._id) === String(loggedInUserId)
    );

    // Recursively collect children of allocated licenses
    function collectChildren(licenseId) {
      allowedIds.add(String(licenseId));
      licenses.forEach((l) => {
        if (
          l.parentLicenseId &&
          String(l.parentLicenseId) === String(licenseId)
        ) {
          collectChildren(l._id);
        }
      });
    }

    allocatedLicenses.forEach((l) => collectChildren(l._id));

    // Include only licenses in the allowed set
    filteredLicenses = licenses.filter((l) => allowedIds.has(String(l._id)));
  }

  // -----------------------------------------
  // BUILD HIERARCHY TREE
  // -----------------------------------------
  const map = {};
  filteredLicenses.forEach((lic) => {
    const isDirect = lic?.isDirectPurchase === true;

    map[lic._id] = {
      _id: lic._id,

      licenseType: `${lic?.licenseTypeId?.name ?? "Unknown"} - ${
        lic?.productId?.name ?? "Unknown"
      }`,

    product: lic?.productId?.name ?? "Unknown",
    productId: lic?.productId?._id ?? null,
    licenseTypeId: lic?.licenseTypeId?.name ?? "Unknown",

      owner: lic?.ownerUserId?.name ?? "N/A",
      ownerRole: lic?.ownerUserId?.role ?? "N/A",

      // ---------------------------------
      // SOURCE / PARENT DISPLAY (NEW)
      // ---------------------------------
      source: isDirect
        ? "Direct Purchase"
        : lic?.parentLicenseId
        ? "Allocated"
        : "Root",

      isDirectPurchase: isDirect,

      parentLicenseId: lic?.parentLicenseId ?? null,

      totalUnits: lic?.totalUnits ?? 0,
      allocatedUnits: lic?.allocatedUnits ?? 0,
      remainingUnits: lic?.remainingUnits ?? 0,

      status: lic?.status ?? "unknown",

    createdDate: lic?.createdAt ?? null,
    updatedDate: lic?.updatedAt ?? null,
    activatedDate: lic?.activatedAt ?? null,
    expiredDate: lic?.expiredAt ?? null,
    suspendedDate: lic?.suspendedAt ?? null,
    revokedDate: lic?.revokedAt ?? null,
    renewedDate: lic?.renewedAt ?? null,
    startDate: lic?.startDate ?? null,
    endDate: lic?.endDate ?? null,
    scheduledStartDate: lic?.scheduledStartDate ?? null,
    transferredDate: lic?.transferredAt ?? null,
    reactivatedDate: lic?.reactivatedAt ?? null,
    lastModifiedDate: lic?.updatedAt ?? null,

      children: [],
    };
  });

  // A renewal queued behind a customer's current license (same owner, product and pool) is shown
  // on that license's row, not as a second row for the same customer
  const current = new Map();
  filteredLicenses.forEach((lic) => {
    if (["active", "suspended"].includes(lic.status)) {
      current.set(`${lic.ownerUserId?._id}:${lic.productId?._id}:${lic.parentLicenseId}`, map[lic._id]);
    }
  });
  const folded = new Set();
  filteredLicenses.forEach((lic) => {
    if (lic.status !== "queued") return;
    const host = current.get(`${lic.ownerUserId?._id}:${lic.productId?._id}:${lic.parentLicenseId}`);
    if (!host) return;
    host.queuedRenewals = host.queuedRenewals || [];
    host.queuedRenewals.push({
      _id: lic._id,
      licenseType: lic.licenseTypeId?.name ?? null,
      startDate: lic.scheduledStartDate || lic.startDate || null,
      endDate: lic.endDate || null,
    });
    folded.add(String(lic._id));
  });

  // Attach children
  filteredLicenses.forEach((lic) => {
    if (folded.has(String(lic._id))) return;
    if (lic.parentLicenseId && map[lic.parentLicenseId]) {
      map[lic.parentLicenseId].children.push(map[lic._id]);
    }
  });

  // Determine roots
  let roots;
  if (seesEverything) {
    // Top-level licenses, plus any whose pool is no longer listed (deleted, or outside the product
    // filter): those used to vanish from the view together with everything under them
    roots = filteredLicenses
      .filter((l) => !folded.has(String(l._id)) && (!l.parentLicenseId || !map[l.parentLicenseId]))
      .map((l) => map[l._id]);
  } else {
    // Distributor/Channel Partner sees their allocated licenses as roots
    roots = filteredLicenses
      .filter((l) => !folded.has(String(l._id)) && String(l.ownerUserId?._id) === String(loggedInUserId))
      .map((l) => map[l._id]);
  }

  // Flatten for table view
  const flat = [];
  const flatten = (node, level = 0) => {
    flat.push({
      ...node,
      level,
    });
    node.children.forEach((child) => flatten(child, level + 1));
  };
  roots.forEach((root) => flatten(root));

  sendResponse(res, 200, "Hierarchy fetched", {
    hierarchy: roots,
    tableView: flat, // <-- FRONTEND WILL USE THIS
  });
});

