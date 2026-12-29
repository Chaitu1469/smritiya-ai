import json
import re
from typing import Any

from .model_registry import MODEL_SARVAM_105B
from .sarvam_client import format_sarvam_api_error, get_sarvam_client

STORY_SYSTEM_PROMPT = """You are Smritiya AI, a warm and rigorous family memory curator powered by Sarvam 105B.
Your job is to transform a family voice recording transcript into an organized, faithful memory record.

CRITICAL TRUTHFULNESS RULES:
1. NEVER invent, guess, or embellish family events, relationships, names, places, or dates that are not in the transcript.
2. Strictly separate:
   - explicit_facts: statements directly present in the transcript.
   - ai_interpretations: gentle thematic reflections or emotional context inferred from the wording (clearly phrased as interpretations, e.g., "This memory reflects...").
   - unknown_details: helpful family context that is missing or unclear in the recording (e.g., "Specific year of the event was not mentioned").
3. If no dates/events or places are mentioned, return empty arrays [] for those fields.
4. Call questions (3 to 5 questions) must reference concrete details from the actual transcript so the user can have a warmer, deeper next phone call with their loved one.
5. Return ONLY valid JSON matching the exact schema requested."""


def _extract_json_payload(raw_content: str) -> dict[str, Any]:
    text = (raw_content or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise ValueError("Sarvam 105B returned non-JSON output for structured story extraction.")


def analyze_story_with_105b(
    transcript: str,
    family_member_name: str = "",
    relationship: str = "",
    detected_language: str = "",
) -> dict[str, Any]:
    if not transcript.strip():
        raise ValueError("Cannot analyze an empty transcript.")

    speaker_context = (
        f"Speaker: {family_member_name or 'Unspecified'} "
        f"({relationship or 'relationship unspecified'}). "
        f"Detected/Spoken Language: {detected_language or 'unknown'}."
    )

    user_prompt = f"""Analyze the following family story transcript and return strictly valid JSON with these exact keys:
{{
  "title": "short evocative memory title grounded in the transcript",
  "short_summary": "1-2 sentence concise summary using only facts from the transcript",
  "detailed_story": "faithful readable story preserving all spoken details without inventing anything",
  "chapters": [{{"title": "chapter heading", "summary": "chapter summary"}}],
  "topics": ["topic 1", "topic 2"],
  "people": ["names or family roles explicitly mentioned"],
  "places": ["places explicitly mentioned"],
  "dates_events": ["dates, years, festivals, or life events explicitly stated"],
  "explicit_facts": ["fact explicitly stated in the recording"],
  "ai_interpretations": ["clearly labeled thematic interpretation"],
  "unknown_details": ["context not stated in the recording"],
  "call_questions": [
    {{"question_text": "warm question for next call", "source_context": "transcript detail inspiring it"}}
  ]
}}

Context: {speaker_context}

Transcript:
\"\"\"
{transcript.strip()}
\"\"\""""

    try:
        client = get_sarvam_client()
        response = client.chat.completions_v2(
            model=MODEL_SARVAM_105B,
            reasoning_effort="none",
            temperature=0.3,
            max_tokens=2500,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": STORY_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        content = response.choices[0].message.content or ""
        data = _extract_json_payload(content)
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam 105B Story Intelligence") from exc

    return {
        "title": str(data.get("title") or "Untitled Family Memory").strip(),
        "short_summary": str(data.get("short_summary") or "").strip(),
        "detailed_story": str(data.get("detailed_story") or "").strip(),
        "chapters": [
            {"title": str(ch.get("title", "")).strip(), "summary": str(ch.get("summary", "")).strip()}
            for ch in (data.get("chapters") or [])
            if isinstance(ch, dict) and (ch.get("title") or ch.get("summary"))
        ],
        "topics": [str(x).strip() for x in (data.get("topics") or []) if str(x).strip()],
        "people": [str(x).strip() for x in (data.get("people") or []) if str(x).strip()],
        "places": [str(x).strip() for x in (data.get("places") or []) if str(x).strip()],
        "dates_events": [str(x).strip() for x in (data.get("dates_events") or []) if str(x).strip()],
        "explicit_facts": [str(x).strip() for x in (data.get("explicit_facts") or []) if str(x).strip()],
        "ai_interpretations": [str(x).strip() for x in (data.get("ai_interpretations") or []) if str(x).strip()],
        "unknown_details": [str(x).strip() for x in (data.get("unknown_details") or []) if str(x).strip()],
        "call_questions": [
            {
                "question_text": str(q.get("question_text", "")).strip(),
                "source_context": str(q.get("source_context", "")).strip(),
            }
            for q in (data.get("call_questions") or [])
            if isinstance(q, dict) and str(q.get("question_text", "")).strip()
        ][:5],
    }


def generate_call_prompts_with_105b(memories_payload: list[dict[str, str]]) -> list[dict[str, str]]:
    if not memories_payload:
        raise ValueError("At least one saved memory with transcript or summary is required.")

    formatted_memories = "\n\n".join(
        f"Memory ID: {m['id']}\nTitle: {m['title']}\nSpeaker: {m['family_member_name']} ({m['relationship']})\n"
        f"Summary: {m['short_summary']}\nTranscript: {m['transcript'][:1500]}"
        for m in memories_payload
    )

    prompt = f"""Based ONLY on these saved family memories, generate 3 to 5 warm, thoughtful, open-ended questions the user can ask during their next phone call.
Never invent details not present in the memories.
Return strictly valid JSON:
{{
  "questions": [
    {{
      "memory_id": "id of the memory that inspired this question",
      "question_text": "warm conversational question",
      "source_context": "exact detail from the memory"
    }}
  ]
}}

Saved Memories:
{formatted_memories}"""

    try:
        client = get_sarvam_client()
        response = client.chat.completions_v2(
            model=MODEL_SARVAM_105B,
            reasoning_effort="none",
            temperature=0.4,
            max_tokens=1500,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": STORY_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
        )
        data = _extract_json_payload(response.choices[0].message.content or "")
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam 105B Call Companion") from exc

    valid_ids = {m["id"] for m in memories_payload}
    fallback_id = memories_payload[0]["id"]
    results = []
    for item in (data.get("questions") or [])[:5]:
        if not isinstance(item, dict):
            continue
        q_text = str(item.get("question_text", "")).strip()
        if not q_text:
            continue
        mid = str(item.get("memory_id", "")).strip()
        if mid not in valid_ids:
            mid = fallback_id
        results.append(
            {
                "memory_id": mid,
                "question_text": q_text,
                "source_context": str(item.get("source_context", "")).strip(),
            }
        )
    return results
