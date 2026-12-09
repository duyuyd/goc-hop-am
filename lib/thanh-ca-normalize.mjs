export function normalizeVietnamese(value = '') {
  return String(value)
    .normalize('NFC')
    .replace(/[Đđ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function ftsQuery(value = '') {
  const normalized = normalizeVietnamese(value);
  const tokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];
  return tokens.map((token) => '"' + token.replace(/"/g, '""') + '"').join(' AND ');
}
