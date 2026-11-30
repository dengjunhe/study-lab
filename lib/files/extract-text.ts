import { extractText, getDocumentProxy } from 'unpdf';
import mammoth from 'mammoth';

const MAX_PAGES = 30;
const MAX_CHARS = 20000;
const MIN_CHARS = 30;
const NO_TEXT_ERROR = '未提取到文本，可能是扫描件或字体未嵌入';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface ExtractResult {
  ok: boolean;
  text: string;
  pageCount: number | null;
  error?: string;
}

function normalize(raw: string, pageCount: number | null): ExtractResult {
  const text = raw
    .replace(/\r\n/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (text.length < MIN_CHARS) {
    return { ok: false, text: '', pageCount: null, error: NO_TEXT_ERROR };
  }

  return { ok: true, text: text.slice(0, MAX_CHARS), pageCount };
}

/** 解析上传的资料；失败一律返回可读原因，由调用方写进 files.status 与节点正文。 */
export async function extractFileText(
  buffer: Buffer,
  mime: string,
  name: string,
): Promise<ExtractResult> {
  const ext = name.toLowerCase().split('.').pop() ?? '';

  try {
    if (mime === 'application/pdf' || ext === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      try {
        const { totalPages, text } = await extractText(pdf);
        return normalize(text.slice(0, MAX_PAGES).join('\n\n'), totalPages);
      } finally {
        await pdf.loadingTask.destroy();
      }
    }

    if (mime === DOCX_MIME || ext === 'docx') {
      const { value } = await mammoth.extractRawText({ buffer });
      return normalize(value, null);
    }

    if (mime === 'text/plain' || ext === 'txt') {
      return normalize(new TextDecoder('utf-8').decode(buffer), null);
    }

    return { ok: false, text: '', pageCount: null, error: '暂只支持 PDF / DOCX / TXT' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : '未知错误';
    return { ok: false, text: '', pageCount: null, error: `解析失败：${reason.slice(0, 160)}` };
  }
}