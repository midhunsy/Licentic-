// Phone photos and screenshots are often 3–10 MB: send them at a sensible size instead.
// The longest side becomes at most 1600 px; screenshots stay PNG when small enough, photos
// become JPEG. Returns { name, data } with data as a data URL.
const MAX_SIDE = 1600;

export const shrinkImage = (file, { maxSide = MAX_SIDE, quality = 0.85 } = {}) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      // JPEG has no transparency: paint a white background first
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const keepPng = file.type === "image/png" && file.size < 1.5 * 1024 * 1024 && scale === 1;
      const type = keepPng ? "image/png" : "image/jpeg";
      const base = String(file.name || "screenshot").replace(/\.[^.]+$/, "") || "screenshot";
      resolve({ name: `${base}.${keepPng ? "png" : "jpg"}`, data: keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL(type, quality) });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name || "This image"} can't be read here. Please send a PNG or JPEG screenshot.`));
    };
    img.src = url;
  });
