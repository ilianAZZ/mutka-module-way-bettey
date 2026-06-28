// COMMUNITY MODULE — "cloud availability" column, runs ISOLATED in a Web Worker.
//
// Shows whether each file is materialized on disk or still cloud-only, the way
// Finder shows the download cloud (⤓) on iCloud Drive / OneDrive / Dropbox items.
//
// • dirMatch  → the column only appears inside known cloud-sync roots, so it is
//               never shown (and never queried) for ordinary local folders.
// • fs:read   → the value provider calls host.fs.cloudStatus(path), gated by the
//               permission below; remove "fs:read" and the gateway denies it.
export default {
  id: "com.cloud-status",
  name: "Cloud Status",
  version: "1.0.0",
  permissions: ["fs:read"],
  columns: [
    {
      id: "cloud.state",
      label: "Availability",
      width: 110,
      dirMatch: {
        pathPrefixes: ["~/Library/CloudStorage", "~/Library/Mobile Documents"],
      },
    },
  ],
  setup(host) {
    host.onColumn("cloud.state", async (item) => {
      if (item.isDir) return null;
      const status = await host.fs.cloudStatus(item.path);
      return status === "cloud"
        ? { text: "Cloud", badge: "⤓" }
        : { text: "On this Mac", tint: "var(--accent)" };
    });
  },
};
