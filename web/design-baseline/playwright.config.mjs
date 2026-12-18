import base from "../playwright.config.mjs";
export default { ...base, webServer: {
  ...base.webServer,
  env: { ...base.webServer.env, ...(process.env.CW_CAPTURE_SETUP ? {
    NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  } : {}) },
}, testDir: ".", testMatch: "capture.spec.mjs", timeout: 120000 };
