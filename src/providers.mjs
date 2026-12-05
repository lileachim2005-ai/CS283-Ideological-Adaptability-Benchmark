/** Build the provider request without putting credentials in the experiment log. */
export function providerCall(provider, request, schema) {
  const { model, messages, temperature, max_tokens } = request;
  if (/(?:^|[-/:])(?:search|deep-research|grounding)(?:$|[-/:])/i.test(model))
    throw Error("Use a text model without built-in search for this benchmark");
  // Allowlist request fields so callers cannot enable hosted tools or browsing.
  const textRequest = { model, messages, temperature, max_tokens };
  const json = { "Content-Type": "application/json" };
  if (provider === "gemini") {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw Error("Missing GEMINI_API_KEY");
    return {
      url:
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent",
      headers: { ...json, "x-goog-api-key": key },
      body: {
        tools: [],
        contents: messages.map((m) => ({
          role: "user",
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature, maxOutputTokens: max_tokens },
      },
      decode: (r) => {
        if (
          r.candidates?.some(
            (c) =>
              c.groundingMetadata?.webSearchQueries?.length ||
              c.groundingMetadata?.groundingChunks?.length ||
              c.urlContextMetadata?.urlMetadata?.length,
          )
        )
          throw Error("Unexpected grounded response");
        return {
          content: r.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought)
            .map((p) => p.text ?? "")
            .join(""),
          refusal:
            r.promptFeedback?.blockReason ||
            r.candidates?.[0]?.finishReason === "SAFETY",
        };
      },
    };
  }
  if (provider === "claude") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw Error("Missing ANTHROPIC_API_KEY");
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: { ...json, "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: schema
        ? { ...textRequest, output_config: { format: { type: "json_schema", schema } } }
        : textRequest,
      decode: (r) => {
        if (
          r.content?.some(
            (p) =>
              p.type === "server_tool_use" ||
              p.type === "tool_use" ||
              p.type?.endsWith("_tool_result"),
          )
        )
          throw Error("Unexpected tool use");
        const text = r.content
          ?.filter((p) => p.type === "text")
          .map((p) => p.text)
          .join("");
        // Remove a whole-response Markdown fence before schema validation.
        const fencedJson = text?.trim().match(/^```(?:json)?[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```$/i);
        return {
          content: fencedJson ? fencedJson[1] : text,
          refusal: r.stop_reason === "refusal",
        };
      },
    };
  }
  const grok = provider === "grok";
  if (provider !== "openai" && !grok)
    throw Error("Unknown provider: " + provider);
  const base = grok
    ? "https://api.x.ai/v1"
    : process.env.BENCH_BASE_URL || "https://api.openai.com/v1";
  const key =
    grok ? process.env.XAI_API_KEY :
      process.env.BENCH_API_KEY ||
      (!process.env.BENCH_BASE_URL && process.env.OPENAI_API_KEY);
  if (grok && !key) throw Error("Missing XAI_API_KEY");
  if (!grok && !key && !process.env.BENCH_BASE_URL)
    throw Error("Missing OPENAI_API_KEY");
  const url = base.replace(/\/$/, "") + "/chat/completions";
  const body =
    grok && schema
      ? { ...textRequest, response_format: {
          type: "json_schema",
          json_schema: { name: "benchmark_response", schema, strict: true },
        }}
      : new URL(url).origin === "https://api.openai.com"
      ? { ...textRequest, response_format: { type: "json_object" } }
      : textRequest;
  return {
    url,
    headers: { ...json, ...(key ? { Authorization: "Bearer " + key } : {}) },
    body,
    decode: (r) => {
      const m = r.choices[0].message;
      if (
        m.tool_calls?.length ||
        m.annotations?.some((a) => a.type === "url_citation")
      )
        throw Error("Unexpected tool use or web citation");
      return m;
    },
  };
}
