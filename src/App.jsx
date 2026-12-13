import { useState } from "react";
import axios from "axios";
import hljs from "highlight.js/lib/core";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import java from "highlight.js/lib/languages/java";
import python from "highlight.js/lib/languages/python";
import "highlight.js/styles/github-dark.css";
import "./App.css";

hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("java", java);
hljs.registerLanguage("python", python);

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || "https://code-drop-backend.onrender.com/api/v1",
  timeout: 10000,
});

const LANGUAGES = {
  auto: "Auto detect",
  text: "Plain text",
  c: "C",
  cpp: "C++",
  java: "Java",
  python: "Python",
};

function detectLanguage(text) {
  if (
    /\bSystem\.out\.|^\s*import\s+javax?\.|\bString\s*\[\]\s*\w+|\b(public|private|protected)\s+(static\s+)?(final\s+)?(class|interface|enum|void|int|String)\b/m.test(text)
  ) return "java";
  if (
    /#include\s*<(iostream|vector|string|map|set|algorithm|bits\/stdc\+\+\.h)>|\bstd::|\busing\s+namespace\b|\bcout\s*<<|\bcin\s*>>|\btemplate\s*</.test(text)
  ) return "cpp";
  if (
    /#include\s*[<"]\w+\.h[>"]|\b(printf|scanf|malloc)\s*\(|\b(int|void)\s+main\s*\(/.test(text)
  ) return "c";
  if (
    /^\s*(def|class)\s+\w+.*:\s*(#.*)?$|^\s*(if|elif|else|for|while|try|except|with)\b.*:\s*$|^\s*from\s+[\w.]+\s+import\s|^\s*import\s+\w+\s*$|^\s*print\s*\(.*\)\s*$/m.test(text)
  ) return "python";
  return "text";
}

// Server messages are shown only for client errors (4xx),
// so internal details never reach the page.
function getErrorMessage(error, fallback) {
  const status = error.response?.status;
  if (!status) return "Can't connect right now. Please try again in a moment.";
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  const data = error.response.data;
  const text = data?.message || data?.mesage || data?.error;
  return typeof text === "string" ? text : fallback;
}

// Tab indents inside the editor; Shift+Tab still moves focus.
function handleTab(e) {
  if (e.key !== "Tab" || e.shiftKey) return;
  e.preventDefault();
  // Keeps the browser's undo history working
  document.execCommand("insertText", false, "    ");
}

function CopyButton({ text }) {
  const [label, setLabel] = useState("Copy");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Copy failed");
    }
    setTimeout(() => setLabel("Copy"), 1800);
  }

  return (
    <button type="button" className="cd-copy" onClick={copy}>
      {label}
    </button>
  );
}

function MessageView({ text }) {
  const [choice, setChoice] = useState("auto");
  const language = choice === "auto" ? detectLanguage(text) : choice;
  const isCode = language !== "text";

  return (
    <div className="cd-viewer">
      <div className="cd-toolbar">
        <select
          aria-label="Code language"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          {Object.entries(LANGUAGES).map(([value, name]) => (
            <option key={value} value={value}>
              {value === "auto" && choice === "auto"
                ? `Auto: ${LANGUAGES[language]}`
                : name}
            </option>
          ))}
        </select>
        <CopyButton text={text} />
      </div>

      {isCode ? (
        <pre className="cd-code">
          {/* highlight.js escapes the input, so this HTML is safe */}
          <code
            className="hljs"
            dangerouslySetInnerHTML={{
              __html: hljs.highlight(text, { language }).value,
            }}
          />
        </pre>
      ) : (
        <p className="cd-text">{text}</p>
      )}
    </div>
  );
}

export default function App() {
  const [message, setMessage] = useState("");
  const [extra, setExtra] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const [createError, setCreateError] = useState("");

  const [lookupCode, setLookupCode] = useState("");
  const [fetching, setFetching] = useState(false);
  const [retrieved, setRetrieved] = useState(null);
  const [getError, setGetError] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    setCreateError("");
    setCreated(null);

    if (!message.trim()) {
      setCreateError("Please enter a message first.");
      return;
    }

    setCreating(true);
    try {
      // The message is sent untrimmed so code indentation survives
      const { data } = await api.post("/create", {
        message,
        extra: extra.trim() || undefined,
      });
      setCreated(data);
      setMessage("");
      setExtra("");
    } catch (error) {
      setCreateError(getErrorMessage(error, "Could not create the message."));
    } finally {
      setCreating(false);
    }
  }

  async function handleGet(e) {
    e.preventDefault();
    setGetError("");
    setRetrieved(null);

    if (!/^\d{6}$/.test(lookupCode)) {
      setGetError("Please enter the 6-digit code.");
      return;
    }

    setFetching(true);
    try {
      // Browsers can't send a body with GET, so the code goes in the query
      const { data } = await api.post("/get",  { code: lookupCode } );
      const payload =
        data?.message && typeof data.message === "object" ? data.message : data;

      if (typeof payload?.message !== "string") {
        setGetError("No message found for this code.");
        return;
      }
      setRetrieved(payload);
    } catch (error) {
      setGetError(getErrorMessage(error, "No message found for this code."));
    } finally {
      setFetching(false);
    }
  }

  return (
    <div className="cd-page">
      <header className="cd-header">
        <h1>Code Drop</h1>
        <h3>
          By -Mistu Debnath
        </h3>
        <p>Share text or code with a 6-digit code. Messages are temporary.</p>
      </header>

      <main className="cd-grid">
        <section className="cd-card">
          <h2>Create message</h2>
          <form onSubmit={handleCreate}>
            <label>
              Message or code
              <textarea
                className="cd-editor"
                rows={12}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleTab}
                placeholder="Paste your text, Java, C, C++ or Python code here"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
              />
            </label>

            <label>
              Note (optional)
              <input
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                placeholder="A title or hint"
              />
            </label>

            <button className="cd-primary" disabled={creating}>
              {creating ? "Creating..." : "Create message"}
            </button>
          </form>

          {createError && <div role="alert" className="cd-error">{createError}</div>}

          {created && (
            <div className="cd-result" role="status">
              <span>Your code</span>
              <div className="cd-code-row">
                <strong>{created.code}</strong>
                <CopyButton text={String(created.code)} />
              </div>
              {created.expire && (
                <small>Expires at {new Date(created.expire).toLocaleTimeString()}</small>
              )}
            </div>
          )}
        </section>

        <section className="cd-card">
          <h2>Get message</h2>
          <form onSubmit={handleGet}>
            <label>
              6-digit code
              <input
                className="cd-otp"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
              />
            </label>

            <button className="cd-primary" disabled={fetching}>
              {fetching ? "Getting..." : "Get message"}
            </button>
          </form>

          {getError && <div role="alert" className="cd-error">{getError}</div>}

          {retrieved && (
            <>
              <MessageView key={retrieved.message} text={retrieved.message} />
              {retrieved.extra && <p className="cd-note">Note: {retrieved.extra}</p>}
            </>
          )}
        </section>
      </main>
    </div>
  );
}