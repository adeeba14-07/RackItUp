"""Raw-output diagnostic for vision/best.pt.

Runs a single prediction with a very low confidence threshold and dumps the
untouched ultralytics result objects, so we can tell whether the model is
producing anything at all before any filtering happens.

    python debug_predict.py [image_path]
"""

from __future__ import annotations

import sys
from pathlib import Path

import ultralytics
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "vision" / "best.pt"
IMAGE_PATH = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "test2.jpg")

CONF = float(sys.argv[2]) if len(sys.argv) > 2 else 0.01


def main() -> None:
    print(f"ultralytics : {ultralytics.__version__}")
    print(f"model       : {MODEL_PATH}  (exists={MODEL_PATH.is_file()})")
    print(f"image       : {IMAGE_PATH}  (exists={IMAGE_PATH.is_file()})")
    print()

    if not MODEL_PATH.is_file():
        sys.exit("Model weights not found.")
    if not IMAGE_PATH.is_file():
        sys.exit("Image not found.")

    model = YOLO(str(MODEL_PATH))
    print(f"model.task  : {model.task}")
    print(f"model.names : {model.names}")

    ckpt = getattr(model, "ckpt", None) or {}
    for key in ("date", "version", "epoch", "best_fitness", "train_args"):
        if key in ckpt:
            print(f"ckpt.{key:<12}: {ckpt[key]}")
    print()

    # conf=CONF, everything else left at the library defaults.
    results = model.predict(source=str(IMAGE_PATH), conf=CONF, verbose=False)

    print("=" * 70)
    print("RAW results (type: %s, len: %d)" % (type(results).__name__, len(results)))
    print("=" * 70)
    print(results)
    print()

    for index, result in enumerate(results):
        print("-" * 70)
        print(f"result[{index}]")
        print(f"  orig_shape : {result.orig_shape}")
        print(f"  speed      : {result.speed}")
        print(f"  names      : {result.names}")
        print(f"  boxes      : {None if result.boxes is None else len(result.boxes)}")

        if result.boxes is not None:
            print(f"  boxes.data : shape={tuple(result.boxes.data.shape)}")
            print(f"  boxes.data tensor:\n{result.boxes.data}")
            if len(result.boxes):
                print(f"  xyxy       : {result.boxes.xyxy.tolist()}")
                print(f"  conf       : {result.boxes.conf.tolist()}")
                print(f"  cls        : {result.boxes.cls.tolist()}")

        # Ultralytics >= 8.3 exposes the raw, pre-NMS prediction tensor.
        if getattr(result, "boxes", None) is None or len(result.boxes) == 0:
            print("  NOTE: zero boxes after NMS - see the pre-NMS dump below.")

        print(f"  masks      : {getattr(result, 'masks', None)}")
        print(f"  keypoints  : {getattr(result, 'keypoints', None)}")
        print(f"  probs      : {getattr(result, 'probs', None)}")
    print("-" * 70)


if __name__ == "__main__":
    main()
