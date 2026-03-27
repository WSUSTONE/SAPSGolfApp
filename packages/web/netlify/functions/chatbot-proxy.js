import Groq from "groq-sdk";
import { readFile, access } from "fs/promises";
import path from "path";
import { sapsPersonas as personaConfig, sapsDefaultPersonaId as defaultPersonaId } from "../../src/league/personas";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const MAX_CONTEXT_LENGTH = 12000;
const docCache = new Map();

async function resolveDocAbsolutePath(docPath) {
  const baseCandidates = [
    process.cwd(),
    path.resolve(process.cwd(), ".."),
    path.resolve(process.cwd(), "..", ".."),
    __dirname,
    path.resolve(__dirname, ".."),
    path.resolve(__dirname, "..", ".."),
    path.resolve(__dirname, "..", "..", ".."),
    path.resolve(__dirname, "..", "..", "..", ".."),
  ];

  for (const base of baseCandidates) {
    const candidate = path.resolve(base, docPath);
    try {
      await access(candidate);
      return candidate;
    } catch (err) {
      // Continue trying other candidates
    }
  }

  return null;
}

async function loadDocContent(docPath) {
  if (docCache.has(docPath)) {
    return docCache.get(docPath);
  }

  const absolutePath = await resolveDocAbsolutePath(docPath);
  if (!absolutePath) {
    console.warn(`[CHATBOT] Unable to resolve doc path: ${docPath}`);
    docCache.set(docPath, "");
    return "";
  }

  try {
    const content = await readFile(absolutePath, "utf-8");
    docCache.set(docPath, content);
    return content;
  } catch (error) {
    console.error(`[CHATBOT] Failed to read doc ${docPath}:`, error.message);
    docCache.set(docPath, "");
    return "";
  }
}

async function buildPersonaContext(personaDefinition) {
  if (!Array.isArray(personaDefinition.docPaths) || personaDefinition.docPaths.length === 0) {
    return "";
  }

  const contents = await Promise.all(personaDefinition.docPaths.map(loadDocContent));
  const combined = contents
    .map((content, index) => {
      if (!content) return "";
      const heading = `Source: ${personaDefinition.docPaths[index]}`;
      return `${heading}\n${content.trim()}`;
    })
    .filter(Boolean)
    .join("\n\n---\n\n");

  if (!combined) {
    return "";
  }

  if (combined.length <= MAX_CONTEXT_LENGTH) {
    return combined;
  }

  console.warn("[CHATBOT] Context truncated due to length.");
  return combined.slice(0, MAX_CONTEXT_LENGTH);
}

/**
 * Netlify serverless function that proxies chatbot requests to Groq API.
 * Keeps GROQ_API_KEY secure on the server side.
 * 
 * Accepts: { message: string, persona: 'web_golfer' | 'mobile_golfer' | 'admin' }
 * Returns: { reply: string, actions: Array<{label: string, path: string}> }
 */
export async function handler(event) {
  console.log("[CHATBOT] Function invoked");
  console.log("[CHATBOT] API Key present:", !!process.env.GROQ_API_KEY);
  console.log("[CHATBOT] API Key length:", process.env.GROQ_API_KEY?.length || 0);
  
  if (!process.env.GROQ_API_KEY || !process.env.GROQ_API_KEY.trim()) {
    console.error('[CHATBOT] Missing GROQ_API_KEY environment variable');
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        error: 'Missing GROQ_API_KEY',
        message: 'Server is not configured with GROQ_API_KEY. Add it to the Netlify environment variables.',
      }),
    };
  }
  
  // Only allow POST requests
  if (event.httpMethod !== "POST") {
    console.log("[CHATBOT] Method not allowed:", event.httpMethod);
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method Not Allowed" }),
    };
  }

  try {
    const { message, persona = defaultPersonaId } = JSON.parse(event.body || "{}");
    console.log("[CHATBOT] Request received - Persona:", persona, "Message:", message?.substring(0, 50));

    if (!message || typeof message !== "string") {
      console.log("[CHATBOT] Invalid message");
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Message is required" }),
      };
    }

    const personaDefinition = personaConfig[persona] || personaConfig[defaultPersonaId];
    const contextSnippet = await buildPersonaContext(personaDefinition);

    console.log("[CHATBOT] Using persona:", personaDefinition.displayName);
    console.log("[CHATBOT] Context length:", contextSnippet.length);
    console.log("[CHATBOT] Calling Groq API...");

    const chatMessages = [
      { role: "system", content: personaDefinition.systemPrompt },
    ];

    if (contextSnippet) {
      chatMessages.push({
        role: "system",
        content: `Reference the following SAPS Golf documentation when answering. Use it to provide accurate, concise guidance.\n${contextSnippet}`,
      });
    }

    chatMessages.push({ role: "user", content: message });

    const completion = await groq.chat.completions.create({
      model: "llama-3.1-8b-instant",
      messages: chatMessages,
      temperature: 0.7,
      max_tokens: 200,
    });

    const reply =
      completion.choices?.[0]?.message?.content ||
      "Sorry, I had trouble understanding that. Could you rephrase?";

    console.log("[CHATBOT] Response generated:", reply.substring(0, 120));

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*", // Adjust for production
      },
      body: JSON.stringify({
        reply,
        actions: personaDefinition.navigationActions,
        welcomeMessage: personaDefinition.welcomeMessage,
        persona: personaDefinition.id,
        sources: personaDefinition.docPaths,
      }),
    };
  } catch (err) {
    console.error("[CHATBOT] Error:", err.message);
    console.error("[CHATBOT] Error stack:", err.stack);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        error: "Internal Server Error",
        message: err.message,
      }),
    };
  }
}
