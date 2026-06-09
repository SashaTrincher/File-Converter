import React, { useState, useRef, useCallback } from "react";
import { Upload, Download, FileText, Image as ImageIcon, Code, X, ArrowRight, Check } from "lucide-react";

const CATEGORIES = [
  {
    id: "image",
    label: "Image",
    icon: ImageIcon,
    accept: "image/png,image/jpeg,image/webp,image/gif,image/bmp",
    targets: ["png", "jpeg", "webp"],
    description: "PNG · JPG · WebP",
  },
  {
    id: "data",
    label: "Data",
    icon: Code,
    accept: ".json,.csv,application/json,text/csv",
    targets: ["json", "csv"],
    description: "JSON ↔ CSV",
  },
  {
    id: "text",
    label: "Text",
    icon: FileText,
    accept: ".txt,.md,.markdown,.html,text/*",
    targets: ["base64", "html", "txt"],
    description: "Markdown · Base64",
  },
];

// ---------- Converters ----------

async function convertImage(file, target) {
  const dataUrl = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("Couldn't decode image"));
    i.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (target === "jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);
  const mime = target === "jpeg" ? "image/jpeg" : `image/${target}`;
  const blob = await new Promise((res) => canvas.toBlob(res, mime, 0.92));
  if (!blob) throw new Error("Conversion failed");
  return { blob, ext: target === "jpeg" ? "jpg" : target };
}

function csvToJson(csv) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (inQuotes) {
      if (c === '"' && csv[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cell += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && csv[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  const cleaned = rows.filter((r) => r.length > 1 || (r[0] && r[0].trim()));
  if (!cleaned.length) return [];
  const [headers, ...data] = cleaned;
  return data.map((r) => Object.fromEntries(headers.map((h, idx) => [h, r[idx] ?? ""])));
}

function jsonToCsv(json) {
  const arr = Array.isArray(json) ? json : [json];
  if (!arr.length) return "";
  const headers = Array.from(arr.reduce((s, o) => {
    Object.keys(o || {}).forEach((k) => s.add(k));
    return s;
  }, new Set()));
  const escape = (v) => {
    if (v == null) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...arr.map((o) => headers.map((h) => escape(o?.[h])).join(","))].join("\n");
}

async function convertData(file, target) {
  const text = await file.text();
  const isJson = file.name.toLowerCase().endsWith(".json") || file.type.includes("json");
  let output;
  if (isJson && target === "csv") output = jsonToCsv(JSON.parse(text));
  else if (!isJson && target === "json") output = JSON.stringify(csvToJson(text), null, 2);
  else if (isJson && target === "json") output = JSON.stringify(JSON.parse(text), null, 2);
  else output = text;
  return { blob: new Blob([output], { type: target === "json" ? "application/json" : "text/csv" }), ext: target };
}

function mdToHtml(md) {
  const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = md.split(/\r?\n/);
  let html = "";
  let inList = false;
  let inCode = false;
  let para = [];
  const flushPara = () => {
    if (para.length) {
      html += `<p>${inlineMd(para.join(" "))}</p>\n`;
      para = [];
    }
  };
  const inlineMd = (s) => {
    s = escape(s);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    return s;
  };
  for (const line of lines) {
    if (/^```/.test(line)) {
      flushPara();
      if (inList) { html += "</ul>\n"; inList = false; }
      if (inCode) { html += "</code></pre>\n"; inCode = false; }
      else { html += "<pre><code>"; inCode = true; }
      continue;
    }
    if (inCode) { html += escape(line) + "\n"; continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara();
      if (inList) { html += "</ul>\n"; inList = false; }
      html += `<h${h[1].length}>${inlineMd(h[2])}</h${h[1].length}>\n`;
      continue;
    }
    const li = line.match(/^[-*]\s+(.*)$/);
    if (li) {
      flushPara();
      if (!inList) { html += "<ul>\n"; inList = true; }
      html += `  <li>${inlineMd(li[1])}</li>\n`;
      continue;
    }
    if (!line.trim()) {
      flushPara();
      if (inList) { html += "</ul>\n"; inList = false; }
      continue;
    }
    para.push(line);
  }
  flushPara();
  if (inList) html += "</ul>\n";
  if (inCode) html += "</code></pre>\n";
  return html;
}

async function convertText(file, target) {
  if (target === "base64") {
    const buf = await file.arrayBuffer();
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return { blob: new Blob([btoa(bin)], { type: "text/plain" }), ext: "b64.txt" };
  }
  const text = await file.text();
  if (target === "html") {
    const body = mdToHtml(text);
    const doc = `<!doctype html>\n<html><head><meta charset="utf-8"><title>${file.name}</title></head>\n<body>\n${body}</body></html>`;
    return { blob: new Blob([doc], { type: "text/html" }), ext: "html" };
  }
  const plain = text.replace(/[#*`_>-]/g, "").replace(/\n{3,}/g, "\n\n");
  return { blob: new Blob([plain], { type: "text/plain" }), ext: "txt" };
}

// ---------- UI ----------

export default function FileConverter() {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [file, setFile] = useState(null);
  const [target, setTarget] = useState(CATEGORIES[0].targets[0]);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const reset = useCallback(() => {
    setFile(null);
    setResult(null);
    setStatus("idle");
    setError("");
  }, []);

  const pickCategory = (c) => {
    setCategory(c);
    setTarget(c.targets[0]);
    reset();
  };

  const handleFiles = (fl) => {
    const f = fl?.[0];
    if (!f) return;
    setFile(f);
    setResult(null);
    setStatus("idle");
    setError("");
  };

  const convert = async () => {
    if (!file) return;
    setStatus("working");
    setError("");
    try {
      let out;
      if (category.id === "image") out = await convertImage(file, target);
      else if (category.id === "data") out = await convertData(file, target);
      else out = await convertText(file, target);
      const url = URL.createObjectURL(out.blob);
      const base = file.name.replace(/\.[^.]+$/, "");
      setResult({ url, name: `${base}.${out.ext}`, size: out.blob.size });
      setStatus("done");
    } catch (e) {
      setError(e.message || "Conversion failed");
      setStatus("error");
    }
  };

  const fmtSize = (b) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1024 / 1024).toFixed(2)} MB`;
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900" style={{ fontFamily: "'Fraunces', Georgia, serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,700&family=JetBrains+Mono:wght@400;500&display=swap');
        .mono { font-family: 'JetBrains Mono', monospace; }
        .grain {
          background-image: radial-gradient(rgba(0,0,0,0.04) 1px, transparent 1px);
          background-size: 3px 3px;
        }
      `}</style>

      <div className="max-w-3xl mx-auto px-6 py-12 md:py-20">
        <header className="mb-12 md:mb-16">
          <div className="mono text-xs tracking-[0.25em] uppercase text-stone-500 mb-3">
            Local · Private · Zero upload
          </div>
          <h1 className="text-5xl md:text-7xl font-medium leading-[0.95] tracking-tight">
            Convert<span className="italic text-amber-700">.</span>
          </h1>
          <p className="mt-4 text-stone-600 max-w-md leading-relaxed">
            A converter that runs entirely in your browser. Nothing leaves this page.
          </p>
        </header>

        <div className="flex gap-2 mb-8 flex-wrap">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = c.id === category.id;
            return (
              <button
                key={c.id}
                onClick={() => pickCategory(c)}
                className={`group flex items-center gap-2 px-4 py-2.5 rounded-full border transition-all ${
                  active
                    ? "bg-stone-900 text-stone-50 border-stone-900"
                    : "bg-transparent text-stone-700 border-stone-300 hover:border-stone-900"
                }`}
              >
                <Icon size={15} strokeWidth={1.5} />
                <span className="text-sm">{c.label}</span>
                <span className={`mono text-[10px] ${active ? "text-stone-400" : "text-stone-500"}`}>
                  {c.description}
                </span>
              </button>
            );
          })}
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => !file && inputRef.current?.click()}
          className={`grain relative border rounded-sm transition-all ${
            file ? "border-stone-300 bg-white" : "cursor-pointer border-dashed border-stone-400 bg-white/50 hover:bg-white hover:border-stone-900"
          } ${dragOver ? "border-amber-700 bg-amber-50" : ""}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={category.accept}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />

          {!file ? (
            <div className="p-12 md:p-16 text-center">
              <Upload size={28} strokeWidth={1} className="mx-auto mb-4 text-stone-400" />
              <div className="text-lg mb-1">Drop a file, or click to browse</div>
              <div className="mono text-xs text-stone-500 uppercase tracking-wider">
                {category.description}
              </div>
            </div>
          ) : (
            <div className="p-6 md:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mono text-[10px] uppercase tracking-widest text-stone-500 mb-1">
                    Source
                  </div>
                  <div className="text-lg truncate">{file.name}</div>
                  <div className="mono text-xs text-stone-500 mt-1">
                    {fmtSize(file.size)} · {file.type || "unknown"}
                  </div>
                </div>
                <button
                  onClick={reset}
                  className="p-2 rounded-full hover:bg-stone-100 transition-colors"
                  aria-label="Remove"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              <div className="mt-8 pt-6 border-t border-stone-200">
                <div className="mono text-[10px] uppercase tracking-widest text-stone-500 mb-3">
                  Convert to
                </div>
                <div className="flex gap-2 flex-wrap">
                  {category.targets.map((t) => (
                    <button
                      key={t}
                      onClick={() => setTarget(t)}
                      className={`px-4 py-1.5 rounded-full mono text-xs uppercase tracking-wider transition-all ${
                        target === t
                          ? "bg-amber-700 text-stone-50"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-8 flex items-center gap-4">
                <button
                  onClick={convert}
                  disabled={status === "working"}
                  className="flex items-center gap-2 px-6 py-3 bg-stone-900 text-stone-50 rounded-full hover:bg-amber-700 transition-colors disabled:opacity-50"
                >
                  <span className="text-sm">
                    {status === "working" ? "Converting…" : "Convert"}
                  </span>
                  {status !== "working" && <ArrowRight size={15} strokeWidth={1.5} />}
                </button>

                {status === "error" && (
                  <span className="mono text-xs text-red-700">{error}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {result && status === "done" && (
          <div className="mt-6 border border-stone-900 bg-stone-900 text-stone-50 rounded-sm p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mono text-[10px] uppercase tracking-widest text-stone-400 mb-1 flex items-center gap-2">
                  <Check size={11} strokeWidth={2} /> Ready
                </div>
                <div className="text-lg truncate">{result.name}</div>
                <div className="mono text-xs text-stone-400 mt-1">{fmtSize(result.size)}</div>
              </div>
              <a
                href={result.url}
                download={result.name}
                className="flex items-center gap-2 px-5 py-2.5 bg-stone-50 text-stone-900 rounded-full hover:bg-amber-700 hover:text-stone-50 transition-colors"
              >
                <Download size={15} strokeWidth={1.5} />
                <span className="text-sm">Download</span>
              </a>
            </div>
          </div>
        )}

        <footer className="mt-20 mono text-[10px] uppercase tracking-widest text-stone-400">
          Files processed in-memory · Never transmitted
        </footer>
      </div>
    </div>
  );
}
