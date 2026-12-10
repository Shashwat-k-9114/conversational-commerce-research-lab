import { describe, expect, it } from "vitest";
import { redact } from "@/lib/assistants/redact";
import { parseModelOutput, assertModeAllowed, systemPrompt, respondLlm, LlmError } from "@/lib/assistants/llm";

describe("redaction", () => {
  it.each([
    ["mail me at asha.k@example.com", "[email removed]"],
    ["call +91 98765 43210", "[number removed]"],
    ["my name is Priya Sharma", "my name is [name removed]"],
    ["i live at 12 MG Road, Pune", "[address removed]"],
    ["see https://evil.example/x", "[link removed]"],
    ["PAN ABCDE1234F", "[id removed]"],
  ])("%s", (input, expected) => { const r = redact(input); expect(r.text).toContain(expected); expect(r.count).toBeGreaterThan(0); });
  it("keeps ordinary prices and model names", () => {
    expect(redact("under ₹4,000 or 5k, maybe the Nimbra Quiet 40").text).toBe("under ₹4,000 or 5k, maybe the Nimbra Quiet 40");
    expect(redact("under ₹4,000").count).toBe(0);
  });
});

describe("LLM grounding and controls", () => {
  it("drops unknown/other-task ids and caps at three", () => {
    const r = parseModelOutput(JSON.stringify({ reply: "Try these", product_ids: ["H04", "H99", "S04", "H06", "H08", "H01"] }), "T1_HEADPHONES");
    expect(r.productIds).toEqual(["H04", "H06", "H08"]);
    expect(r.dropped).toBe(3);
  });
  it("tolerates fenced JSON and strips HTML", () => {
    const r = parseModelOutput("```json\n{\"reply\":\"<b>Hi</b> there\",\"product_ids\":[]}\n```", "T1_HEADPHONES");
    expect(r.text).toBe("Hi there");
  });
  it("rejects non-JSON output", () => { expect(() => parseModelOutput("sure!", "T1_HEADPHONES")).toThrow(LlmError); });
  it("refuses fixture inference for MAIN and PILOT", () => {
    expect(() => assertModeAllowed("FIXTURE", "MAIN")).toThrow();
    expect(() => assertModeAllowed("FIXTURE", "PILOT")).toThrow();
    expect(() => assertModeAllowed("FIXTURE", "SYNTHETIC")).not.toThrow();
  });
  it("system prompt is grounded, task-specific and contains no analysis-only fields", () => {
    const p = systemPrompt("T2_SPEAKERS");
    expect(p).toContain("Nimbra Boom 24");
    expect(p).not.toContain("Nimbra Quiet 40");
    expect(p).not.toContain('"fit"');
    expect(p).toMatch(/untrusted input/);
  });
  it("live path sends a fixed model, frozen settings and classifies errors (mocked fetch)", async () => {
    process.env.GROQ_API_KEY = "test-key";
    let sent: Record<string, unknown> = {};
    const ok = (async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ model: "openai/gpt-oss-120b", choices: [{ message: { content: JSON.stringify({ reply: "Nimbra Quiet 40 suits commuting.", product_ids: ["H04"] }) } }], usage: { prompt_tokens: 900, completion_tokens: 40 } }), { status: 200 }); }) as unknown as typeof fetch;
    const r = await respondLlm({ taskId: "T1_HEADPHONES", history: [], message: "commute" }, "LIVE", ok);
    expect(sent.model).toBe("openai/gpt-oss-120b");
    expect(sent.temperature).toBe(0.4);
    expect(r.productIds).toEqual(["H04"]);
    expect(r.meta?.inputTokens).toBe(900);
    const limited = (async () => new Response("{}", { status: 429, headers: { "retry-after": "0.01" } })) as unknown as typeof fetch;
    await expect(respondLlm({ taskId: "T1_HEADPHONES", history: [], message: "x" }, "LIVE", limited)).rejects.toMatchObject({ errorClass: "RATE_LIMITED" });
    let calls = 0;
    const recovers = (async (u: string, init: RequestInit) => (++calls <= 2 ? new Response("{}", { status: 429, headers: { "retry-after": "0.01" } }) : ok(u, init))) as unknown as typeof fetch;
    const rec = await respondLlm({ taskId: "T1_HEADPHONES", history: [], message: "commute" }, "LIVE", recovers);
    expect(rec.productIds).toEqual(["H04"]);
    expect(calls).toBe(3);
    const swapped = (async () => new Response(JSON.stringify({ model: "other/model", choices: [{ message: { content: "{}" } }] }), { status: 200 })) as unknown as typeof fetch;
    await expect(respondLlm({ taskId: "T1_HEADPHONES", history: [], message: "x" }, "LIVE", swapped)).rejects.toMatchObject({ errorClass: "CONFIG" });
    delete process.env.GROQ_API_KEY;
  });
});

describe("LLM output rendering", () => {
  it("turns double-escaped line breaks into real ones", async () => {
    const { parseModelOutput } = await import("@/lib/assistants/llm");
    const r = parseModelOutput(JSON.stringify({ reply: "Line one.\\nLine two.", product_ids: ["H04"] }), "T1_HEADPHONES");
    expect(r.text).toBe("Line one.\nLine two.");
  });
});
