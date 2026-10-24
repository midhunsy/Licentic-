// utils/logger.js

const levels = {
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
};

function formatMessage(level, message, meta) {
  const timestamp = new Date().toISOString();
  const base = `[${timestamp}] [${level}] ${message}`;
  return meta ? `${base} ${JSON.stringify(meta, null, 2)}` : base;
}

const logger = {
  info(message, meta) {
    console.log(formatMessage(levels.info, message, meta));
  },
  warn(message, meta) {
    console.warn(formatMessage(levels.warn, message, meta));
  },
  error(message, meta) {
    console.error(formatMessage(levels.error, message, meta));
  },
};

export default logger;