# Sarvam AI Ecosystem Map (Live vs. Supporting / Optional)

To avoid over-claiming, this table separates **products actively invoked at runtime** from **supporting scripts** and **optional integrations requiring separate credentials**.

## A. Live Runtime Sarvam Products (Inside the Deployed App)

| # | Sarvam Product | Model / Endpoint | Exact Job in PanelCoach | Key Code |
|---:|---|---|---|---|
| 1 | **Sarvam 105B** | `sarvam-105b` (`v1/chat/completions`) | Interviewer dialogue, supervisor critique, 3-mode Tutor coaching, Quiz JSON generator, Mermaid LR diagram generator, Ask AI | [`worker/tutor.js`](../worker/tutor.js), [`agent-python/agent.py`](../agent-python/agent.py), [`worker/ask.js`](../worker/ask.js) |
| 2 | **Sarvam Prism** | `sarvam-prism` (`v2/systemone`) | Concurrent intervention probability (30% fused with 70% supervisor criticality) | [`agent-python/agent.py`](../agent-python/agent.py), [`worker/guard.js`](../worker/guard.js) |
| 3 | **Saaras v4** | `saaras:v4` (`STTRealtime` & REST) | Live WebRTC voice recognition in 11 Indian languages + auto-detect (`language="auto"`) | [`agent-python/tutor_agent.py`](../agent-python/tutor_agent.py), [`agent-python/agent.py`](../agent-python/agent.py) |
| 4 | **Bulbul v4 Flash** | `bulbul:v4-flash` (`/text-to-speech`) | Live mid-room voice swap across speakers and languages | [`agent-python/tutor_agent.py`](../agent-python/tutor_agent.py), [`worker/index.js`](../worker/index.js) |
| 5 | **Dictate** | `dictate-v1` (`/v2/dictate`) | Clean filler-free technical dictation inside Skill Studio (with safe `saaras:v4` fallback on 5xx) | [`worker/tutor.js`](../worker/tutor.js) |
| 6 | **Sarvam Translate / Mayura** | `mayura:v1` / `sarvam-translate:v1` | Multilingual UI copy & 22-language report translation | [`worker/sarvam.js`](../worker/sarvam.js), [`evals/run_sarvam_evals.py`](../evals/run_sarvam_evals.py) |
| 7 | **Document AI** | `doc-ai/v1/job/parse` | Parses uploaded PDF resumes, job descriptions, and study documents into page-indexed chunks | [`worker/sarvam.js`](../worker/sarvam.js), [`worker/sources.js`](../worker/sources.js) |
| 8 | **Token Factory** | `gemma4` & `embeddinggemma-2` | Independent second-opinion audit & hybrid Int8 semantic retrieval for study documents/videos | [`agent-python/token_factory.py`](../agent-python/token_factory.py), [`worker/sources.js`](../worker/sources.js) |
| 9 | **MCP Connector** | `POST /api/mcp` (JSON-RPC 2.0) | Exposes interview verification & skill-gap lookup tools for external agents (Cowork / Claude / Cursor) | [`worker/mcp.js`](../worker/mcp.js), [`worker/index.js`](../worker/index.js) |

## B. Supporting / Optional Integrations

| Service | Status | Notes |
|---|---|---|
| **Content Studio (Dubbing)** | Supporting script | Used to produce dubbed demo videos; not invoked dynamically per user turn. |
| **Voice Agents (Samvaad)** | Optional adapter | Phone-call trigger implemented at `/api/voice-agent/call`; returns honest `501` until configured with dashboard credentials. |
| **Supadata & TranscriptAPI** | Non-Sarvam fast caption helpers | Used solely for fast YouTube caption retrieval ahead of HF Space + Gemini Lite audio fallback; all coaching/quiz/diagram reasoning runs on Sarvam. |
| **Google Gemini (`GEMINI_API_KEY`)** | Non-Sarvam uncaptioned-video fallback | Triggered only when a YouTube video has no captions across Supadata, TranscriptAPI, `youtube-transcript-api`, `youtubei`, and `yt-dlp`. |
