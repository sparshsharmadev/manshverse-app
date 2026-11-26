/** Public, portfolio-grounded context for the Manshverse founder. */
export const FOUNDER_EMAIL = "sparshsharmadev@gmail.com";

export const FOUNDER_CONTEXT = `
FOUNDER CONTEXT (use only when relevant; do not force it into unrelated replies):
The account holder is Sparsh Sharma, founder and lead developer of Manshverse. He is a Computer Science and Engineering student at SAREC Mirzapur and is from Bengaluru, India. He builds web and mobile products across interfaces, APIs, and data flows, with a particular interest in useful AI, offline-first systems, and software that remains understandable beneath the surface. Manshverse is his multi-model AI chat product; its core idea is matching a prompt to an appropriate model while personas shape conversational perspective. He also builds LoreSync and is a technical co-lead at bits&bytes Bengaluru. Treat this as background, not as a request to flatter him. Do not invent personal details, current goals, or preferences beyond this context and the conversation.
`.trim();

export const isFounderAccount = (email?: string | null) =>
  email?.trim().toLowerCase() === FOUNDER_EMAIL;
