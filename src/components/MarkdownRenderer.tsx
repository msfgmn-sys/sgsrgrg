import React from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

function cleanLatex(expr: string): string {
  return expr
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1) ÷ ($2)')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\rightarrow|\\to/g, '←')
    .replace(/\\{/g, '{')
    .replace(/\\}/g, '}')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderInline(text: string): React.ReactNode[] {
  // Tokenize **bold**, *italic*, `code`, and $math$ safely into React elements
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\$\$[^$]+\$\$|\$[^$\n]+\$|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-bold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      parts.push(
        <span
          key={key++}
          className="block my-2.5 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 text-blue-900 dark:text-sky-200 font-display font-bold text-center text-base"
        >
          {cleanLatex(token.slice(2, -2))}
        </span>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      parts.push(
        <span
          key={key++}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-sky-200 font-semibold"
        >
          {cleanLatex(token.slice(1, -1))}
        </span>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          dir="ltr"
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono-math text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code / equation block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      nodes.push(
        <pre
          key={blockKey++}
          dir="ltr"
          className="my-3 p-3.5 rounded-xl bg-slate-900 text-sky-100 font-mono-math text-xs sm:text-sm overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h4
          key={blockKey++}
          className="font-display text-base font-bold text-slate-900 dark:text-white mt-4 mb-1.5"
        >
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h3
          key={blockKey++}
          className="font-display text-lg font-bold text-blue-700 dark:text-sky-300 mt-5 mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800"
        >
          {renderInline(trimmed.slice(3))}
        </h3>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      nodes.push(
        <h2
          key={blockKey++}
          className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-4 mb-2"
        >
          {renderInline(trimmed.slice(2))}
        </h2>
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      nodes.push(
        <hr key={blockKey++} className="my-4 border-slate-200 dark:border-slate-800" />
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      nodes.push(
        <blockquote
          key={blockKey++}
          className="my-3 p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 text-slate-800 dark:text-slate-200 text-sm leading-7"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      nodes.push(
        <ul key={blockKey++} className="my-2.5 space-y-1.5 pr-5 list-disc marker:text-blue-500">
          {items.map((item, idx) => (
            <li key={idx} className="leading-7 text-slate-700 dark:text-slate-200">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      nodes.push(
        <ol
          key={blockKey++}
          className="my-2.5 space-y-1.5 pr-5 list-decimal marker:font-bold marker:text-blue-600 dark:marker:text-sky-400"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-7 text-slate-700 dark:text-slate-200">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    nodes.push(
      <p key={blockKey++} className="my-2 leading-7 text-slate-700 dark:text-slate-200">
        {renderInline(trimmed)}
      </p>
    );
    i += 1;
  }

  return <div className={`text-[15px] ${className}`}>{nodes}</div>;
}
