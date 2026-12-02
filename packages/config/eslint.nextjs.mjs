// @ts-check
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { baseConfig } from "./eslint.base.mjs";

/** Shared flat ESLint config for the Next.js app, layered on the base TS rules. */
export const nextjsConfig = [...nextCoreWebVitals, ...nextTypescript, ...baseConfig];

export default nextjsConfig;
