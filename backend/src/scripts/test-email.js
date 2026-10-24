import { testEmail } from "../services/email/email.service.js";

const run = async () => {
  try {
    await testEmail("mrunmayeeccom@gmail.com");
    console.log("🎉 Email test completed");
    process.exit(0);
  } catch (err) {
    console.error("❌ Email test failed:", err.message);
    process.exit(1);
  }
};

run();
