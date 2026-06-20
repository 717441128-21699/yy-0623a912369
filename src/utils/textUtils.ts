import { v4 as uuidv4 } from 'uuid';

export const generateId = (): string => uuidv4();

export const normalizeText = (text: string): string => {
  return text
    .toLowerCase()
    .replace(/[\s,，、。.()（）\[\]【】]/g, '')
    .replace(/[一二三四五六七八九十]/g, (char) => {
      const map: Record<string, string> = {
        '一': '1', '二': '2', '三': '3', '四': '4', '五': '5',
        '六': '6', '七': '7', '八': '8', '九': '9', '十': '10',
      };
      return map[char] || char;
    });
};

export const extractQuantity = (text: string): { name: string; quantity: number } => {
  const cnMap: Record<string, number> = {
    '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5,
    '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
  };
  const unitWords = ['支', '盒', '包', '瓶', '个', '套', '卷', '根', '桶', '箱', '袋'];
  const unitPattern = unitWords.join('|');

  for (const unit of unitWords) {
    const cnNumPattern = new RegExp(`([${Object.keys(cnMap).join('')}]|[1-9]\\d*)\\s*${unit}`);
    const match = text.match(cnNumPattern);
    if (match) {
      const qtyStr = match[1];
      const quantity = Object.prototype.hasOwnProperty.call(cnMap, qtyStr)
        ? cnMap[qtyStr]
        : parseInt(qtyStr, 10);
      if (quantity && quantity > 0) {
        const name = text.replace(match[0], '').trim();
        return { name: name || text.trim(), quantity };
      }
    }
  }

  return { name: text.trim(), quantity: 1 };
};

export const splitOrderItems = (rawText: string): string[] => {
  return rawText
    .split(/[,，、；;\n\r]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
};

export const calculateSimilarity = (a: string, b: string): number => {
  const normA = normalizeText(a);
  const normB = normalizeText(b);

  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) return 0.85;

  let matches = 0;
  for (const char of normA) {
    if (normB.includes(char)) matches++;
  }
  return matches / Math.max(normA.length, normB.length);
};
