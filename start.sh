#!/bin/bash
# Starts the Home Hub server. Run once after setup to verify everything works.
# In production, the systemd service (home-hub.service) handles this automatically.

set -e
cd "$(dirname "$0")/server"
exec node index.js
