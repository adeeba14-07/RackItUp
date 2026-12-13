"""Crack detection with a YOLOv8 model exported to ONNX.

Inference runs through ``onnxruntime`` on the CPU. PyTorch and the ultralytics
runtime are deliberately not part of the deployment: torch alone keeps several
hundred megabytes resident, which is what pushed the free Render instance over
its memory ceiling and killed ``/analyze`` mid-request.

Every image is split into a TILES_PER_AXIS x TILES_PER_AXIS grid of overlapping
tiles before inference, because the model was trained on close-ups and misses
cracks in wide shots. Each tile is roughly 38% of the frame, so a crack reaches
the graph at close-up scale; the boxes from all nine tiles are mapped back to
the original image and returned combined.

Before the split, the frame is flattened to greyscale, gamma-corrected, then
equalised with CLAHE (Contrast Limited Adaptive Histogram Equalisation). Wide and
dark shots put most of their detail into a narrow band of grey levels, and a
hairline crack is the first thing lost there; gamma lifts the shadow end of the
curve and CLAHE re-spreads the local contrast, so the crack keeps a clean edge
when it reaches the graph.

Run this file directly to try the model on a single image:

    python backend/vision/detect.py path\\to\\image.jpg

With no argument it falls back to the first image it finds next to ``best.onnx``.
"""

from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

# The exported model sits beside this script, so it works no matter where the
# process is started from.
MODEL_PATH = Path(__file__).resolve().parent / "best.onnx"

# The graph was exported for a fixed 640x640 input.
INPUT_SIZE = 640

# Ultralytics pads the letterboxed image with this grey so the network never
# mistakes padding for real pixels. The ONNX graph was exported from that
# pipeline, so the same value has to be used here.
PAD_VALUE = 114

# Detections below this confidence are dropped. The model was trained on
# close-ups, so a low bar makes it guess on wide shots — boxes over sky, water
# and railings — and those phantom cracks swing the severity buckets. 0.35 keeps
# the boxes the model is actually sure about.
CONFIDENCE_THRESHOLD = 0.35

# The ONNX graph returns raw predictions, so the duplicate boxes that ultralytics
# used to suppress after inference have to be suppressed here. 0.7 is the value
# ultralytics applies by default, so the output matches the .pt model.
NMS_IOU = 0.7

# Neighbouring tiles share this fraction of their own width/height, so a crack
# lying on a tile border is still fully inside at least one crop.
OVERLAP = 0.2

# The image is covered by a TILES_PER_AXIS x TILES_PER_AXIS grid. Three keeps a
# tile at roughly 38% of the frame, which is what turns a wide shot back into
# the close-up scale the model expects. Tiling is the slowest part of /analyze,
# and four pushed a cold Render instance past its deadline, so it stays at three.
TILES_PER_AXIS = 3

# Two tiles that see the same crack report nearly identical boxes; the
# lower-confidence copy is dropped once their IoU reaches this value.
DEDUPE_IOU = 0.5

# Gamma applied before CLAHE. A wide or shadowed frame piles its detail into the
# bottom of the intensity range, where a hairline crack sits within a few grey
# levels of the shadow around it. Gamma > 1 applies the curve ``(v/255) ** (1/gamma)``,
# which stretches that dark end while leaving the highlights alone, so the crack
# separates from its surroundings before CLAHE ever looks at local contrast.
GAMMA = 1.5

# CLAHE settings for the contrast pass run before tiling. The clip limit caps how
# much contrast is invented in a flat region, so sensor noise is not stretched
# into a false edge; 2.0 is the usual starting point for surface inspection. The
# grid is how many regions the histogram is equalised over — 8x8 is OpenCV's
# default, and small regions are what let a shadowed half of a frame brighten
# without washing out the sunlit half.
CLAHE_CLIP_LIMIT = 2.0
CLAHE_GRID = (8, 8)

# Built once at import: cv2.LUT is a byte-table lookup, far cheaper than raising
# every pixel of a multi-megapixel frame to a fractional power.
_GAMMA_LUT = np.array(
    [min(255, int(round(255.0 * (value / 255.0) ** (1.0 / GAMMA)))) for value in range(256)],
    dtype=np.uint8,
)

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}

# The .pt checkpoint carried its label table; an ONNX graph has none, so the name
# is spelled out. This is a single-class model: every box is a crack.
CLASS_NAMES = ("cracks",)

_session: ort.InferenceSession | None = None


def load_model() -> ort.InferenceSession:
    """Load ``best.onnx`` once and reuse it for every later call.

    Neither the graph nor ``onnxruntime`` itself is touched until the first
    analysis. Importing the runtime alone keeps ~30 MB resident, and a process
    that has only answered ``/health`` should not pay that; the session is kept
    in ``_session`` so every later call reuses it.
    """
    global _session
    if _session is None:
        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"ONNX model not found: {MODEL_PATH}")
        import onnxruntime as ort

        _session = ort.InferenceSession(
            str(MODEL_PATH),
            providers=["CPUExecutionProvider"],
        )
    return _session


def _tile_windows(
    width: int,
    height: int,
    overlap: float,
    grid: int = TILES_PER_AXIS,
) -> list[tuple[int, int, int, int]]:
    """Return ``(left, top, right, bottom)`` crops covering the image in an overlapping ``grid`` x ``grid`` layout.

    ``overlap`` is the fraction of a tile shared with its neighbour along an axis:
    0.2 means adjacent tiles overlap by a fifth of their own width, so a crack
    lying on a tile border is still fully inside at least one of them. Each tile
    is therefore ``1 / (grid - (grid - 1) * overlap)`` of the image — 38% of the
    frame for the default 3x3 — which is what turns a wide shot back into the
    close-up scale the model expects. An image too small to split collapses to
    fewer distinct crops rather than producing empty ones.
    """
    grid = max(1, int(grid))
    if grid == 1:
        return [(0, 0, width, height)]

    overlap = min(max(overlap, 0.0), 0.9)
    span = grid - (grid - 1) * overlap
    crop_w = min(width, max(1, round(width / span)))
    crop_h = min(height, max(1, round(height / span)))

    # Tiles start at an even stride so the last one lands exactly on the far edge.
    xs = sorted({round(index * (width - crop_w) / (grid - 1)) for index in range(grid)})
    ys = sorted({round(index * (height - crop_h) / (grid - 1)) for index in range(grid)})

    return [(left, top, left + crop_w, top + crop_h) for top in ys for left in xs]


def _iou(a: list[float], b: list[float]) -> float:
    """Intersection over union of two ``[x1, y1, x2, y2]`` boxes."""
    inter_w = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    inter_h = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    intersection = inter_w * inter_h
    if intersection <= 0.0:
        return 0.0
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - intersection
    return intersection / union if union > 0.0 else 0.0


def _nms(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float) -> list[int]:
    """Indices of the boxes to keep, greedy by descending score."""
    order = np.argsort(scores)[::-1]
    keep: list[int] = []
    while order.size > 0:
        best = int(order[0])
        keep.append(best)
        if order.size == 1:
            break
        rest = order[1:]
        overlaps = np.array([_iou(boxes[best].tolist(), boxes[i].tolist()) for i in rest])
        order = rest[overlaps < iou_threshold]
    return keep


def _letterbox(image: np.ndarray) -> tuple[np.ndarray, float, int, int]:
    """Scale ``image`` into a ``INPUT_SIZE`` square, padding the shorter side.

    Returns the padded RGB canvas plus the scale and padding offsets that turn a
    box in network coordinates back into crop pixels.
    """
    height, width = image.shape[:2]
    scale = min(INPUT_SIZE / width, INPUT_SIZE / height)
    resized_w = max(1, round(width * scale))
    resized_h = max(1, round(height * scale))
    if (resized_w, resized_h) == (width, height):
        resized = image
    else:
        # cv2's bilinear kernel is the one the training pipeline used, so the
        # pixels reaching the graph match what the .pt model was fed.
        resized = cv2.resize(image, (resized_w, resized_h), interpolation=cv2.INTER_LINEAR)

    canvas = np.full((INPUT_SIZE, INPUT_SIZE, 3), PAD_VALUE, dtype=np.uint8)
    pad_x = round((INPUT_SIZE - resized_w) / 2 - 0.1)
    pad_y = round((INPUT_SIZE - resized_h) / 2 - 0.1)
    canvas[pad_y : pad_y + resized_h, pad_x : pad_x + resized_w] = resized
    return canvas, scale, pad_x, pad_y


def _detect_in_crop(
    session: ort.InferenceSession,
    crop: np.ndarray,
    conf: float,
    left: int,
    top: int,
    width: int,
    height: int,
) -> list[dict]:
    """Run one crop through the graph and return its detections in image pixels."""
    canvas, scale, pad_x, pad_y = _letterbox(crop)

    # RGB, 0-1, NCHW — the layout the graph was exported with.
    tensor = canvas.astype(np.float32) / 255.0
    tensor = np.ascontiguousarray(tensor.transpose(2, 0, 1)[None, ...])

    input_name = session.get_inputs()[0].name
    predictions = np.asarray(session.run(None, {input_name: tensor})[0])
    if predictions.ndim == 3:
        predictions = predictions[0]
    # Exported as (4 + classes, anchors); a transposed graph would be the reverse.
    if predictions.shape[0] > predictions.shape[1]:
        predictions = predictions.T

    class_scores = predictions[4:]
    class_ids = class_scores.argmax(axis=0)
    confidences = class_scores.max(axis=0)

    keep = confidences >= conf
    if not keep.any():
        return []

    # The graph emits centre-x, centre-y, width, height; convert to corners.
    centres = predictions[:4, keep].T
    confidences = confidences[keep]
    class_ids = class_ids[keep]

    boxes = np.empty_like(centres)
    boxes[:, 0] = centres[:, 0] - centres[:, 2] / 2
    boxes[:, 1] = centres[:, 1] - centres[:, 3] / 2
    boxes[:, 2] = centres[:, 0] + centres[:, 2] / 2
    boxes[:, 3] = centres[:, 1] + centres[:, 3] / 2

    detections: list[dict] = []
    for index in _nms(boxes, confidences, NMS_IOU):
        x1, y1, x2, y2 = boxes[index]
        # Undo the letterbox, then shift from crop pixels into image pixels.
        # Crops keep the original scale, so no resampling error creeps in.
        x1 = (x1 - pad_x) / scale + left
        y1 = (y1 - pad_y) / scale + top
        x2 = (x2 - pad_x) / scale + left
        y2 = (y2 - pad_y) / scale + top
        class_id = int(class_ids[index])
        detections.append(
            {
                "bbox": [
                    round(min(max(x1, 0.0), width), 2),
                    round(min(max(y1, 0.0), height), 2),
                    round(min(max(x2, 0.0), width), 2),
                    round(min(max(y2, 0.0), height), 2),
                ],
                "confidence": round(float(confidences[index]), 4),
                "class_id": class_id,
                "class_name": CLASS_NAMES[class_id] if class_id < len(CLASS_NAMES) else f"class_{class_id}",
            }
        )
    return detections


def _dedupe(detections: list[dict], iou_threshold: float = DEDUPE_IOU) -> list[dict]:
    """Drop the lower-confidence copy of a crack that two overlapping tiles both reported."""
    kept: list[dict] = []
    for detection in sorted(detections, key=lambda item: item["confidence"], reverse=True):
        if any(
            other["class_id"] == detection["class_id"]
            and _iou(other["bbox"], detection["bbox"]) >= iou_threshold
            for other in kept
        ):
            continue
        kept.append(detection)
    return kept


def _decode_rgb(image_path: Path) -> np.ndarray:
    """Decode ``image_path`` into an RGB array, preferring OpenCV.

    ``cv2.imread`` applies the EXIF orientation and is the fast path. It hands
    back BGR and refuses a few formats PIL handles (16-bit TIFF, CMYK JPEG), so
    those fall back to PIL and are converted to the same RGB order — the graph
    expects RGB, and every crop downstream relies on that.
    """
    frame = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if frame is not None:
        return cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

    with Image.open(image_path) as opened:
        return np.asarray(ImageOps.exif_transpose(opened).convert("RGB"))


def _enhance_contrast(frame: np.ndarray) -> np.ndarray:
    """Lift faint cracks out of a wide or dark frame before it is tiled.

    The frame is flattened to greyscale, gamma-corrected, equalised with CLAHE,
    then expanded back to three channels in RGB order — the order the graph was
    exported with, and the order every crop downstream assumes.

    Gamma runs before CLAHE on purpose: it stretches the shadow end of the curve,
    where a crack in a dark corner sits within a few grey levels of its
    surroundings. Equalising first would spend CLAHE's local range on a histogram
    still piled up against zero, lifting sensor noise as eagerly as the crack.

    Greyscale is deliberate: a crack is a luminance edge, and dropping the colour
    channels means the equalisation spends its whole range on the detail that
    matters instead of splitting it across three correlated channels. The cost is
    that a crack distinguished only by hue, such as rust bleeding from a joint,
    loses that cue.
    """
    grey = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
    brightened = cv2.LUT(grey, _GAMMA_LUT)
    equalised = cv2.createCLAHE(clipLimit=CLAHE_CLIP_LIMIT, tileGridSize=CLAHE_GRID).apply(
        brightened
    )
    return cv2.cvtColor(equalised, cv2.COLOR_GRAY2RGB)


def detect_cracks(
    image_path: str | Path,
    conf: float = CONFIDENCE_THRESHOLD,
    overlap: float = OVERLAP,
    dedupe: bool = True,
    enhance: bool = True,
) -> list[dict]:
    """Run the ONNX model over a TILES_PER_AXIS x TILES_PER_AXIS tile grid and return the combined detections.

    The image is split into nine crops that share ``overlap`` of their width with
    their neighbours, every crop is run through the model, and the resulting
    boxes are shifted back into original-image pixels. Tiling is what lets the
    model see a crack on a wide shot at the size it was trained on.

    Args:
        image_path: Path to the image to inspect.
        conf: Minimum confidence for a detection to be kept.
        overlap: Fraction of a tile shared with its neighbour along each axis.
        dedupe: Drop boxes that two overlapping tiles reported for the same crack.
        enhance: Run the greyscale + gamma + CLAHE pass before tiling. Turning it off
            feeds the original colour frame, which is worth comparing against on
            an image whose cracks are already high-contrast.

    Returns:
        A list with one dict per detected crack:

            {
                "bbox": [x1, y1, x2, y2],   # original-image pixels, top-left / bottom-right
                "confidence": 0.1,         # 0.0 - 1.0
                "class_id": 0,
                "class_name": "cracks",
            }

        The list is empty when nothing is found.
    """
    image_path = Path(image_path)
    if not image_path.is_file():
        raise FileNotFoundError(f"Image not found: {image_path}")

    session = load_model()

    # One decode for the whole frame; the nine tiles are then cropped out of it
    # with OpenCV indexing, which is a numpy view rather than a second decode.
    frame = _decode_rgb(image_path)
    # Enhancement runs on the whole frame, not per tile: CLAHE adapts to the
    # regions it is given, so equalising each tile separately would give
    # neighbouring tiles different brightness for the same stretch of wall and
    # make the merged boxes disagree.
    if enhance:
        frame = _enhance_contrast(frame)
    height, width = frame.shape[:2]

    detections: list[dict] = []
    for left, top, right, bottom in _tile_windows(width, height, overlap):
        # cv2.resize wants a contiguous buffer, and a slice is a strided view.
        crop = np.ascontiguousarray(frame[top:bottom, left:right])
        detections.extend(_detect_in_crop(session, crop, conf, left, top, width, height))

    return _dedupe(detections) if dedupe else detections


def _find_sample_image() -> Path | None:
    """Pick the first image sitting next to the weights, if there is one."""
    for path in sorted(MODEL_PATH.parent.iterdir()):
        if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES:
            return path
    return None


if __name__ == "__main__":
    if len(sys.argv) > 1:
        image = Path(sys.argv[1])
    else:
        image = _find_sample_image()
        if image is None:
            sys.exit(f"Usage: python {Path(__file__).name} <image_path>\nNo sample image found in {MODEL_PATH.parent}")

    print(f"Model : {MODEL_PATH}")
    print(f"Image : {image}")

    cracks = detect_cracks(image)

    print(f"Found {len(cracks)} detection(s)")
    for index, crack in enumerate(cracks, start=1):
        x1, y1, x2, y2 = crack["bbox"]
        print(
            f"  {index}. {crack['class_name']} "
            f"conf={crack['confidence']:.2%} "
            f"bbox=({x1:.0f}, {y1:.0f}) -> ({x2:.0f}, {y2:.0f})"
        )
