"""Crack detection with a YOLOv8 model.

Every image is split into four overlapping quadrants before inference, because
the model was trained on close-ups and misses cracks in wide shots. The boxes
from all quadrants are mapped back to the original image and returned combined.

Run this file directly to try the model on a single image:

    python vision/detect.py path\\to\\image.jpg

With no argument it falls back to the first image it finds next to ``best.pt``.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from ultralytics import YOLO

# The weights sit beside this script, so it works no matter where it is run from.
MODEL_PATH = Path(__file__).resolve().parent / "best.pt"

# Detections below this confidence are dropped. The model was trained on
# close-ups, so a low bar makes it guess on wide shots — boxes over sky, water
# and railings — and those phantom cracks swing the severity buckets. 0.35 keeps
# the boxes the model is actually sure about.
CONFIDENCE_THRESHOLD = 0.35

# Each quadrant covers half the image plus this much shared overlap, so a crack
# lying on a quadrant border is still fully inside at least one crop.
OVERLAP = 0.2

# Two quadrants that see the same crack report nearly identical boxes; the
# lower-confidence copy is dropped once their IoU reaches this value.
DEDUPE_IOU = 0.5

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}

_model: YOLO | None = None


def load_model() -> YOLO:
    """Load ``best.pt`` once and reuse it for every later call."""
    global _model
    if _model is None:
        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"YOLOv8 weights not found: {MODEL_PATH}")
        _model = YOLO(str(MODEL_PATH))
    return _model


def _quadrant_windows(width: int, height: int, overlap: float) -> list[tuple[int, int, int, int]]:
    """Return ``(left, top, right, bottom)`` crops covering the image in four overlapping quadrants.

    ``overlap`` is the fraction of the image width/height shared by neighbouring
    quadrants: 0.2 means each crop is 60% of the image wide and the two columns
    overlap over the middle 20%, giving top-left, top-right, bottom-left and
    bottom-right. A tiny image collapses to fewer distinct crops.
    """
    overlap = min(max(overlap, 0.0), 0.9)
    crop_w = min(width, max(1, round(width * (1 + overlap) / 2)))
    crop_h = min(height, max(1, round(height * (1 + overlap) / 2)))

    xs = sorted({0, width - crop_w})
    ys = sorted({0, height - crop_h})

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


def _dedupe(detections: list[dict], iou_threshold: float = DEDUPE_IOU) -> list[dict]:
    """Drop the lower-confidence copy of a crack that two overlapping quadrants both reported."""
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


def detect_cracks(
    image_path: str | Path,
    conf: float = CONFIDENCE_THRESHOLD,
    overlap: float = OVERLAP,
    dedupe: bool = True,
) -> list[dict]:
    """Run YOLOv8 over four overlapping quadrants and return the combined crack detections.

    The image is split into top-left, top-right, bottom-left and bottom-right
    crops that share ``overlap`` of the image, every crop is run through the
    model, and the resulting boxes are shifted back into original-image pixels.

    Args:
        image_path: Path to the image to inspect.
        conf: Minimum confidence for a detection to be kept.
        overlap: Fraction of the image width/height shared by neighbouring quadrants.
        dedupe: Drop boxes that two overlapping quadrants reported for the same crack.

    Returns:
        A list with one dict per detected crack:

            {
                "bbox": [x1, y1, x2, y2],   # original-image pixels, top-left / bottom-right
                "confidence": 0.1,         # 0.0 - 1.0
                "class_id": 0,
                "class_name": "crack",
            }

        The list is empty when nothing is found.
    """
    image_path = Path(image_path)
    if not image_path.is_file():
        raise FileNotFoundError(f"Image not found: {image_path}")

    model = load_model()

    with Image.open(image_path) as opened:
        image = ImageOps.exif_transpose(opened).convert("RGB")
    width, height = image.size

    windows = _quadrant_windows(width, height, overlap)
    # ultralytics expects BGR numpy arrays, so flip the RGB channels of each crop.
    crops = [np.ascontiguousarray(np.asarray(image.crop(window))[:, :, ::-1]) for window in windows]

    detections: list[dict] = []
    for (left, top, _, _), result in zip(windows, model.predict(source=crops, conf=conf, verbose=False)):
        names = result.names
        for box in result.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            class_id = int(box.cls[0])
            class_name = names[class_id] if isinstance(names, (list, tuple)) else names.get(class_id, str(class_id))
            detections.append(
                {
                    # Crops keep the original scale, so shifting by the crop
                    # origin turns crop coordinates back into image coordinates.
                    "bbox": [
                        round(min(max(x1 + left, 0.0), width), 2),
                        round(min(max(y1 + top, 0.0), height), 2),
                        round(min(max(x2 + left, 0.0), width), 2),
                        round(min(max(y2 + top, 0.0), height), 2),
                    ],
                    "confidence": round(float(box.conf[0]), 4),
                    "class_id": class_id,
                    "class_name": class_name,
                }
            )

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
