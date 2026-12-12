"""Draw a widescreen title card from a graded frame of the trailer."""

from edit import finished
from graphics import (
    H, W, canvas, cv2, dot, gold, icon, ink, label, np, palette,
    path, rect, resolve, skia, snow, alpha, stripe
)
from pathlib import Path


def poster(k=1116):
    background = cv2.warpAffine(
        finished(k),
        np.array([[1.08, 0.0, 304.0], [0.0, 1.08, -38.0]]),
        (W, H),
        flags=cv2.INTER_LANCZOS4,
        borderMode=cv2.BORDER_REPLICATE,
    )
    frame, c = canvas(background)
    shade = skia.GradientShader.MakeLinear(
        [(220, 510), (1190, 518)],
        [alpha(0x080D14, a) for a in [1, 0.91, 0.703, 0.329, 0]],
        [0.0, 0.2, 0.47, 0.736, 1],
    )
    c.drawRect(rect(0, 0, W, H), skia.Paint(Shader=shade))
    icon(c, 166, 174, 98)
    for i, col in enumerate(palette):
        dot(c, 259 + i * 31, 174, 8.1, col)
    label(c, "NYC Subway", 105, 490, 134, 809, snow, 1, -0.058)
    label(c, "Simulator", 105, 646, 149, 809, gold, 1, -0.058)
    stripe(c, 119, 795, 519, 795, 2.5, 0x8FA1B0, 0.418)
    c.drawPath(path([(121, 865), (121, 910), (158, 887)]).close(), ink(gold))
    end = label(c, "Official trailer", 189, 903, 49, 660, snow, 1, -0.031)
    label(c, "00:54", end + 44, 901, 34, 0, 0xBFCCD9, 1, -0.024)
    return resolve(frame)


if __name__ == "__main__":
    out = Path(__file__).with_name("poster.jpg")
    if not cv2.imwrite(str(out), poster()[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 95]):
        raise IOError(out)
