from PIL import Image, ImageDraw

BLUE = (10, 132, 255)
STRIPS = [((126, 87, 194), 1.00), ((67, 160, 71), 0.72), ((229, 57, 53), 0.88)]


def draw_icon(size):
    s = size * 4                       # disegno ingrandito, poi riduco (bordi più morbidi)
    img = Image.new("RGB", (s, s), BLUE)
    d = ImageDraw.Draw(img)

    m = int(s * 0.17)                  # margine della scheda bianca
    d.rounded_rectangle([m, m, s - m, s - m], radius=int(s * 0.09), fill="white")

    inner = int(s * 0.07)              # margine interno alla scheda
    x0, x1 = m + inner, s - m - inner
    sh = int(s * 0.10)                 # altezza di ogni striscia
    gap = int(s * 0.07)
    total = 3 * sh + 2 * gap
    y = (s - total) // 2
    for color, frac in STRIPS:
        d.rounded_rectangle([x0, y, x0 + int((x1 - x0) * frac), y + sh], radius=sh // 2, fill=color)
        y += sh + gap

    return img.resize((size, size), Image.LANCZOS)


for name, size in [("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)]:
    draw_icon(size).save(name)
    print("creato", name)