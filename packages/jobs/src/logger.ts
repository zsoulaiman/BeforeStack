import pino from "pino";

export const logger = pino({
  name: "presales-jobs",
  level: process.env.LOG_LEVEL ?? "info",
});
