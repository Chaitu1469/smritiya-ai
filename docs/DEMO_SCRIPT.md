# Demo Script — Smritiya AI (2–3 Minutes)

**Target Track:** Resolution 06 — Call Family More  
**Core Promise:** *Preserve their stories. Understand their voices. Stay closer.*

---

## 1. Opening (15 seconds)
> "Millions of family stories are spoken every day, yet most fade away because nobody records them—and language gaps or busy weeks make it harder to truly connect when we call home. **Smritiya AI** turns a loved one's voice note into preserved memories, cross-language understanding, and thoughtful questions for your next call."

## 2. Record / Upload a Consented Story (20 seconds)
- Open **Record & Upload** (`/record`).
- Show the native browser WAV recorder waveform *or* upload a genuine consented Telugu/Hindi family story recording.
- Confirm the explicit speaker permission checkbox and click **Save Memory & Continue**.

## 3. Understand with Saaras & Sarvam 105B (35 seconds)
- On `/memories/:id`, play the **Original Family Recording** (highlighting the green `Original Family Recording` badge).
- Show the **Saaras (`saaras:v4`)** transcript (and demonstrate manual editability).
- Show **Sarvam 105B** output: concise summary, detailed story, people/places/topics, and the **Explicitly in Recording vs. AI Interpretations vs. Unknown** separation—proving zero hallucinated dates or events.

## 4. Connect Languages Safely (30 seconds)
- Open **Multilingual Voice Bridge** (`/voice-bridge/:id`).
- Show that the original recording stays untouched at the top.
- Demonstrate the **Voice Cloning Consent** modal (confirming explicit permission and rights, plus one-click revocation in `/privacy`).
- Play the translated audio—clearly labeled **AI-Generated Audio** (`Content Studio IVC`, or `Bulbul` standard AI narrator fallback when cloning isn't consented).

## 5. Family Memory Vault (20 seconds)
- Open **Memory Vault** (`/vault`).
- Search by place or person (e.g., `"Rajahmundry"` / `"Thatha"`), filter by language/topic, and show Markdown export.

## 6. Your Next Family Call — Call Companion (30 seconds)
- Open **Next Family Call** (`/call-companion`).
- Filter by family member (`Thatha`) and show personalized questions generated from their real saved memories.
- Favorite a question, mark one discussed, jot a quick post-call reflection note, and set a reminder for Sunday's call.

## 7. Closing (10 seconds)
> "Smritiya AI doesn't replace your phone call with AI—it preserves the voices you love and gives you a warmer reason to call today."

---

## Live Demo Fallback Protocol
If an external API fails or credits/connectivity drop during presentation:
- Show genuine, previously processed and persisted recordings/transcripts/audio stored in SQLite (clearly labeled with when they were processed).
- Never simulate a live API call or hide an error banner.
