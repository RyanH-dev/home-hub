#!/bin/bash
# Waits for the Home Hub server (run separately via home-hub.service) to be
# ready, then launches Chromium kiosk. Not yet wired into systemd — run
# manually when ready to test full kiosk mode.

set -e

# 1. Wait up to 30 s for the server to answer
for i in $(seq 1 30); do
  curl -sf http://localhost:3000 > /dev/null 2>&1 && break
  sleep 1
done

# 2. Wait up to 30 s for the graphical session (X11 or Wayland socket) to be ready
for i in $(seq 1 30); do
  [ -e /tmp/.X11-unix/X0 ] && break
  ls "${XDG_RUNTIME_DIR:-/run/user/1000}"/wayland-* > /dev/null 2>&1 && break
  sleep 1
done

# Detect the actual Wayland socket name (session number can vary across boots)
WAYLAND_SOCK=$(ls "${XDG_RUNTIME_DIR:-/run/user/1000}"/wayland-*.lock 2>/dev/null | head -1)
if [ -n "$WAYLAND_SOCK" ]; then
  export WAYLAND_DISPLAY="$(basename "${WAYLAND_SOCK%.lock}")"
fi

# 3. Rotate the display to portrait (labwc / Wayland).
#    The official 7" touchscreen is output DSI-1; --transform 90 stands it up
#    vertically and touch input follows the rotation. Harmless no-op if wlr-randr
#    is missing or the output name differs. Change 90 → 270 to flip 180°.
if command -v wlr-randr >/dev/null 2>&1; then
  wlr-randr --output DSI-1 --transform 90 --scale 0.96 2>/dev/null || true
fi

# 4. Disable screen blanking / DPMS (X11)
xset s off    2>/dev/null || true
xset -dpms    2>/dev/null || true
xset s noblank 2>/dev/null || true

# 5. Launch Chromium in kiosk mode.
#    --password-store=basic stops Chromium prompting to unlock the gnome-keyring
#    on every launch (there are no real secrets to protect on the kiosk).
exec chromium \
  --kiosk \
  --force-device-scale-factor=1 \
  --disable-features=WaylandFractionalScaleV1 \
  --password-store=basic \
  --noerrdialogs \
  --disable-infobars \
  --no-first-run \
  --disable-session-crashed-bubble \
  --disable-restore-session-state \
  --check-for-update-interval=31536000 \
  http://localhost:3000
