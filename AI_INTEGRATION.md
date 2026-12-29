# HEMIX AI

HEMIX stands for Hemanth's Extended Machine Intelligence Experience.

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
