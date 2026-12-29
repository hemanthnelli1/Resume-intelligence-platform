"""Gunicorn configuration for the existing native Render service."""

import os
import secrets

workers = 1
threads = 4
timeout = 120

# Existing native services may not yet have an explicit signing key.
# Generate it once in the master so recycled workers agree on sessions.
if os.getenv("RENDER") == "true" and not os.getenv("SECRET_KEY"):
    os.environ["SECRET_KEY"] = secrets.token_hex(32)
