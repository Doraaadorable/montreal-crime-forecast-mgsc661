#!/usr/bin/env bash
# Build the submission zip: the course analysis, its data and outputs, nothing else.
# Usage: bash course/package/build_package.sh OUT_DIR
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:?output directory}"
NAME=MGSC661_Group6_Code
STAGE="$OUT/$NAME"
rm -rf "$STAGE" "$OUT/$NAME.zip"
mkdir -p "$STAGE"/{src,tests,results,figures,course}
cd "$ROOT"
cp course/package/README.md requirements.txt "$STAGE/"
cp src/course_*.py src/{data,backtest,count_models,hierarchy,significance,monitoring,planning,figures}.py "$STAGE/src/"
cp tests/conftest.py tests/test_course.py "$STAGE/tests/"
cp -r data "$STAGE/"
cp results/*.csv results/backtest_forecasts.parquet "$STAGE/results/"
cp -r results/course "$STAGE/results/"
cp -r figures/course "$STAGE/figures/"
cp figures/fig3_coverage_by_year.png "$STAGE/figures/"
mkdir -p "$STAGE/course/r" && cp -r course/r/* "$STAGE/course/r/"
cp LICENSE "$STAGE/"
find "$STAGE" -name __pycache__ -prune -exec rm -rf {} +
(cd "$OUT" && zip -qr "$NAME.zip" "$NAME")
echo "$OUT/$NAME.zip"
