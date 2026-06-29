// ../node_modules/@mutka-explorer/module/index.js
var defineModule = (def) => def;

// src/index.ts
var index_default = defineModule({
  id: "com.image-dimensions",
  name: "Image Dimensions",
  version: "1.0.0",
  description: "Add a column reporting each image's pixel size, read from its header bytes.",
  icon: "data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%3E%3Crect%20width%3D'24'%20height%3D'24'%20rx%3D'6'%20fill%3D'%232bb673'%2F%3E%3Crect%20x%3D'5'%20y%3D'6'%20width%3D'14'%20height%3D'12'%20rx%3D'1.6'%20stroke%3D'%23fff'%20stroke-width%3D'1.5'%20fill%3D'none'%2F%3E%3Ccircle%20cx%3D'9'%20cy%3D'10'%20r%3D'1.3'%20fill%3D'%23fff'%2F%3E%3Cpath%20d%3D'M6%2016l3.5-3.5L12%2015l2.5-2.5L18%2016'%20stroke%3D'%23fff'%20stroke-width%3D'1.4'%20fill%3D'none'%20stroke-linecap%3D'round'%20stroke-linejoin%3D'round'%2F%3E%3C%2Fsvg%3E",
  author: { name: "Ilian", github: "ilianAZZ" },
  tags: ["images", "media", "column"],
  permissions: ["fs:read"],
  columns: [
    {
      id: "img.dim",
      label: "Dimensions",
      width: 110,
      align: "end",
      cellMatch: { extensions: ["png", "gif", "jpg", "jpeg"] }
    }
  ],
  setup(host) {
    host.onColumn("img.dim", async (item) => {
      const bytes = await host.fs.readBytes(item.path);
      const size = parseImageSize(bytes);
      return size ? { text: `${size.w} \xD7 ${size.h}` } : null;
    });
  }
});
function parseImageSize(b) {
  if (b.length >= 24 && b[0] === 137 && b[1] === 80) {
    return { w: u32(b, 16), h: u32(b, 20) };
  }
  if (b.length >= 10 && b[0] === 71 && b[1] === 73 && b[2] === 70) {
    return { w: b[6] | b[7] << 8, h: b[8] | b[9] << 8 };
  }
  if (b.length >= 4 && b[0] === 255 && b[1] === 216) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 255) {
        i++;
        continue;
      }
      const marker = b[i + 1];
      if (marker >= 192 && marker <= 207 && marker !== 196 && marker !== 200 && marker !== 204) {
        return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8] };
      }
      i += 2 + (b[i + 2] << 8 | b[i + 3]);
    }
  }
  return null;
}
function u32(b, o) {
  return b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3];
}
export {
  index_default as default
};
