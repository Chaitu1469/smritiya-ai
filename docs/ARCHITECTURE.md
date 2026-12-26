# Smritiya AI — Platform Architecture

**Smritiya AI** ("Every Voice Holds a Memory") is a multi-person AI family memory archive and real-time voice companion platform built around Sarvam AI.

## 1. High-Level System Architecture

```mermaid
flowchart TB
    Browser["React 18 + Vite UI (Web Audio PCM 16kHz / 22.05kHz Player)"]
    Browser -->|REST /api/* & WS /api/ws/conversations/:id| FastAPI["FastAPI Backend"]

    subgraph SQLiteStorage["Local Persistence & Media Isolation"]
        DB[("SQLite Database\ncompanions, companion_facts, memories,\nvoice_profiles, conversations, conversation_turns,\nlegacy_messages, call_prompts, call_logs")]
        Photos["storage/photos/ · Real Uploaded Family Photos"]
        Samples["storage/voice_samples/ · Authorized Cloning Clips"]
        Originals["storage/originals/ · Untouched Spoken Recordings"]
        ConvAudio["storage/conversations/ · Retained AI Call Turns"]
        LegacyFiles["storage/legacy/ · Sealed Milestone Blessings"]
    end

    FastAPI --> DB
    FastAPI --> Photos
    FastAPI --> Samples
    FastAPI --> Originals
    FastAPI --> ConvAudio
    FastAPI --> LegacyFiles

    subgraph SarvamAI["Sarvam AI Ecosystem (Server-Side api-subscription-key)"]
        STT["Saaras v4\nREST, Batch & /speech-to-text-realtime/ws"]
        LLM["Sarvam 105B Conversations & 105B\nPOST /v2/chat/completions"]
        VC["Instant Voice Cloning (Beta)\n/voices/create, /voices/clone, wss://api.sarvam.ai/voices/clone/ws"]
        TTS["Bulbul (v4-flash / v3)\nSeparately Labeled Narrator Option"]
    end

    FastAPI --> STT
    FastAPI --> LLM
    FastAPI --> VC
    FastAPI --> TTS
```

## 2. Backend Module Layout (`backend/app/`)

- `config.py`: Loads `SARVAM_API_KEY`, feature flags, storage directories (`originals`, `generated`, `voice_samples`, `photos`, `conversations`, `legacy`), upload size caps, and CORS rules.
- `database.py`: Initializes normalized tables (`companions`, `companion_facts`, `memories`, `voice_profiles`, `conversations`, `conversation_turns`, `legacy_messages`, `voice_bridge_outputs`, `call_prompts`, `call_logs`) with non-destructive migrations.
- `services/memory_retrieval_service.py`: Enforces **strict per-companion isolation** (`WHERE companion_id = ?`), prioritizing verified facts and original recordings over secondary summaries and injecting ethical memorial/unknown guardrails.
- `services/voice_cloning_service.py`: Validates WAV duration (`>=5s` required, `10-15s` recommended) and RMS loudness heuristics, invokes `POST /voices/create`, `GET /voices/{id}`, `POST /voices/clone` (test phrase), and `DELETE /voices/delete/{id}`.
- `services/realtime_conversation_service.py`: Coordinates two-way turn streaming over FastAPI WebSocket (`/api/ws/conversations/{companion_id}`) -> Saaras Realtime STT WS -> isolated memory retrieval -> `sarvam-105b-conversations` token stream -> `wss://api.sarvam.ai/voices/clone/ws` (or explicitly selected Bulbul WS), supporting interruption/cancellation (`vad.speech_start` / `interrupt`).
- `routers/`: Clean domain routers (`companions`, `memories`, `voice_profiles`, `voice_bridge`, `conversations`, `legacy`, `call_companion`, `system`).

## 3. Data Separation & Ethical Guarantees

- Zero shared global memory leakage across profiles: retrieval queries always filter strictly on `companion_id`.
- Cloned voices never silently degrade to Bulbul preset narrators.
- Generated conversation insights require explicit user action (`POST /api/conversations/{id}/turns/{turn_id}/promote`) before becoming permanent companion memories.
