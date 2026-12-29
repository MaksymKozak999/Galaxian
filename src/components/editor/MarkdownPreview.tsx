import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownPreviewProps {
  content: string;
  existingTitles: Set<string>;
  onOpenWikilink: (title: string) => void;
  onSelectTag: (tag: string) => void;
}

/**
 * Transforms [[wikilinks]] and #tags outside fenced/inline code into safe
 * internal markdown links handled by custom ReactMarkdown components.
 */
function preprocessMarkdown(raw: string): string {
  const parts = raw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts
    .map((part, idx) => {
      // Odd indices are code blocks / inline code — leave untouched
      if (idx % 2 === 1) return part;

      const withLinks = part.replace(
        /\[\[([^\[\]|#]+)(?:#[^\[\]|]+)?(?:\|([^\[\]]+))?\]\]/g,
        (_match, rawTarget: string, rawAlias?: string) => {
          const target = rawTarget.trim();
          const label = (rawAlias?.trim() || target).replace(/[[\]]/g, '');
          return `[${label}](wikilink:${encodeURIComponent(target)})`;
        },
      );

      return withLinks.replace(
        /(^|[\s,;(])#([a-zA-Zа-яА-ЯёЁ0-9][a-zA-Zа-яА-ЯёЁ0-9_/-]*)/gm,
        (match, prefix: string, tag: string) => {
          if (/^\d+$/.test(tag)) return match;
          return `${prefix}[#${tag}](tag:${encodeURIComponent(tag.toLowerCase())})`;
        },
      );
    })
    .join('');
}

function allowInternalUrls(url: string): string {
  if (url.startsWith('wikilink:') || url.startsWith('tag:')) return url;
  if (/^(https?:|mailto:|#)/i.test(url)) return url;
  return '';
}

export function MarkdownPreview({
  content,
  existingTitles,
  onOpenWikilink,
  onSelectTag,
}: MarkdownPreviewProps) {
  const processed = useMemo(() => preprocessMarkdown(content), [content]);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-white/82">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={allowInternalUrls}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-1 mb-3 border-b border-white/12 pb-2 text-xl font-medium tracking-tight text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-5 mb-2 text-base font-medium tracking-tight text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-4 mb-1.5 text-sm font-medium tracking-wide text-white/95 uppercase">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="text-white/78">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5 text-white/78 marker:text-white/35">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5 text-white/78 marker:text-white/40">
              {children}
            </ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l border-white/30 pl-3 text-white/60 italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-white/12" />,
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="font-mono-code block overflow-x-auto rounded-md border border-white/12 bg-white/[0.04] p-3 text-xs text-white/85">
                  {children}
                </code>
              );
            }
            return (
              <code className="font-mono-code rounded bg-white/10 px-1.5 py-0.5 text-[12px] text-white/90">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-2">{children}</pre>,
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-medium text-white">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-white/10 px-2.5 py-1.5 text-white/75">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            if (href?.startsWith('wikilink:')) {
              const target = decodeURIComponent(href.slice('wikilink:'.length));
              const exists = existingTitles.has(target.trim().toLowerCase());
              return (
                <button
                  type="button"
                  onClick={() => onOpenWikilink(target)}
                  className={`inline cursor-pointer border-b transition ${
                    exists
                      ? 'border-white/55 font-medium text-white hover:border-white'
                      : 'border-dashed border-white/35 text-white/60 hover:border-white/70 hover:text-white'
                  }`}
                  title={
                    exists
                      ? `Open "${target}"`
                      : `Create note "${target}"`
                  }
                >
                  {children}
                </button>
              );
            }

            if (href?.startsWith('tag:')) {
              const tag = decodeURIComponent(href.slice('tag:'.length));
              return (
                <button
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="font-mono-code inline cursor-pointer rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/80 transition hover:bg-white hover:text-black"
                >
                  {children}
                </button>
              );
            }

            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="border-b border-white/35 text-white underline-offset-2 transition hover:border-white"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
