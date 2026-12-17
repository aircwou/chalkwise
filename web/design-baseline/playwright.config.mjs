import base from "../playwright.config.mjs";
export default { ...base, testDir: ".", testMatch: "capture.spec.mjs", timeout: 120000 };
