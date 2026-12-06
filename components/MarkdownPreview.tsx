import React, { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

interface MarkdownPreviewProps {
  content: string;
  className?: string;
}

// Bundled (no runtime CDN import) and sanitised: comments, prompts and
// lyrics are written by other campers, so their HTML must not run scripts.
const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ content, className = '' }) => {
  const html = useMemo(
    () => DOMPurify.sanitize(marked.parse(content || '', { breaks: true, gfm: true, async: false }) as string),
    [content]
  );

  return (
    <div
      className={`markdown-preview ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default MarkdownPreview;
