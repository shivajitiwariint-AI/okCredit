export default {
  serverExternalPackages: ["pdfkit", "exceljs", "sharp"],
  devIndicators: false,
  async headers() {
    return [
      {source:"/api/:path*",headers:[{key:"Cache-Control",value:"private, no-store"}]},
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          { key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/offline.html",
        headers: [
          { key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};
