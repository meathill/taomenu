export type FaqEntry = {
  q: string;
  a: string;
};

const FAQ_HEADING_PATTERN =
  /^##\s+(?:câu hỏi thường gặp|frequently asked questions|faq|常见问题|よくある質問)(?:$|[\s:：—(（-])/i;

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// 移除正文开头的第一个 # 一级标题（避免与页面外壳 header 中的 h1 重复）
export function stripLeadingH1(markdown: string): string {
  const lines = markdown.split('\n');
  let firstNonEmptyIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line?.trim()) {
      firstNonEmptyIdx = i;
      break;
    }
  }

  if (firstNonEmptyIdx === -1) {
    return markdown;
  }

  const targetLine = lines[firstNonEmptyIdx];
  if (targetLine && /^#\s+/.test(targetLine.trim())) {
    return lines
      .slice(firstNonEmptyIdx + 1)
      .join('\n')
      .trim();
  }

  return markdown;
}

// 从 Markdown 正文的 FAQ 二级标题章节提取可见的问答对，用于同步输出 FAQPage JSON-LD
export function extractMarkdownFaq(markdown: string): FaqEntry[] {
  const lines = markdown.split('\n');
  const entries: FaqEntry[] = [];
  let inFaqSection = false;
  let currentQuestion = '';
  let answerLines: string[] = [];

  function flushCurrent() {
    if (!currentQuestion) {
      return;
    }
    const cleanAnswer = stripInlineMarkdown(answerLines.join(' '));
    if (cleanAnswer) {
      entries.push({ q: currentQuestion, a: cleanAnswer });
    }
    currentQuestion = '';
    answerLines = [];
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!inFaqSection) {
      if (FAQ_HEADING_PATTERN.test(trimmed)) {
        inFaqSection = true;
      }
      continue;
    }

    // 遇到下一个二级标题或水平分隔线则结束 FAQ 区块（避免吞入文末推荐阅读链接）
    if (/^##\s+/.test(trimmed) || /^---+$/.test(trimmed)) {
      flushCurrent();
      break;
    }

    const qMatch = /^###\s+(.+?)\s*#*$/.exec(trimmed);
    if (qMatch?.[1]) {
      flushCurrent();
      currentQuestion = stripInlineMarkdown(qMatch[1]);
      continue;
    }

    if (currentQuestion && trimmed) {
      answerLines.push(trimmed);
    }
  }

  flushCurrent();
  return entries;
}
