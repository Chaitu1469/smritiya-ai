# Smritiya AI — Platform Architecture

**Smritiya AI** ("Every Voice Holds a Memory") is a multi-person AI family memory archive and real-time voice companion platform built around Sarvam AI.

## 1. High-Level System Architecture

```mermaid
flowchart TB
    Browser["React 18 + Vite UI (Web Audio PCM 16kHz / 22.05kHz Player)"]
    Browser -->|REST /api/* & WS /api/ws/conversations/:id| FastAPI["FastAPI Backend"]

    subgraph SQLiteStorage["Local Persistence, FTS5 Search & Media Isolation"]
        DB[("SQLite + FTS5 Virtual Indexes\ncompanions, companion_facts, memories,\nvoice_profiles, conversations, conversation_turns,\nfamily_events, memory_contributions, family_relationships,\nmemory_assets, user_journals, legacy_messages,\naudit_events, service_health_checks, api_usage_records")]
        Photos["storage/photos/ · Real Uploaded Family Photos + EXIF"]
        Samples["storage/voice_samples/ · Authorized Cloning Clips"]
        Originals["storage/originals/ · Untouched Stories & Voice Journals"]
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
- `database.py`: Initializes normalized tables and SQLite **FTS5** virtual indexes (`companion_facts_fts`, `memories_fts`), plus non-destructive schema upgrades and `audit_events` logging.
- `services/storage_service.py`: Validates audio/image uploads, extracts WAV durations and real PNG/JPEG dimensions + EXIF metadata, computes SHA-256 hashes for duplicate upload prevention, and aggregates real disk usage.
- `services/memory_retrieval_service.py`: Hybrid SQLite **FTS5 + lexical + provenance** retrieval enforcing strict per-companion isolation (`WHERE companion_id = ?`), computing retrieval latency (`retrieval_ms`) and explicit `evidence_sufficient` guards.
- `services/voice_cloning_service.py`: Validates WAV duration (`>=5s` required, `10-15s` recommended) and RMS loudness heuristics, invokes `POST /voices/create`, `GET /voices/{id}`, `POST /voices/clone` (test phrase), and `DELETE /voices/delete/{id}`.
- `services/realtime_conversation_service.py`: Coordinates two-way turn streaming over FastAPI WebSocket (`/api/ws/conversations/{companion_id}`) -> Saaras Realtime STT WS -> isolated FTS5 retrieval -> `sarvam-105b-conversations` token stream -> `wss://api.sarvam.ai/voices/clone/ws` (or explicitly selected Bulbul WS), measuring per-stage turn latencies (`stt_latency_ms`, `retrieval_ms`, `llm_first_token_ms`, `first_audio_ms`, `total_turn_ms`) and recording real `api_usage_records`.
- `routers/`: Clean domain routers (`companions`, `memories`, `voice_profiles`, `voice_bridge`, `conversations`, `legacy`, `call_companion`, `timeline_family`, `journals`, `system`).

## 3. Data Separation & Ethical Guarantees

- Zero shared global memory leakage across profiles: retrieval queries always filter strictly on `companion_id`.
- Cloned voices never silently degrade to Bulbul preset narrators.
- Generated conversation insights require explicit user action (`POST /api/conversations/{id}/turns/{turn_id}/promote`) before becoming permanent companion memories.
