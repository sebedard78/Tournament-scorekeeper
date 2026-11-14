/**
 * The sponsor's logo, kept with the rest of the setup on this device.
 *
 * localStorage holds a few megabytes at most and the settings live in the same
 * key as a tournament number, so an eleven-megapixel photograph straight off a
 * camera roll would not fit. Every logo is therefore drawn down to a size a
 * leaderboard can use before it is stored.
 */

const MAX_WIDTH = 640;
const MAX_HEIGHT = 320;

/** How long a data URL this key will take before it is worth compressing. */
const LIMIT = 400_000;

export async function readLogo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("That file is not an image — choose a PNG, JPG or WebP.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("That image is too large — choose one under 8 MB.");
  }

  const source = await load(file);
  const width = "width" in source ? source.width : 0;
  const height = "height" in source ? source.height : 0;
  if (!width || !height) throw new Error("This browser could not read that image.");

  const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not read that image.");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (source instanceof ImageBitmap) source.close();

  // A logo usually has transparency, which only PNG keeps; a photograph of one
  // is smaller as JPEG, so the heavy case takes that instead.
  const png = canvas.toDataURL("image/png");
  return png.length <= LIMIT ? png : canvas.toDataURL("image/jpeg", 0.82);
}

async function load(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fall through to the <img> path below.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
