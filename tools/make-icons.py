"""Draw Ringer's icons and header logo from NHPA's shield.

Run from ringer/:  python3 tools/make-icons.py

`tools/nhpa-logo.png` is the association's current logo (the shield from
horseshoepitching.com). Everything the app ships is cut from it here, so the
header, the icons and the toolbar tile cannot drift apart.

The shield is supplied on white. The white is flooded away from the corners —
the shield's outline is closed, so nothing inside it is touched — and what is
left is set on the app's near-black.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

BG = (11, 15, 20)
ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "tools" / "nhpa-logo.png"
OUT = ROOT / "public"


def shield_without_white(source: Image.Image, tolerance: int = 32) -> Image.Image:
    """The shield cropped tight, with the paper it was drawn on removed."""
    rgb = source.convert("RGB")
    white = Image.new("RGB", rgb.size, (255, 255, 255))
    box = ImageChops.difference(rgb, white).getbbox()
    if box:
        rgb = rgb.crop(box)

    # Flood the outside to a colour that cannot appear in the logo, then drop it.
    sentinel = (255, 0, 255)
    work = rgb.copy()
    width, height = work.size
    for corner in ((0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1)):
        ImageDraw.floodfill(work, corner, sentinel, thresh=tolerance)

    art = Image.new("RGBA", work.size, (0, 0, 0, 0))
    src = work.load()
    dst = art.load()
    for y in range(height):
        for x in range(width):
            pixel = src[x, y]
            if pixel == sentinel:
                continue
            dst[x, y] = (pixel[0], pixel[1], pixel[2], 255)
    return art.crop(art.getbbox() or (0, 0, width, height))


def icon(shield: Image.Image, size: int, *, maskable: bool = False) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    # A maskable icon is cropped to whatever shape the launcher likes, so it is
    # drawn edge to edge with the mark kept inside the safe circle.
    radius = 0 if maskable else round(size * 0.22)
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=BG + (255,))

    share = 0.62 if maskable else 0.84
    height = round(size * share)
    width = max(1, round(shield.width * height / shield.height))
    art = shield.resize((width, height), Image.LANCZOS)
    image.alpha_composite(art, ((size - width) // 2, (size - height) // 2))
    return image


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    shield = shield_without_white(Image.open(SOURCE))
    print("shield", shield.size)

    # The header logo: a little over twice the size it is drawn at.
    header_height = 104
    header_width = round(shield.width * header_height / shield.height)
    header = shield.resize((header_width, header_height), Image.LANCZOS)
    header.save(OUT / "nhpa-logo.png")

    icon(shield, 192).save(OUT / "icon-192.png")
    icon(shield, 512).save(OUT / "icon-512.png")
    icon(shield, 512, maskable=True).save(OUT / "icon-maskable-512.png")

    # iOS tiles the home screen with this and renders it without transparency.
    apple = Image.new("RGB", (180, 180), BG)
    art = icon(shield, 180).convert("RGBA")
    apple.paste(art, (0, 0), art)
    apple.save(OUT / "apple-touch-icon.png")

    for name in (
        "nhpa-logo.png",
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-512.png",
        "apple-touch-icon.png",
    ):
        print(name, (OUT / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main()
