const replacements = new Map([
  ['đ','d'],['Đ','d'],
  ['á','a'],['à','a'],['ả','a'],['ã','a'],['ạ','a'],['ă','a'],['ắ','a'],['ằ','a'],['ẳ','a'],['ẵ','a'],['ặ','a'],['â','a'],['ấ','a'],['ầ','a'],['ẩ','a'],['ẫ','a'],['ậ','a'],
  ['é','e'],['è','e'],['ẻ','e'],['ẽ','e'],['ẹ','e'],['ê','e'],['ế','e'],['ề','e'],['ể','e'],['ễ','e'],['ệ','e'],
  ['í','i'],['ì','i'],['ỉ','i'],['ĩ','i'],['ị','i'],
  ['ó','o'],['ò','o'],['ỏ','o'],['õ','o'],['ọ','o'],['ô','o'],['ố','o'],['ồ','o'],['ổ','o'],['ỗ','o'],['ộ','o'],['ơ','o'],['ớ','o'],['ờ','o'],['ở','o'],['ỡ','o'],['ợ','o'],
  ['ú','u'],['ù','u'],['ủ','u'],['ũ','u'],['ụ','u'],['ư','u'],['ứ','u'],['ừ','u'],['ử','u'],['ữ','u'],['ự','u'],
  ['ý','y'],['ỳ','y'],['ỷ','y'],['ỹ','y'],['ỵ','y'],
]);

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
