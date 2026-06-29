// ../node_modules/@mutka-explorer/module/index.js
var defineModule = (def) => def;

// src/index.ts
var index_default = defineModule({
  id: "com.cloud-status",
  name: "Cloud Status",
  version: "1.0.0",
  description: "Show whether each file is on this Mac or still cloud-only, like Finder's download badge.",
  icon: "data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%3E%3Crect%20width%3D'24'%20height%3D'24'%20rx%3D'6'%20fill%3D'%233a9bdc'%2F%3E%3Cpath%20d%3D'M8%2014a3%203%200%200%201%20.3-6A4%204%200%200%201%2016%208.5a2.8%202.8%200%200%201-.3%205.5z'%20fill%3D'%23fff'%2F%3E%3Cpath%20d%3D'M12%2012v4m0%200l-1.6-1.6M12%2016l1.6-1.6'%20stroke%3D'%233a9bdc'%20stroke-width%3D'1.4'%20stroke-linecap%3D'round'%20stroke-linejoin%3D'round'%20fill%3D'none'%2F%3E%3C%2Fsvg%3E",
  author: { name: "Ilian", github: "ilianAZZ" },
  tags: ["files", "cloud", "column"],
  permissions: ["fs:read"],
  columns: [
    {
      id: "cloud.state",
      label: "Availability",
      width: 110,
      dirMatch: {
        pathPrefixes: ["~/Library/CloudStorage", "~/Library/Mobile Documents"]
      }
    }
  ],
  setup(host) {
    host.onColumn("cloud.state", async (item) => {
      if (item.isDir) return null;
      const status = await host.fs.cloudStatus(item.path);
      return status === "cloud" ? { text: "Cloud", badge: "\u2913" } : { text: "On this Mac", tint: "var(--accent)" };
    });
  }
});
export {
  index_default as default
};
