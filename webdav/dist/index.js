// ../node_modules/@mutka-explorer/module/index.js
var defineModule = (def) => def;

// src/index.ts
var SCHEME = "webdav";
var ACCOUNTS_KEY = "accounts";
var ITEM_PREFIX = "com.webdav.account:";
var SETTINGS_SURFACE = "accounts";
var PROPFIND_BODY = `<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>`;
function basename(path) {
  const trimmed = path.replace(/\/+$/, "");
  return trimmed.slice(trimmed.lastIndexOf("/") + 1) || "/";
}
function extensionOf(name, isDir) {
  if (isDir) return void 0;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : void 0;
}
function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}
function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
function parsePath(path) {
  const raw = path.slice(`${SCHEME}:`.length);
  const slash = raw.indexOf("/");
  if (slash === -1) return { accountId: raw, sub: "/" };
  return { accountId: raw.slice(0, slash), sub: raw.slice(slash) || "/" };
}
function unescapeXml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
function firstTag(block, name) {
  const m = block.match(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, "i"));
  return m ? unescapeXml(m[1].trim()) : "";
}
function hasTag(block, name) {
  return new RegExp(`<(?:[\\w-]+:)?${name}(?:[\\s/>])`, "i").test(block);
}
function splitResponses(xml) {
  const out = [];
  const re = /<(?:[\w-]+:)?response(?:\s[^>]*)?>[\s\S]*?<\/(?:[\w-]+:)?response>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) out.push(m[0]);
  return out;
}
var index_default = defineModule({
  id: "com.webdav",
  name: "WebDAV",
  version: "1.0.0",
  description: "Browse and edit WebDAV servers (Nextcloud, ownCloud, \u2026) \u2014 multiple accounts.",
  icon: "data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%3E%3Crect%20width%3D'24'%20height%3D'24'%20rx%3D'6'%20fill%3D'%2364748b'%2F%3E%3Ccircle%20cx%3D'12'%20cy%3D'12'%20r%3D'6.5'%20stroke%3D'%23fff'%20stroke-width%3D'1.5'%20fill%3D'none'%2F%3E%3Cpath%20d%3D'M5.5%2012h13M12%205.5c2%202.2%202%2010.8%200%2013M12%205.5c-2%202.2-2%2010.8%200%2013'%20stroke%3D'%23fff'%20stroke-width%3D'1.3'%20fill%3D'none'%2F%3E%3C%2Fsvg%3E",
  author: { name: "Ilian", github: "ilianAZZ" },
  tags: ["network", "cloud", "filesystem"],
  permissions: ["network:public", "network:local", "storage", "secrets", "fs:read", "fs:temp", "ui"],
  fileSystemProviders: [SCHEME],
  settingsSections: [{ id: SETTINGS_SURFACE, title: "WebDAV Accounts" }],
  setup(host) {
    let editing = void 0;
    const accounts = async () => {
      const raw = await host.config.get(ACCOUNTS_KEY);
      try {
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    };
    const credsFor = async (accountId) => {
      const account = (await accounts()).find((a) => a.id === accountId);
      if (!account) throw new Error("Unknown WebDAV account \u2014 re-add it in Settings \u2192 WebDAV.");
      const password = await host.secrets.get(accountId) ?? "";
      return { base: account.url.replace(/\/+$/, ""), username: account.username, password };
    };
    const auth = (username, password) => username ? { Authorization: `Basic ${btoa(`${username}:${password}`)}` } : {};
    const dav = async (path, method, init = {}) => {
      const { accountId, sub } = parsePath(path);
      const { base, username, password } = await credsFor(accountId);
      const res = await host.net.request({
        url: base + encodePath(sub),
        method,
        headers: { ...auth(username, password), ...init.headers ?? {} },
        body: init.body
      });
      if (res.status === 401) throw new Error("WebDAV authentication failed (401) \u2014 check the account's password.");
      if (res.status < 200 || res.status >= 300) throw new Error(`WebDAV ${method} failed: HTTP ${res.status}`);
      return { res, base, accountId };
    };
    const renderSidebar = async () => {
      const items = (await accounts()).map((a) => ({
        id: ITEM_PREFIX + a.id,
        label: a.name || a.username || "WebDAV",
        icon: "cloud",
        category: "Cloud",
        path: `${SCHEME}:${a.id}/`,
        removable: true
      }));
      host.sidebar.set(items);
    };
    const accountFormTree = (draft) => ({
      type: "vstack",
      gap: 10,
      children: [
        { type: "text", text: draft.id ? "Edit account" : "Add account", weight: "bold" },
        {
          type: "form",
          action: "wd.save",
          submitLabel: "Save",
          schema: {
            type: "object",
            required: ["url"],
            properties: {
              name: { type: "string", title: "Name", default: draft.name || "" },
              url: {
                type: "string",
                title: "Server URL",
                default: draft.url || "",
                description: "Nextcloud: https://host/remote.php/dav/files/USERNAME/"
              },
              username: { type: "string", title: "Username", default: draft.username || "" },
              password: {
                type: "string",
                format: "password",
                title: draft.id ? "Password (blank = keep current)" : "App password"
              }
            }
          }
        },
        { type: "button", label: "Cancel", action: "wd.cancel" }
      ]
    });
    const renderSettings = async () => {
      const list = await accounts();
      if (editing !== void 0) {
        const acc = editing ? list.find((a) => a.id === editing) : null;
        host.ui.render(SETTINGS_SURFACE, accountFormTree(acc ?? {}));
        return;
      }
      const children = [
        { type: "button", label: "Add account", action: "wd.add", variant: "primary", icon: "cloud" },
        { type: "divider" }
      ];
      if (!list.length) {
        children.push({ type: "text", text: "No accounts yet.", muted: true, size: "sm" });
      }
      for (const a of list) {
        children.push({
          type: "hstack",
          gap: 8,
          align: "center",
          children: [
            {
              type: "vstack",
              gap: 2,
              children: [
                { type: "text", text: a.name, weight: "medium" },
                { type: "text", text: (a.username ? `${a.username} \xB7 ` : "") + a.url, muted: true, size: "sm" }
              ]
            },
            { type: "button", label: "Edit", action: "wd.edit", value: a.id },
            { type: "button", label: "Remove", action: "wd.remove", value: a.id, variant: "danger" }
          ]
        });
      }
      host.ui.render(SETTINGS_SURFACE, { type: "vstack", gap: 8, children });
    };
    const refreshUI = async () => {
      await renderSidebar();
      await renderSettings();
    };
    const saveAccount = async (values) => {
      const url = String(values.url || "").trim();
      if (!url) return;
      const id = editing || crypto.randomUUID();
      const account = {
        id,
        name: String(values.name || "").trim() || String(values.username || "").trim() || "WebDAV",
        url,
        username: String(values.username || "").trim()
      };
      const list = await accounts();
      const next = editing ? list.map((a) => a.id === id ? account : a) : [...list, account];
      await host.config.set(ACCOUNTS_KEY, JSON.stringify(next));
      if (values.password) await host.secrets.set(id, String(values.password));
    };
    const removeAccount = async (accountId) => {
      const remaining = (await accounts()).filter((a) => a.id !== accountId);
      await host.config.set(ACCOUNTS_KEY, JSON.stringify(remaining));
      await host.secrets.delete(accountId);
    };
    host.onUIEvent("wd.add", () => {
      editing = null;
      void renderSettings();
    });
    host.onUIEvent("wd.edit", (id) => {
      editing = String(id);
      void renderSettings();
    });
    host.onUIEvent("wd.cancel", () => {
      editing = void 0;
      void renderSettings();
    });
    host.onUIEvent("wd.remove", async (id) => {
      await removeAccount(String(id));
      editing = void 0;
      await refreshUI();
    });
    host.onUIEvent("wd.save", async (values) => {
      await saveAccount(values ?? {});
      editing = void 0;
      await refreshUI();
    });
    host.events.on("sidebar:item-remove", (payload) => {
      const id = payload?.id;
      if (id && id.startsWith(ITEM_PREFIX)) {
        void removeAccount(id.slice(ITEM_PREFIX.length)).then(refreshUI);
      }
    });
    host.onList(SCHEME, async (path) => {
      const { accountId, sub } = parsePath(path);
      const { res, base } = await dav(path, "PROPFIND", {
        body: PROPFIND_BODY,
        headers: { Depth: "1", "Content-Type": "application/xml" }
      });
      const prefix = new URL(base).pathname.replace(/\/+$/, "");
      const requested = sub.replace(/\/+$/, "");
      const items = [];
      for (const block of splitResponses(res.body)) {
        const hrefRaw = firstTag(block, "href");
        if (!hrefRaw) continue;
        const hrefPath = new URL(hrefRaw, base).pathname;
        const rel = safeDecode(hrefPath.slice(prefix.length).replace(/\/+$/, ""));
        if (rel === requested) continue;
        const isDir = hasTag(block, "collection");
        const name = basename(rel);
        const size = Number.parseInt(firstTag(block, "getcontentlength"), 10) || 0;
        const modText = firstTag(block, "getlastmodified");
        items.push({
          name,
          path: `${SCHEME}:${accountId}${rel || "/"}`,
          isDir,
          size,
          modified: modText ? Math.floor(Date.parse(modText) / 1e3) || 0 : 0,
          extension: extensionOf(name, isDir),
          isHidden: name.startsWith("."),
          isSymlink: false,
          isPackage: false,
          hasCustomIcon: false
        });
      }
      return items;
    });
    host.onOpenFile(SCHEME, async (path) => {
      const { accountId, sub } = parsePath(path);
      const { base, username, password } = await credsFor(accountId);
      const res = await host.net.request({
        url: base + encodePath(sub),
        headers: auth(username, password)
      });
      if (res.status < 200 || res.status >= 300) throw new Error(`WebDAV GET failed: HTTP ${res.status}`);
      const local = await host.sys.writeTempFile(basename(sub), res.bytes);
      await host.fs.openItem(local);
    });
    host.onCreateFolder(SCHEME, async (path) => {
      await dav(path, "MKCOL");
    });
    host.onCreateFile(SCHEME, async (path) => {
      await dav(path, "PUT", { body: "" });
    });
    host.onDeleteItem(SCHEME, async (path) => {
      await dav(path, "DELETE");
    });
    host.onRenameItem(SCHEME, async (from, to) => {
      const a = parsePath(from);
      const b = parsePath(to);
      if (a.accountId !== b.accountId) throw new Error("Cannot move between WebDAV accounts.");
      const { base } = await credsFor(a.accountId);
      const destination = base.replace(/\/+$/, "") + encodePath(b.sub);
      await dav(from, "MOVE", { headers: { Destination: destination, Overwrite: "F" } });
    });
    const transfer = async (sources, destDir, mode) => {
      const { accountId, sub: destSub } = parsePath(destDir);
      const { base, username, password } = await credsFor(accountId);
      const headers = auth(username, password);
      const destBase = destSub.replace(/\/+$/, "");
      for (const src of sources) {
        const targetUrl = base + encodePath(`${destBase}/${basename(src)}`);
        if (src.startsWith(`${SCHEME}:`)) {
          const s = parsePath(src);
          if (s.accountId !== accountId) throw new Error("Cannot copy/move between WebDAV accounts.");
          const method = mode === "move" ? "MOVE" : "COPY";
          const res = await host.net.request({
            url: base + encodePath(s.sub),
            method,
            headers: { ...headers, Destination: targetUrl, Overwrite: "F" }
          });
          if (res.status < 200 || res.status >= 300) throw new Error(`WebDAV ${method} failed: HTTP ${res.status}`);
        } else {
          const bytes = await host.fs.readBytes(src);
          const res = await host.net.request({ url: targetUrl, method: "PUT", headers, body: bytes });
          if (res.status < 200 || res.status >= 300) throw new Error(`WebDAV PUT failed: HTTP ${res.status}`);
        }
      }
    };
    host.onCopyFiles(SCHEME, (paths, dest) => transfer(paths, dest, "copy"));
    host.onMoveFiles(SCHEME, (paths, dest) => transfer(paths, dest, "move"));
    void refreshUI();
  }
});
export {
  index_default as default
};
