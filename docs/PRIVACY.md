# Privacy, Consent & Ethical AI Stewardship

Smritiya AI follows strict technical and ethical boundaries around loved ones' voices—especially memorial companions for people who have passed away.

## Core Safeguards

1. **Zero Unauthorized Voice Cloning:**
   - Every voice profile enforces explicit permission checkboxes and speaker/authorizer records on both frontend (`ConsentModal` / Companion Wizard Step 5) and backend (`POST /api/voice-profiles`, `POST /api/companions` reject missing consent with HTTP `400`).
   - Deceased-companion cloning additionally requires documented family/prior-consent authorization notes (`consent_evidence_note`).
2. **Transparent AI Recreation Identity:**
   - The real-time call screen displays a persistent **`AI-Generated Memory Companion · Not the actual person`** banner, and system prompts prohibit claiming consciousness, physical presence, or direct communication from a deceased person.
3. **Never Substitute Unlabeled Voices:**
   - If a user chooses `Cloned Voice`, the backend only streams `sarvam_voice_id` over `wss://api.sarvam.ai/voices/clone/ws`. Bulbul preset voices (`bulbul_preset`) remain strictly separated and labeled as AI narrators.
4. **Strict Profile Memory Isolation:**
   - Memories retrieved for conversation belong exclusively to the active companion (`WHERE companion_id = ?`). Other profiles' stories never cross over.
5. **User Approval Before Promoting Conversation Text:**
   - Generated replies are stored as AI conversation turns (`is_ai_generated = 1`) and never become permanent verified memories unless the user explicitly clicks **Approve as Permanent Memory**.
6. **Backend-Only Credentials & Local File Isolation:**
   - `SARVAM_API_KEY` stays server-side in `.env`.
   - Uploaded family data separates into `storage/originals/`, `storage/voice_samples/`, `storage/photos/`, `storage/conversations/`, `storage/generated/`, and `storage/legacy/`.
7. **Revocation & Deletion:**
   - Revoking a voice profile deletes `sarvam_voice_id` via `DELETE /voices/delete/{voice_id}` (when connected) and removes local audio and DB records cleanly.
   - Deleting a companion or legacy message removes all associated audio files and transcripts from disk.
