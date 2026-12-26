# Known Issues & Honest Limitations

1. **Sarvam Live API Calls Await `SARVAM_API_KEY` in `.env`:**
   - Per the repository's credential workflow, `.env` leaves `SARVAM_API_KEY` unset until final user key configuration. Endpoints (`Saaras Realtime`, `Sarvam 105B Conversations`, `Instant Voice Cloning`, `Bulbul`) are verified structurally against `sarvamai==0.1.52` and official docs; live cloud execution fails cleanly with setup instructions until your key is placed in `.env`.
2. **Instant Voice Cloning Beta Constraints:**
   - Sarvam marks Instant Voice Cloning as **Beta** (`POST /voices/create` & `/voices/clone/ws`), capped at 12 Indic/English languages, max 50 saved voices on Starter accounts, and requiring clean single-speaker reference clips (`>= 5s`, best at `10–15s`). Real API errors, latency, and quota responses (`402`/`429`) surface explicitly to the UI with retry controls.
3. **Turn-Based Streaming vs. True Simultaneous Full-Duplex Audio:**
   - Real-time voice calls stream `16 kHz linear16` PCM continuously to Saaras Realtime and play `22.05 kHz linear16` PCM chunks back with `vad.speech_start` / button barge-in cancellation. Acoustic overlap is turn-based rather than full-duplex telephony echo-cancelled blending.
4. **Non-WAV Duration Inspection & EXIF Metadata Scope:**
   - Local pre-upload clarity/duration checks inspect PCM `.wav` headers directly via Python's `wave` module. `.mp3`/`.webm`/`.m4a` clips bypass local duration metadata until uploaded to Sarvam endpoints.
   - Photo metadata extraction reads PNG `IHDR`, WebP `VP8X`, and JPEG `SOF`/`EXIF` dimensions, camera model, and `DateTimeOriginal` locally with stdlib; PNG/WebP camera EXIF chunks are left blank when absent rather than invented.
5. **AudioWorklet Context & Microphone Constraints:**
   - Real-time PCM capture prefers `AudioWorkletNode` (`/pcm-capture-worklet.js`) and falls back gracefully to `ScriptProcessorNode` in constrained browsers without crashing. Live microphone testing requires an interactive browser audio device and `SARVAM_API_KEY`.
6. **Local Single-Family Persistence:**
   - Uses local SQLite (`smritiya.db` with FTS5) and filesystem storage without multi-user login accounts; production multi-tenant deployment should add user authentication, PostgreSQL FTS, and encrypted cloud storage.
