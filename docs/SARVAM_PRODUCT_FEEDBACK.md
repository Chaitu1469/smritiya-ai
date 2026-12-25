# Sarvam AI Product Feedback Log

> **Rule:** Every entry below reflects genuine observations encountered while reading `https://docs.sarvam.ai`, inspecting `sarvamai==0.1.52`, and building **Smritiya AI**. Live API latency and runtime observations will be appended once `SARVAM_API_KEY` is tested.

---

## Genuine Observations (Docs & SDK Integration — Dec 25, 2026)

1. **Auth Header Inconsistency Across Products (`api-subscription-key` vs `Authorization: Bearer`)**
   - **Product / Surface:** Authentication across Voice Cloning Library (`/voices`), Dubbing (`/dubbing/jobs`), and Core Model APIs (`/speech-to-text`, `/translate`, `/v2/chat/completions`)
   - **Observed Behavior:** Official authentication docs state `Authorization: Bearer` works on STT, TTS, Translation, Chat, and `POST /voices/clone`, **but fails with 401** on Dubbing, Document AI, and the Voice Cloning library (`/voices`), which require `api-subscription-key`.
   - **Usability Impact:** Developers building multi-product apps using OpenAI-compatible `Bearer` clients hit unexpected `401` failures when adding Content Studio / Dubbing endpoints.
   - **Suggestion:** Accept `Authorization: Bearer` uniformly across all endpoints (or highlight the `api-subscription-key` requirement prominently at the top of the Quickstart and OpenAI-compatibility guides).

2. **Language Code Inconsistency for Odia (`od-IN` vs `or-IN`)**
   - **Product / Surface:** Dubbing API & Saaras Realtime WS vs. Saaras REST, Bulbul, Mayura, and Instant Voice Cloning
   - **Observed Behavior:** Instant Voice Cloning, Saaras REST, Bulbul, and Mayura use `od-IN` for Odia, whereas Dubbing API (`specify-language-codes`) and Saaras Realtime WebSocket expect `or-IN` (and Dubbing returns `400` for `od-IN`).
   - **Suggestion:** Accept both `od-IN` and `or-IN` aliases across all endpoints or standardize on ISO `or-IN` with backward-compatible mapping.

3. **SDK Response Field Naming Divergence (`VoiceCloningResponse.audio_b64` vs `TextToSpeechResponse.audios`)**
   - **Product / Surface:** Python SDK `sarvamai==0.1.52`
   - **Observed Behavior:** `client.text_to_speech.convert(...)` returns `audios: list[str]`, while `client.voice_cloning.convert(...)` returns `audio_b64: str` (and alias `audio: str`).
   - **Suggestion:** Mention this explicitly when comparing `Bulbul` TTS and Instant Voice Cloning so developers switching between them do not hit `AttributeError`.

4. **Pricing Transparency & Cost Gap Between Dubbing and IVC + Translation**
   - **Product / Surface:** Content Studio Dubbing (`₹40/min`) vs. Instant Voice Cloning (`₹2/1K chars`)
   - **Observed Behavior:** Having clear per-minute and per-character tables on `docs.sarvam.ai/api/getting-started/pricing` helped us choose Instant Voice Cloning (`₹2/1K chars`) for indie/hackathon budgets (especially with the ₹100 starter credit), reserving full video dubbing (`₹40/min`) for video workflows.

---

## Live Runtime Test Findings *(Pending `SARVAM_API_KEY`)*

*(To be appended after running `scripts/verify_sarvam_apis.py` with live credentials: actual latencies, Telugu/code-mixed transcription accuracy, JSON adherence of `sarvam-105b`, and Content Studio IVC voice similarity/quality notes.)*
