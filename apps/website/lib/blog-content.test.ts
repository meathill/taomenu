import { describe, expect, it } from 'vitest';
import { extractMarkdownFaq, stripLeadingH1 } from './blog-content';

describe('stripLeadingH1', () => {
  it('移除正文开头的首个 # 一级标题', () => {
    const input = '# 我的文章主标题\n\n正文第一段。\n\n## 小节一\n\n更多内容。';
    const output = stripLeadingH1(input);
    expect(output).toBe('正文第一段。\n\n## 小节一\n\n更多内容。');
  });

  it('保留开头的 h2 标题（当没有 h1 时）', () => {
    const input = '## 直接以二级标题开头\n\n正文内容。';
    const output = stripLeadingH1(input);
    expect(output).toBe('## 直接以二级标题开头\n\n正文内容。');
  });

  it('忽略前置空行并正确移除 h1', () => {
    const input = '\n\n  \n# 开头有空行的标题\n\n正文内容。';
    const output = stripLeadingH1(input);
    expect(output).toBe('正文内容。');
  });

  it('仅移除第一个 h1，不误删正文后续的标题', () => {
    const input = '# 标题一\n\n内容\n\n# 后续的另一个标题\n\n结尾';
    const output = stripLeadingH1(input);
    expect(output).toBe('内容\n\n# 后续的另一个标题\n\n结尾');
  });
});

describe('extractMarkdownFaq（issue #42）', () => {
  it('从多语言 FAQ 章节中提取问答并清理行内 Markdown 语法，忽略尾随分隔线后链接区块', () => {
    const viMd = [
      '# Tiêu đề bài viết',
      '',
      '## 1. Nội dung chính',
      'Đoạn văn mở đầu.',
      '',
      '## Câu hỏi thường gặp',
      '',
      '### Tạo menu QR có mất phí không?',
      '',
      'Không. Gói **Free** của [TaoMenu](/vi/pricing) miễn phí trọn đời và kèm 10 lượt nhập AI/tháng.',
      '',
      '### Quán cafe nhỏ không có máy POS dùng được không?',
      '',
      'Được. Chỉ cần một chiếc điện thoại kết nối 4G hoặc Wi-Fi.',
      '',
      '---',
      '',
      '👉 Xem thêm:',
      '- [Bảng giá](/vi/pricing)',
    ].join('\n');

    expect(extractMarkdownFaq(viMd)).toEqual([
      {
        q: 'Tạo menu QR có mất phí không?',
        a: 'Không. Gói Free của TaoMenu miễn phí trọn đời và kèm 10 lượt nhập AI/tháng.',
      },
      {
        q: 'Quán cafe nhỏ không có máy POS dùng được không?',
        a: 'Được. Chỉ cần một chiếc điện thoại kết nối 4G hoặc Wi-Fi.',
      },
    ]);
  });

  it('支持中文、英文、日文 FAQ 二级标题，无 FAQ 时返回空数组', () => {
    expect(extractMarkdownFaq('# 普通文章\n\n## 第一节\n\n没有 FAQ。')).toEqual([]);
    expect(
      extractMarkdownFaq('## 常见问题\n\n### 需要下载 App 吗？\n\n不需要，浏览器扫码即用。'),
    ).toEqual([{ q: '需要下载 App 吗？', a: '不需要，浏览器扫码即用。' }]);
    expect(
      extractMarkdownFaq(
        '## Frequently asked questions\n\n### Do guests install an app?\n\nNo, it opens in the browser.',
      ),
    ).toEqual([{ q: 'Do guests install an app?', a: 'No, it opens in the browser.' }]);
    expect(extractMarkdownFaq('## よくある質問\n\n### アプリは必要ですか？\n\n不要です。')).toEqual(
      [{ q: 'アプリは必要ですか？', a: '不要です。' }],
    );
  });
});
