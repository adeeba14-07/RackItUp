"""Crack detection with a YOLOv8 model.

Run this file directly to try the model on a single image:

    python vision/detect.py path\\to\\image.jpg

With no argument it falls back to the first image it finds next to ``best.pt``.
"""

from __future__ import annotations

import sys
from pathlib import Path

from ultralytics import YOLO

# The weights sit beside this script, so it works no matter where it is run from.
MODEL_PATH = Path(__file__).resolve().parent / "best.pt"

# Detections below this confidence are dropped.
CONFIDENCE_THRESHOLD = 0.25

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


def detect_cracks(image_path: str | Path, conf: float = CONFIDENCE_THRESHOLD) -> list[dict]:
    """Run YOLOv8 inference on one image and return its crack detections.

    Args:
        image_path: Path to the image to inspect.
        conf: Minimum confidence for a detection to be kept.

    Returns:
        A list with one dict per detected crack:

            {
                "bbox": [x1, y1, x2, y2],   # pixel coordinates, top-left / bottom-right
                "confidence": 0.87,         # 0.0 - 1.0
                "class_id": 0,
                "class_name": "crack",
            }

        The list is empty when nothing is found.
    """
    image_path = Path(image_path)
    if not image_path.is_file():
        raise FileNotFoundError(f"Image not found: {image_path}")

    model = load_model()
    results = model.predict(source=str(image_path), conf=conf, verbose=False)

    detections: list[dict] = []
    for result in results:
        names = result.names
        for box in result.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            class_id = int(box.cls[0])
            class_name = names[class_id] if isinstance(names, (list, tuple)) else names.get(class_id, str(class_id))
            detections.append(
                {
                    "bbox": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
                    "confidence": round(float(box.conf[0]), 4),
                    "class_id": class_id,
                    "class_name": class_name,
                }
            )

    return detections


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
