# HEM AI

HEM AI is the dedicated career assistant inspired by Hemanth Nelli.

## Prior failure

The previous application created a Groq client at import, sent every request to `llama-3.3-70b-versatile` and returned raw exceptions. It had no model discovery, Gemini path or authorization check. A reported model-not-found 404 is consistent with an inaccessible or unavailable model. Without historical provider logs or the deployed account, retirement, permission and environment problems cannot be distinguished. The previous README and status endpoint were unreliable indicators.

## Configure

Set `GEMINI_API_KEY` or `GROQ_API_KEY` server-side and optionally `AI_PROVIDER`, `GEMINI_MODEL`, `GROQ_MODEL` and `FALLBACK_MODEL`. The fallback is another model from the primary provider. A second configured provider is tried after that. Leave model identifiers empty for discovery. A model that appears in a list may still fail generation due to quota or capability restrictions. Settings → Test live connection makes a real synthetic request and may consume quota.

`nexhem/providers.py` calls fixed HTTPS endpoints using request headers. Gemini lists v1beta models and streams generateContent responses. Groq uses OpenAI-compatible model listing and chat completions. Models are cached for ten minutes. The selector excludes known non-text families and ranks stable Flash Lite models on Gemini and general-purpose GPT-OSS models on Groq first. With automatic selection it can try a second listed model if the first is unavailable. This is a heuristic. Pin a tested model for release. A network error, timeout or selected 5xx response gets up to two retries with exponential delay. Permanent denials, missing models and quota errors do not trigger blind retries. Partial replies are never spliced across providers. No successful provider means local analysis continues and chat shows the failure.

## Evidence and control

External AI starts disabled. Enabling it permits explicit AI requests. The optional context checkbox controls retrieval for each chat. The server checks ownership of the active resume and job. A bounded query retrieves up to six relevant chunks, dimensions and skills. Tool-specific context can include graph edges, prior scores, job comparisons, repository verdicts, learning or recent interview answers. Chat may include the two most recent turns with context on. Prompt text is bounded and common contact patterns are redacted. Names and sensitive details may remain.

The tool selector dispatches allowlisted, read-only server operations. The model cannot execute code, navigate, write data or invoke arbitrary functions. Navigation links require a user click. Source labels identify the context supplied. They do not independently verify each sentence. Markdown images, HTML and links are disabled. Streaming reads provider-specific response envelopes. Single-line rewriting substitutes numbered placeholders for metrics before sending the line. The server parses a strict JSON object, requires the same placeholders in order, restores the original numbers and rejects altered numbers or newly detected technologies. A person must still accept or edit a draft.

Default retrieval uses normalized sparse token counts with additional normalized skill features. For semantic cosine, install `sentence-transformers` separately and set `SEMANTIC_MODEL` to a trusted preinstalled model directory or cached identifier. The server uses local files only. Leave the variable unset on small hosts. Save new snapshots after changing encoders. Long documents can exceed the encoder's input window. Embeddings remain local and are deleted with the snapshot. No vector database or paid provider is needed for local features.

Gemini was exercised locally and Groq on Render using synthetic prompts. See [verification results](TEST_REPORT.md).

## Structured editing and voice

The Gemini integration uses HTTPS and the REST v1beta response schema for the single `revision` field. The application validates the shape, review limits, skill changes and metric placeholders locally for both providers. Gemini safety blocks and stream errors surface actionable messages. A truncated reply is never recorded as a completed answer. Evidence labels point to the source snapshot. A user must verify interpretations before acting on them.

Use a server key with an appropriate spending policy. A successful call verifies availability for that request only. Quota and billing are account settings. See [Google's usage limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [structured output guide](https://ai.google.dev/gemini-api/docs/structured-output). The current production configuration preserves Groq. A local test key does not imply a production Gemini credential.

### Hands-free calling

1. Enable external AI in Settings or HEM AI. Pick a speech input and voice. Start voice is the explicit trigger for microphone access. A typed draft is never automatically sent.
2. With a Groq key on the server and a compatible browser, Groq Whisper is the default. Audio levels are measured locally. A short pause of about one second ends a turn. Silence before speech times out. A turn is capped at about 30 seconds. The browser sends a short recording to `POST /api/ai/transcribe`, which forwards it to `whisper-large-v3-turbo` for transcription. The application keeps no audio files. The provider may apply its own retention policy and quota. Audio uploads are never retried automatically. A supported browser can use Browser speech instead, which may use its vendor's recognition service.
3. A final transcript is sent once to `POST /api/ai`. Follow-ups can reference the two previous exchanges. With sharing and retention enabled the server uses matching history. Otherwise the client can supply the last two exchanges from this call only. Turn off Save chat to avoid storing the conversation in the account. The ten latest unsaved responses remain on the current page until cleared or the page is left.
4. The server requests conversational replies and assigns IDs to supplied evidence. The end event contains the canonical answer. Known IDs and literal line references become links to the saved sources. Unknown IDs cannot navigate. Text overlap and matching numeric estimates are labeled separately as matches found by NEXHEM. Neither form verifies every claim. Always check the original.
5. Browser speech synthesis reads the answer without source labels. The mic pauses for processing and playback to reduce echo. The app resumes listening after speech ends. During a reply, tap the microphone to interrupt. End call, Escape, leaving the page or hiding the document ends the session. Permission and playback errors stop automatic capture. Start again to retry. Quiet rooms, a headset, HTTPS and a supported Chrome or Edge installation are recommended.

The HEM AI canvas uses real RMS amplitude and spectrum data during listening. Speaking animation is driven by browser playback events. The browser does not expose synthesized waveform samples. Speech output can use local or browser-provider voices. No separate paid synthesis service is required.
