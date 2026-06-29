import { defineModule } from "@mutka-explorer/module";

// EXAMPLE COMMUNITY MODULE — untrusted, runs ISOLATED in a Web Worker.
//
// It imports only the `defineModule` type helper — everything it can DO arrives
// through `host`, and every host capability is gated by the permissions it
// declares below.
//
// TRY IT: run the command, see the count in the console. Then delete "fs:read"
// from `permissions` and reload — host.fs.readDir is now DENIED by the gateway.
export default defineModule({
  id: "com.dir-stats",
  name: "Directory Stats",
  version: "1.0.0",
  description: "Count files and folders in the current directory.",
  // Card image: a self-contained SVG data URI (also accepts an https:// URL).
  icon: "data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%3E%3Crect%20width%3D'24'%20height%3D'24'%20rx%3D'6'%20fill%3D'%234a90d9'%2F%3E%3Ctext%20x%3D'12'%20y%3D'17'%20font-size%3D'13'%20font-family%3D'sans-serif'%20text-anchor%3D'middle'%20fill%3D'%23fff'%3E%CE%A3%3C%2Ftext%3E%3C%2Fsvg%3E",
  // Shown on the card; github defaults to the repo owner if omitted.
  author: { name: "Ilian", github: "ilianAZZ" },
  // Free-form tags for discovery filtering.
  tags: ["files", "stats"],
  permissions: ["fs:read"],
  commands: [
    {
      id: "com.dir-stats.count",
      label: "Count items here (sandboxed)",
      contextMenu: true,
      contextMenuCategory: "View",
      when: { selection: "any" },
    },
  ],
  setup(host) {
    // "com.dir-stats.count" is autocompleted + checked against commands[] above.
    host.onCommand("com.dir-stats.count", async (snap) => {
      const items = await host.fs.readDir(snap.currentDirectory);
      const dirs = items.filter((i) => i.isDir).length;
      host.log(
        `${snap.currentDirectory} → ${items.length} items (${dirs} folders, ${items.length - dirs} files)`,
      );
    });
  },
});
