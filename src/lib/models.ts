export interface Model {
  id: string;
  label: string;
  desc: string;
  vision?: boolean;
  usageKey?: string;
}

export const MODELS: Model[] = [
  { id: "mansh/auto", label: "Mansh Mode", desc: "Routes each request to the right Groq model", vision: true, usageKey: "openai/gpt-oss-20b" },
  { id: "openai/gpt-oss-20b", label: "GPT OSS 20B", desc: "Fast, efficient reasoning and general chat via Groq", vision: false },
  { id: "openai/gpt-oss-120b", label: "GPT OSS 120B", desc: "More capable reasoning and general chat via Groq", vision: false },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B", desc: "Reasoning, coding, and multimodal chat via Groq", vision: true },
];

export type ResponseStyleId = "balanced" | "concise" | "deep" | "eli5";

export const RESPONSE_STYLES: {
  id: ResponseStyleId;
  label: string;
  desc: string;
  instruction: string;
}[] = [
  {
    id: "balanced",
    label: "Balanced",
    desc: "Clear structure with practical depth",
    instruction: "",
  },
  {
    id: "concise",
    label: "Concise",
    desc: "Direct, crisp bullets and zero fluff",
    instruction: "Keep your answer concise, scannable, and direct. Lead with the answer and avoid unnecessary preamble.",
  },
  {
    id: "deep",
    label: "Deep Dive",
    desc: "Thorough reasoning, edge cases, and examples",
    instruction: "Provide a comprehensive, rigorous breakdown covering edge cases, trade-offs, and concrete examples.",
  },
  {
    id: "eli5",
    label: "Simple (ELI5)",
    desc: "Plain language with intuitive analogies",
    instruction: "Explain using everyday language and intuitive analogies. Avoid unexplained jargon.",
  },
];

export const SLASH_COMMANDS = [
  { name: "search", description: "Search the live web with citations", build: (s: string) => s || "Latest tech and AI news today" },
  { name: "read", description: "Summarize or analyze a webpage URL", build: (s: string) => `Read and summarize the key points from ${s || "the link provided"}` },
  { name: "explain", description: "A clear explanation with an example", build: (s: string) => `Explain ${s || "the topic"} in plain language, step by step with a concrete example.` },
  { name: "summarize", description: "The key points, without the fluff", build: (s: string) => `Summarize ${s || "our conversation so far"}. Lead with the main point, then list essential details.` },
  { name: "code", description: "Build a solution and explain the choices", build: (s: string) => `Help me implement ${s || "the code or feature"}. Provide a complete working solution and explain key choices.` },
  { name: "debug", description: "Trace a bug to its root cause", build: (s: string) => `Debug ${s || "the issue described"}. Identify root cause and provide smallest reliable fix.` },
  { name: "brainstorm", description: "Fresh ideas, grouped and ranked", build: (s: string) => `Brainstorm 10 distinct ideas for ${s || "the topic"}. Group them and recommend top 3.` },
  { name: "plan", description: "A practical sequence of next steps", build: (s: string) => `Create a practical step-by-step plan for ${s || "the goal"} with estimated effort and dependencies.` },
  { name: "compare", description: "A side-by-side comparison with trade-offs", build: (s: string) => `Compare options for ${s || "the topic"} in a concise table with trade-offs.` },
  { name: "review", description: "Specific critique and prioritized fixes", build: (s: string) => `Review ${s || "the work"} carefully. Point out what works and highest-impact fixes.` },
];
