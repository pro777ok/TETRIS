#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${CC2_REPO_URL:-https://github.com/chouhy/cold-clear-2.git}"
VENDOR_DIR="./vendor/cold-clear-2"

mkdir -p ./vendor ./bin

if [ ! -d "$VENDOR_DIR/.git" ]; then
  echo "Cloning $REPO_URL into $VENDOR_DIR..."
  git clone --depth 1 "$REPO_URL" "$VENDOR_DIR"
else
  echo "Updating existing repository in $VENDOR_DIR..."
  git -C "$VENDOR_DIR" pull --ff-only || true
fi

echo "Building cold-clear-2 in release mode..."
cargo build --release --manifest-path "$VENDOR_DIR/Cargo.toml"

# Detect compiled binary name
BIN_PATH=""
for candidate in \
  "$VENDOR_DIR/target/release/cold-clear-2" \
  "$VENDOR_DIR/target/release/cold_clear_2" \
  "$VENDOR_DIR/target/release/cold-clear-2.exe" \
  "$VENDOR_DIR/target/release/cold_clear_2.exe"; do
  if [ -f "$candidate" ]; then
    BIN_PATH="$candidate"
    break
  fi
done

if [ -z "$BIN_PATH" ]; then
  echo "Could not auto-detect binary in $VENDOR_DIR/target/release/."
  ls -la "$VENDOR_DIR/target/release/"
  exit 1
fi

cp "$BIN_PATH" ./bin/cold-clear-2
chmod +x ./bin/cold-clear-2
echo "Ready: ./bin/cold-clear-2"
