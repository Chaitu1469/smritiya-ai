# Known Issues & Honest Limitations

1. **Live Sarvam API Verification Pending User Key:**
   - Per project workflow, `SARVAM_API_KEY` will be added to `.env` after application development is complete. Live API execution of `Saaras`, `Sarvam 105B`, `Content Studio Instant Voice Cloning`, and `Bulbul` must be verified with `scripts/verify_sarvam_apis.py` and `pytest tests/test_sarvam_live.py` once the key is added.
2. **Non-WAV Uploads Without Local `ffmpeg`:**
   - Browser microphone recordings produce native 16 kHz `.wav` files whose duration is measured directly in Python (`wave`). Uploaded `.mp3`/`.webm`/`.m4a` files longer than 30 seconds have `duration_seconds=None` initially; `saaras_service.py` handles this by falling back to the Saaras Batch API if the 30-second REST endpoint rejects the clip for duration.
3. **PowerShell Script Execution Policy on Windows:**
   - On Windows systems where PowerShell blocks `npm.ps1`, invoke `npm.cmd` (or `npm run dev` via `cmd` / root `scripts/dev.py`, which automatically picks `npm.cmd`).
4. **Windows Sandbox Asyncio Socket Restriction:**
   - Inside restricted Windows sandboxes, Starlette's `TestClient` hangs due to `socket.socketpair()`. `tests/test_backend_api.py` uses `httpx.ASGITransport` cleanly; running tests in standard non-sandboxed PowerShell works normally.
5. **Single-User Local SQLite Persistence:**
   - SQLite is configured for local single-family usage without multi-tenant authentication. Hosted deployment would require adding user auth and object storage.
