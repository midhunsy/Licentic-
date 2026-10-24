import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import licenseModel from "../models/license.model.js";
import userModel from "../models/user.model.js";
import { emitLicenseEvent } from "../services/webhook.service.js";
import { sendLicenseExpiredEmail, sendLicenseExpiryReminderAdmin } from '../services/email/email.service.js';

export const startLicenseExpiryCron = () => {
  // Sole owner of active → expired (every 5 minutes, so access ends promptly)
  cron.schedule("*/5 * * * *", async () => {
    try {
      console.log("🔁 Running license expiry cron...");

      const now = new Date();

      // Find expired active licenses
      const expiredLicenses = await licenseModel.find({
        status: "active",
        endDate: { $lte: now },
      });

      if (!expiredLicenses.length) {
        console.log("✅ No licenses to expire");
        return;
      }

      let expiredCount = 0;
      let failedCount = 0;

      for (const license of expiredLicenses) {
        try {
          // 1️⃣ Mark license as expired (conditional, so an overlapping run can't email twice)
          const expired = await licenseModel.updateOne(
            { _id: license._id, status: "active" },
            {
              $set: {
                status: "expired",
                expiredAt: new Date()
              }
            }
          );
          if (expired.modifiedCount === 0) continue;
          await emitLicenseEvent("license.expired", license._id);

          // Send expiration email
          const user = await userModel.findById(license.ownerUserId).select('name email');
          const populatedLicense = await licenseModel.findById(license._id)
            .populate('productId', 'name')
            .populate('licenseTypeId', 'name');

          if (user && user.email) {
            setImmediate(async () => {
              try {
                const productName = `${populatedLicense.licenseTypeId?.name} - ${populatedLicense.productId?.name}`;

                // ✅ Email 1: Notify the customer
                await sendLicenseExpiredEmail({
                  to: user.email,
                  userName: user.name || "User",
                  productName,
                  licenseKey: populatedLicense.licenseKey,
                  expiredDate: license.endDate.toDateString(),
                });
                console.log(`📧 Expiration email sent to customer: ${user.email}`);

                // ✅ Email 2: Notify all company admins
                const companyUsers = await userModel
                  // Only the admins of the organization that owns this license
                  .find({ role: "company", tenantId: license.tenantId, isDeleted: { $ne: true } })
                  .select("name email")
                  .lean();

                for (const companyUser of companyUsers) {
                  try {
                    await sendLicenseExpiryReminderAdmin({
                      to: companyUser.email,
                      adminName: companyUser.name || "Admin",
                      customerName: user.name || "User",
                      customerEmail: user.email,
                      productName,
                      licenseKey: populatedLicense.licenseKey,
                      expiryDate: license.endDate.toDateString(),
                      daysRemaining: 0,
                    });
                    console.log(`📧 Expiration alert sent to company admin: ${companyUser.email}`);
                  } catch (adminEmailErr) {
                    console.error(`❌ Failed to send expiration alert to ${companyUser.email}:`, adminEmailErr.message);
                  }
                }

              } catch (emailErr) {
                console.error(`❌ Failed to send expiration email to ${user.email}:`, emailErr.message);
              }
            });
          }

          // 2️⃣ Remove from user's activeLicenseId array
          await userModel.updateOne(
            { _id: license.ownerUserId },
            { $pull: { activeLicenseId: license._id } }
          );

          // 3️⃣ Activate next queued license (if any)
          const nextQueuedLicense = await licenseModel.findOne({
            ownerUserId: license.ownerUserId,
            productId: license.productId,
            status: "queued",
          })
          .sort({ scheduledStartDate: 1 });

          if (nextQueuedLicense) {
            const now = new Date();

            await licenseModel.updateOne(
              { _id: nextQueuedLicense._id },
              {
                $set: {
                  status: "active",
                  startDate: now,
                  activatedAt: now,
                  scheduledStartDate: null
                }
              }
            );

            await userModel.updateOne(
              { _id: license.ownerUserId },
              { $addToSet: { activeLicenseId: nextQueuedLicense._id } }
            );

            console.log(
              `▶️ Activated queued license ${nextQueuedLicense._id} for user ${license.ownerUserId}`
            );
            await emitLicenseEvent("license.activated", nextQueuedLicense._id);
          }

          console.log(
            `⏳ License expired: ${license._id} (User: ${license.ownerUserId})`
          );
          expiredCount++;
        } catch (err) {
          console.error(
            `❌ Failed to expire license ${license._id}:`,
            err.message
          );
          failedCount++;
        }
      }

      console.log(
        `✅ Successfully expired ${expiredCount}/${expiredLicenses.length} licenses`
      );
      
      if (failedCount > 0) {
        console.log(`⚠️ Failed to expire ${failedCount} licenses`);
      }
    } catch (error) {
      console.error("❌ License expiry cron failed:", error);
    }
  }, { name: "license-expiry", description: "Expires licenses past their end date and starts the next queued one" });

  console.log("📅 License expiry cron job scheduled (runs every 5 minutes)");
};