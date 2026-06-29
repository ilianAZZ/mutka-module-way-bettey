// ../node_modules/@mutka-explorer/module/index.js
var defineModule = (def) => def;

// src/index.ts
var PANEL = "browser";
var ROW_LIMIT = 200;
function readVarint(view, off) {
  let result = 0n;
  for (let i = 0; i < 8; i++) {
    const byte = view.getUint8(off + i);
    result = result << 7n | BigInt(byte & 127);
    if ((byte & 128) === 0) return [Number(result), i + 1];
  }
  result = result << 8n | BigInt(view.getUint8(off + 8));
  return [Number(result), 9];
}
function readValue(view, off, serial) {
  if (serial === 0) return [null, 0];
  if (serial === 1) return [view.getInt8(off), 1];
  if (serial === 2) return [view.getInt16(off, false), 2];
  if (serial === 3) {
    let v = view.getUint8(off) << 16 | view.getUint8(off + 1) << 8 | view.getUint8(off + 2);
    if (v & 8388608) v -= 16777216;
    return [v, 3];
  }
  if (serial === 4) return [view.getInt32(off, false), 4];
  if (serial === 5) {
    let v = 0n;
    for (let i = 0; i < 6; i++) v = v << 8n | BigInt(view.getUint8(off + i));
    if (v & 0x800000000000n) v -= 0x1000000000000n;
    return [Number(v), 6];
  }
  if (serial === 6) {
    const v = view.getBigInt64(off, false);
    const n = Number(v);
    return [Number.isSafeInteger(n) ? n : v.toString(), 8];
  }
  if (serial === 7) return [view.getFloat64(off, false), 8];
  if (serial === 8) return [0, 0];
  if (serial === 9) return [1, 0];
  if (serial % 2 === 0) {
    const len2 = (serial - 12) / 2;
    return [`<${len2} bytes>`, len2];
  }
  const len = (serial - 13) / 2;
  const bytes = new Uint8Array(view.buffer, view.byteOffset + off, len);
  return [new TextDecoder().decode(bytes), len];
}
function decodeRecord(payload) {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const [headerLen, n] = readVarint(view, 0);
  let p = n;
  const serials = [];
  while (p < headerLen) {
    const [serial, m] = readVarint(view, p);
    serials.push(serial);
    p += m;
  }
  let dataPos = headerLen;
  const values = [];
  for (const serial of serials) {
    const [val, size] = readValue(view, dataPos, serial);
    values.push(val);
    dataPos += size;
  }
  return values;
}
function readPayload(file, view, off, payloadLen, db) {
  const { usable, pageSize } = db;
  const X = usable - 35;
  if (payloadLen <= X) return file.subarray(off, off + payloadLen);
  const M = Math.floor((usable - 12) * 32 / 255) - 23;
  const K = M + (payloadLen - M) % (usable - 4);
  const local = K <= X ? K : M;
  const result = new Uint8Array(payloadLen);
  result.set(file.subarray(off, off + local), 0);
  let written = local;
  let page = view.getUint32(off + local, false);
  while (page !== 0 && written < payloadLen) {
    const base = (page - 1) * pageSize;
    const next = view.getUint32(base, false);
    const chunk = Math.min(usable - 4, payloadLen - written);
    result.set(file.subarray(base + 4, base + 4 + chunk), written);
    written += chunk;
    page = next;
  }
  return result;
}
function walkTable(db, pageNum, out, limit) {
  if (out.length >= limit) return;
  const { file, view, pageSize } = db;
  const base = (pageNum - 1) * pageSize;
  const hdr = base + (pageNum === 1 ? 100 : 0);
  const type = view.getUint8(hdr);
  const cellCount = view.getUint16(hdr + 3, false);
  const interior = type === 5;
  const ptrBase = hdr + (interior ? 12 : 8);
  if (type === 5) {
    for (let i = 0; i < cellCount && out.length < limit; i++) {
      const cellOff = base + view.getUint16(ptrBase + i * 2, false);
      walkTable(db, view.getUint32(cellOff, false), out, limit);
    }
    if (out.length < limit) walkTable(db, view.getUint32(hdr + 8, false), out, limit);
  } else if (type === 13) {
    for (let i = 0; i < cellCount && out.length < limit; i++) {
      let cellOff = base + view.getUint16(ptrBase + i * 2, false);
      const [payloadLen, n1] = readVarint(view, cellOff);
      cellOff += n1;
      const [, n2] = readVarint(view, cellOff);
      cellOff += n2;
      out.push(decodeRecord(readPayload(file, view, cellOff, payloadLen, db)));
    }
  }
}
function openSqlite(file) {
  const MAGIC = "SQLite format 3\0";
  for (let i = 0; i < MAGIC.length; i++) {
    if (file[i] !== MAGIC.charCodeAt(i)) throw new Error("Not a SQLite database file");
  }
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let pageSize = view.getUint16(16, false);
  if (pageSize === 1) pageSize = 65536;
  const usable = pageSize - view.getUint8(20);
  return { file, view, pageSize, usable };
}
function parseColumns(sql) {
  if (!sql) return [];
  const open = sql.indexOf("(");
  const close = sql.lastIndexOf(")");
  if (open < 0 || close <= open) return [];
  const cols = [];
  for (const part of splitTopLevel(sql.slice(open + 1, close))) {
    const t = part.trim();
    if (!t || /^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)\b/i.test(t)) continue;
    const m = t.match(/^("(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\]|\S+)/);
    if (!m) continue;
    let name = m[1];
    if (name[0] === '"') name = name.slice(1, -1).replace(/""/g, '"');
    else if (name[0] === "`" || name[0] === "[") name = name.slice(1, -1);
    cols.push(name);
  }
  return cols;
}
function splitTopLevel(s) {
  const out = [];
  let depth = 0, cur = "", quote = null;
  for (const c of s) {
    if (quote) {
      cur += c;
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      cur += c;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
function dbNameOf(path) {
  const base = path.replace(/\/+$/, "").split("/").pop() || path;
  return base.replace(/\.(sqlite3?|db)$/i, "");
}
function cell(v) {
  return v === null || v === void 0 ? "\u2205" : String(v);
}
var index_default = defineModule({
  id: "com.sqlite-browser",
  name: "SQLite Browser",
  version: "1.0.0",
  description: "Browse a .sqlite/.db file's tables and rows in the right pane.",
  icon: "data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%3E%3Crect%20width%3D'24'%20height%3D'24'%20rx%3D'6'%20fill%3D'%23e0883a'%2F%3E%3Cellipse%20cx%3D'12'%20cy%3D'7'%20rx%3D'6'%20ry%3D'2.3'%20fill%3D'%23fff'%2F%3E%3Cpath%20d%3D'M6%207v10c0%201.3%202.7%202.3%206%202.3s6-1%206-2.3V7'%20stroke%3D'%23fff'%20stroke-width%3D'1.5'%20fill%3D'none'%2F%3E%3Cpath%20d%3D'M6%2012c0%201.3%202.7%202.3%206%202.3s6-1%206-2.3'%20stroke%3D'%23fff'%20stroke-width%3D'1.5'%20fill%3D'none'%2F%3E%3C%2Fsvg%3E",
  author: { name: "Ilian", github: "ilianAZZ" },
  tags: ["database", "sqlite", "viewer"],
  permissions: ["fs:read", "ui"],
  panels: [{ id: PANEL, title: "SQL", icon: "terminal", side: "right", defaultWidth: 320 }],
  openHandlers: [
    { id: "com.sqlite-browser.open", priority: 10, match: { extensions: ["sqlite", "sqlite3", "db"] }, handler: "openDb" }
  ],
  setup(host) {
    const state = {
      path: null,
      name: "",
      view: "tables",
      tables: [],
      meta: {},
      db: null,
      table: null,
      columns: [],
      rows: [],
      error: ""
    };
    function render() {
      if (!state.path) {
        host.ui.render(PANEL, {
          type: "vstack",
          gap: 8,
          children: [
            { type: "text", text: "No database open", weight: "bold" },
            { type: "text", text: "Double-click a .sqlite or .db file to browse it.", muted: true, size: "sm" }
          ]
        });
        return;
      }
      if (state.error) {
        host.ui.render(PANEL, {
          type: "vstack",
          gap: 8,
          children: [
            { type: "text", text: state.name, weight: "bold" },
            { type: "divider" },
            { type: "text", text: state.error, size: "sm", tint: "var(--text-mid)" },
            { type: "button", label: "Back to tables", action: "back" }
          ]
        });
        return;
      }
      if (state.view === "tables") {
        const items2 = state.tables.map((t) => ({ id: t, label: t, icon: "package", action: "open-table", value: t }));
        const body2 = items2.length ? { type: "list", items: items2 } : { type: "text", text: "No tables.", muted: true, size: "sm" };
        host.ui.render(PANEL, {
          type: "vstack",
          gap: 8,
          children: [
            { type: "text", text: state.name, weight: "bold" },
            { type: "text", text: `${state.tables.length} tables`, muted: true, size: "sm" },
            { type: "divider" },
            body2
          ]
        });
        return;
      }
      const items = state.rows.map((row, i) => ({
        id: String(i),
        label: row.slice(0, 3).map(cell).join("  \xB7  ") || "(empty row)",
        action: "open-row",
        value: i
      }));
      const body = items.length ? { type: "list", items } : { type: "text", text: "No rows.", muted: true, size: "sm" };
      host.ui.render(PANEL, {
        type: "vstack",
        gap: 8,
        children: [
          { type: "button", label: "\u2190 Tables", action: "back" },
          { type: "text", text: state.table ?? "", weight: "bold" },
          { type: "text", text: `${state.rows.length} rows (max ${ROW_LIMIT}) \xB7 ${state.columns.join(", ")}`, muted: true, size: "sm" },
          { type: "divider" },
          body
        ]
      });
    }
    async function openDb(path) {
      state.path = path;
      state.name = dbNameOf(path);
      state.view = "tables";
      state.table = null;
      state.error = "";
      state.db = null;
      try {
        const file = await host.fs.readBytes(path);
        const db = openSqlite(file);
        state.db = db;
        const schema = [];
        walkTable(db, 1, schema, Infinity);
        state.meta = {};
        const tables = [];
        for (const [type, name, , rootpage, sql] of schema) {
          if (type === "table" && typeof name === "string" && !name.startsWith("sqlite_")) {
            tables.push(name);
            state.meta[name] = { rootpage: Number(rootpage), sql: typeof sql === "string" ? sql : "" };
          }
        }
        state.tables = tables.sort();
      } catch (err) {
        state.error = `Could not read database: ${errMessage(err)}`;
        state.tables = [];
      }
      render();
    }
    function openTable(name) {
      state.error = "";
      try {
        if (!state.db) throw new Error("No database open");
        const meta = state.meta[name];
        if (!meta) throw new Error("Unknown table");
        const rows = [];
        walkTable(state.db, meta.rootpage, rows, ROW_LIMIT);
        const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
        let columns = parseColumns(meta.sql);
        if (columns.length < width) for (let i = columns.length; i < width; i++) columns.push(`col${i + 1}`);
        else if (width > 0 && columns.length > width) columns = columns.slice(0, width);
        state.table = name;
        state.columns = columns;
        state.rows = rows;
        state.view = "rows";
      } catch (err) {
        state.error = `Read failed: ${errMessage(err)}`;
      }
      render();
    }
    function openRow(index) {
      const row = state.rows[index];
      if (!row) return;
      host.ui.modal({
        type: "vstack",
        gap: 8,
        children: [
          { type: "text", text: `${state.table} \xB7 row ${index + 1}`, weight: "bold", size: "lg" },
          { type: "divider" },
          ...state.columns.map((col, i) => ({ type: "row", label: col, value: cell(row[i]) })),
          { type: "divider" },
          { type: "button", label: "Close", action: "close-modal", variant: "primary" }
        ]
      });
    }
    host.onOpen("openDb", (item) => openDb(item.path));
    host.onUIEvent("open-table", (name) => openTable(String(name)));
    host.onUIEvent("open-row", (index) => openRow(Number(index)));
    host.onUIEvent("back", () => {
      state.view = "tables";
      state.error = "";
      render();
    });
    host.onUIEvent("close-modal", () => host.ui.modal(null));
    host.events.on("app:ready", render);
    render();
  }
});
function errMessage(err) {
  return err instanceof Error ? err.message : String(err);
}
export {
  index_default as default
};
