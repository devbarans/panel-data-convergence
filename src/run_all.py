"""Prepare the data, fit the models, and build the figures and report.

Usage (from the repository root):  python src/run_all.py
To rebuild the slides afterwards:   npm ci && npm run slides
To build the poster afterwards:    python src/build_poster.py
"""
import subprocess
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent
STEPS = [
    "prepare_data.py",
    "models.py",
    "ml_models.py",
    "ml_inference.py",
    "figures.py",
    "build_report.py",
]

for step in STEPS:
    print(f"\n=== {step} ===")
    result = subprocess.run([sys.executable, str(SRC / step)])
    if result.returncode != 0:
        sys.exit(result.returncode)
print("\nDone. Outputs: outputs/, report/panel_data_report.pdf")
