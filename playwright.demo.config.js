import base from "./playwright.config";
export default {
  ...base,
  testMatch: "**/walkthrough.demo.js",
  outputDir: "qa-artifacts/walkthrough",
  reporter: "list",
  use: {
    ...base.use,
    viewport: { width: 1440, height: 900 },
    video: { mode: "on", size: { width: 1440, height: 900 } },
    launchOptions: { slowMo: 220 },
  },
};
