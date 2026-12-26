# Known Issues & Honest Limitations

1. **Sarvam Live API Calls Await `SARVAM_API_KEY` in `.env`:**
   - Per the repository's credential workflow, `.env` leaves `SARVAM_API_KEY` unset until final user key configuration. Endpoints (`Saaras Realtime`, `Sarvam 105B Conversations`, `Instant Voice Cloning`, `Bulbul`) are verified structurally against `sarvamai==0.1.52` and official docs; live cloud execution fails cleanly with setup instructions until your key is placed in `.env`.
2. **Instant Voice Cloning Beta Constraints:**
   - Sarvam marks Instant Voice Cloning as **Beta** (`POST /voices/create` & `/voices/clone/ws`), capped at 12 Indic/English languages, max 50 saved voices on Starter accounts, and requiring clean single-speaker reference clips (`>= 5s`, best at `10–15s`). Real API errors, latency, and quota responses (`402`/`429`) surface explicitly to the UI with retry controls.
3. **Turn-Based Streaming vs. True Simultaneous Full-Duplex Audio:**
   - Real-time voice calls stream `16 kHz linear16` PCM continuously to Saaras Realtime and play `22.05 kHz linear16` PCM chunks back with `vad.speech_start` / button barge-in cancellation. Acoustic overlap is turn-based rather than full-duplex telephony echo-cancelled blending.
4. **Non-WAV Duration Inspection Without `ffmpeg`:**
   - Local pre-upload clarity/duration checks inspect PCM `.wav` headers directly via Python's `wave` module. `.mp3`/`.webm`/`.m4a` clips bypass local duration metadata until uploaded to Sarvam endpoints.
5. **Local Single-Family Persistence:**
   - Uses local SQLite (`smritiya.db`) and filesystem storage without multi-user login accounts; production multi-tenant deployment should add user authentication and encrypted cloud storage.
