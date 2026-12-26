# Known Issues & Honest Limitations

1. **Sarvam Key Storage & Rotation Discipline:**
   - During development, `SARVAM_API_KEY` lives strictly server-side inside gitignored `backend/.env` (loaded first by `backend/app/config.py`) and is never bundled into frontend code or committed to Git. Always rotate any key shared in temporary build logs or chats immediately via Sarvam Indus.
2. **Instant Voice Cloning Beta Constraints:**
   - Sarvam marks Instant Voice Cloning as **Beta** (`POST /voices/create` & `/voices/clone/ws`), scoped to 12 Indic/English languages, starter account voice limits, and requiring clean single-speaker reference clips (`>= 5s`, optimal `10–15s`). Client-side Web Audio validation surfaces duration/RMS/clipping guidance in Step 3 before upload; API failures or quota limits surface explicitly with retry controls.
3. **Turn-Based Streaming vs. Simultaneous Telephony Duplex:**
   - Real-time calls stream `16 kHz linear16` PCM continuously to Saaras Realtime and stream `22.05 kHz linear16` PCM playback back with VAD silence detection and barge-in cancellation.
4. **Media Duration & EXIF Scope:**
   - Local pre-upload WAV inspection reads PCM headers directly with Python's `wave` module; non-WAV codecs rely on browser `decodeAudioData` inspection in Step 3 and Sarvam's server checks on submission. Image EXIF reader parses PNG `IHDR`, WebP `VP8X`, and JPEG `SOF`/`EXIF` cleanly without fabricating missing metadata.
5. **Interactive Hardware Demo Recording:**
   - Automated headless runs on this host lack standalone `ffmpeg`, `ffprobe`, `obs64`, `playwright` CLI, loopback audio virtual sinks, and interactive OS microphone capture prompts. Recording a live screen+microphone demo (`artifacts/demo/`, gitignored) requires running Chrome/Edge or OBS interactively on the desktop with mic/tab audio enabled.
6. **Single-Family Local Auth Scope:**
   - Uses local SQLite (`smritiya.db` with FTS5) and filesystem storage for local family deployments; multi-tenant cloud hosting should add authentication middleware and object storage.
