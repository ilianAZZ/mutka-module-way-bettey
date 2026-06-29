# mutka-module-way-bettey

A multi-module repository of **TypeScript** modules for
[Mutka](https://github.com/ilianAZZ/mutka), discovered by the built-in GitHub source
(repos named `mutka-module-*`). Each top-level folder is one module; the root
`mutka.config.json` lists every module's built entry point, so each shows up as its
own installable card in Mutka's **Modules → Browse** tab.

## Modules

| Module                                          | id                     | What it does                                                              |
| ----------------------------------------------- | ---------------------- | ------------------------------------------------------------------------ |
| [Cloud Status](cloud-status/)                   | `com.cloud-status`     | A column showing whether each file is on this Mac or still cloud-only.    |
| [Directory Stats](dir-stats/)                   | `com.dir-stats`        | Count files and folders in the current directory.                        |
| [Event Monitor](event-monitor/)                 | `com.event-monitor`    | Live-streams every subscribable bus event to a side panel and console.   |
| [Folder Inspector](folder-inspector/)           | `com.folder-inspector` | A declarative right-pane inspector, status widget and form — no React.   |
| [Image Dimensions](image-dimensions/)           | `com.image-dimensions` | A column reporting each image's pixel size from its header bytes.        |
| [SQLite Browser](sqlite-browser/)               | `com.sqlite-browser`   | Browse a `.sqlite`/`.db` file's tables and rows in the right pane.        |
| [WebDAV](webdav/)                               | `com.webdav`           | Mount WebDAV servers (Nextcloud, ownCloud, …) as a virtual file system.   |

## Layout

This is an [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) monorepo.
Every module is a workspace written in TypeScript against
[`@mutka-explorer/module`](https://www.npmjs.com/package/@mutka-explorer/module) and
bundled to a single self-contained ESM file with [`tsup`](https://tsup.egoist.dev):

```text
<module>/
├── package.json     # name + the per-module build script
├── tsconfig.json    # extends ../tsconfig.base.json
├── src/index.ts     # the module source — you edit this
└── dist/index.js    # the bundled output — committed so discovery can read it
```

## Develop

```bash
npm install                 # one install hoists deps for every workspace
npm run build               # bundle every module's src/index.ts → <module>/dist/index.js
npm run typecheck           # type-check every module (tsc --noEmit)

# Work on a single module:
npm run build --workspace cloud-status
npm run dev   --workspace cloud-status   # rebuild on change
```

Each module runs **isolated in a Web Worker**: no DOM, no native network
(`fetch`/`XMLHttpRequest`/`WebSocket` are blocked — use `host.net`). It reaches the
system only through the typed `host`, and every call is checked against the
`permissions` the module declares.

## CI — push only TypeScript

`.github/workflows/build.yml` rebuilds and commits every `dist/index.js` on each push
to `main`, so GitHub discovery (which reads the **default branch**, not releases)
always finds a fresh build. **One-time setup:** in this repo's Settings → Actions →
General → Workflow permissions, choose **"Read and write permissions"** so the job can
commit the rebuilt `dist` back. The loop is guarded by `paths-ignore: **/dist/**` plus
a `[skip ci]` commit message.
