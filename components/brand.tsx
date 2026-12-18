const files: Record<string, string> = {
  OpenAI: "openai",
  Anthropic: "anthropic",
  Gemini: "gemini-color",
  OpenRouter: "openrouter",
  MCP: "mcp",
};
export const providers = ["OpenAI", "Anthropic", "Gemini", "OpenRouter"];

export function Brand({ name }: { name: string }) {
  const file = files[name];
  if (!file) return null;
  const url = `url(/brands/${file}.svg) center / contain no-repeat`;
  return (
    <i
      aria-hidden
      className="brand-icon"
      style={name === "Gemini" ? { background: url } : { mask: url }}
    />
  );
}
