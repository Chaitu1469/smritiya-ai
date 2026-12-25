# Smritiya AI — System Architecture

## Overview

Smritiya AI follows a private-first, two-tier architecture with strict separation between frontend UI, backend Sarvam API orchestration, original user recordings, and AI-generated outputs.

```mermaid
flowchart TB
    User["Family User (Browser)"] -->|Record WAV / Upload Audio| FE["React + TypeScript + Vite UI"]
    FE -->|/api/* REST Proxy (No API Keys in Browser)| API["FastAPI Backend"]

    subgraph LocalStorage["Local Persistence & Media Isolation"]
        DB[("SQLite Database\nmemories, voice_profiles,\nvoice_bridge_outputs, call_prompts, call_logs")]
        Orig["storage/originals/\nUntouched Family Recordings"]
        Samples["storage/voice_samples/\nConsented Reference Clips"]
        Gen["storage/generated/\nAI-Generated Audio (Labeled)"]
    end

    API --> DB
    API --> Orig
    API --> Samples
    API --> Gen

    subgraph Sarvam["Sarvam AI Platform (Server-Side api-subscription-key)"]
        Saaras["Product 1: Saaras (saaras:v4)\nREST (<30s) & Batch Job (>30s)"]
        LLM["Product 2: Sarvam 105B (sarvam-105b)\nStory Intelligence, Translation & Call Prompts"]
        CS["Product 3: Content Studio IVC (Beta)\ncreate_voice, convert, delete_voice"]
        Bulbul["Fallback TTS: Bulbul (bulbul:v4-flash)\nStandard AI Narrator"]
    end

    API --> Saaras
    API --> LLM
    API --> CS
    API -.->|Consent Declined / Fallback| Bulbul
```

## Key Architectural Decisions

1. **Zero Secret Exposure:** All Sarvam SDK calls (`sarvamai`) execute exclusively inside `backend/app/services/`. The browser never receives `SARVAM_API_KEY`.
2. **Native Browser WAV Capture:** `frontend/src/lib/audioRecorder.ts` encodes microphone audio to 16 kHz mono 16-bit PCM WAV directly in Web Audio API, ensuring universal compatibility across Saaras, Content Studio IVC, and HTML5 audio without requiring external `ffmpeg`.
3. **Original vs. AI Audio Isolation:**
   - Original recordings live in `backend/storage/originals/` and stream from `/api/memories/{id}/audio`.
   - Generated audio lives in `backend/storage/generated/` and streams from `/api/voice-bridge/outputs/{id}/audio` with `is_ai_generated=true`.
4. **Chunked Speech Synthesis Without External Binaries:** Since `POST /voices/clone` enforces a 1,000-character limit and `POST /text-to-speech` enforces a 2,500-character limit, `voice_bridge_service.py` splits long stories at sentence boundaries and stitches PCM WAV frames with Python's standard-library `wave` module.
5. **Truthfulness Separation in Storage:** The `memories` table stores `explicit_facts_json`, `ai_interpretations_json`, and `unknown_details_json` separately so AI reflections never overwrite or masquerade as spoken family facts.
