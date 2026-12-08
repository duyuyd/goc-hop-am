/**
 * Taxonomy for the Catholic hymn library.
 *
 * This file contains classification metadata only. It does not add copyrighted
 * lyrics, chord sheets, recordings, or external-source dependencies.
 */
export const CATHOLIC_HYMN_CATEGORY = Object.freeze({
  id: 'thanh-ca-cong-giao',
  name: 'Thánh ca Công giáo',
  genreId: 11,
  description: 'Thư viện thánh ca được phân loại theo năm Phụng vụ, cử hành và chủ đề.',
});

export const LITURGICAL_SEASONS = Object.freeze([
  { id: 'mua-vong', name: 'Mùa Vọng', cycle: 'nam-phung-vu' },
  { id: 'giang-sinh', name: 'Mùa Giáng Sinh', cycle: 'nam-phung-vu' },
  { id: 'thuong-nien', name: 'Mùa Thường Niên', cycle: 'nam-phung-vu' },
  { id: 'mua-chay', name: 'Mùa Chay', cycle: 'nam-phung-vu' },
  { id: 'tuan-thanh', name: 'Tuần Thánh', cycle: 'tam-nhat-vuot-qua' },
  { id: 'phuc-sinh', name: 'Mùa Phục Sinh', cycle: 'nam-phung-vu' },
  { id: 'le-trong', name: 'Các lễ trọng và lễ kính', cycle: 'cac-dip-le' },
]);

export const MASS_POSITIONS = Object.freeze([
  { id: 'nhap-le', name: 'Ca nhập lễ' },
  { id: 'tham-lam-dau-le', name: 'Thánh ca đầu lễ / nghi thức đầu lễ' },
  { id: 'danh-vinh', name: 'Thánh vịnh đáp ca' },
  { id: 'tung-ho-tin-mung', name: 'Tung hô Tin Mừng' },
  { id: 'dang-le', name: 'Ca dâng lễ' },
  { id: 'kinh-thanh-the', name: 'Kinh / ca Thánh Thánh Thánh' },
  { id: 'hiep-le', name: 'Ca hiệp lễ' },
  { id: 'tam-le', name: 'Ca tạ lễ / sau hiệp lễ' },
  { id: 'ket-le', name: 'Ca kết lễ' },
  { id: 'ngoai-thanh-le', name: 'Ngoài Thánh lễ' },
]);

export const DEVOTIONAL_TOPICS = Object.freeze([
  { id: 'duc-me', name: 'Đức Mẹ Maria' },
  { id: 'thanh-giuse', name: 'Thánh Giuse' },
  { id: 'cac-thanh', name: 'Các Thánh' },
  { id: 'thanh-the', name: 'Thánh Thể và Chầu Thánh Thể' },
  { id: 'chua-giesu', name: 'Chúa Giêsu' },
  { id: 'chua-thanh-than', name: 'Chúa Thánh Thần' },
  { id: 'thien-chua-cha', name: 'Thiên Chúa Cha' },
  { id: 'loi-chua', name: 'Lời Chúa và Thánh Kinh' },
  { id: 'tin-thac', name: 'Tin tưởng và phó thác' },
  { id: 'ta-on', name: 'Tạ ơn và chúc tụng' },
  { id: 'sam-hoi', name: 'Sám hối và hòa giải' },
  { id: 'cau-nguyen', name: 'Cầu nguyện' },
  { id: 'on-goi', name: 'Ơn gọi và đời sống tu trì' },
  { id: 'gia-dinh', name: 'Gia đình Công giáo' },
  { id: 'gioi-tre-thieu-nhi', name: 'Giới trẻ và thiếu nhi' },
  { id: 'truyen-giao', name: 'Truyền giáo' },
  { id: 'an-tang', name: 'An táng và cầu cho người qua đời' },
  { id: 'sinh-hoat-cong-doan', name: 'Sinh hoạt cộng đoàn' },
]);

export const HYMN_CREDITS = Object.freeze([
  { id: 'composer', name: 'Nhạc sĩ / người sáng tác nhạc' },
  { id: 'lyricist', name: 'Tác giả lời' },
  { id: 'translator', name: 'Người chuyển ngữ' },
  { id: 'arranger', name: 'Người phối khí / chuyển soạn' },
  { id: 'source', name: 'Nguồn bản văn / bản nhạc' },
]);

export const HYMN_REVIEW_STATES = Object.freeze([
  'draft',
  'metadata-reviewed',
  'rights-reviewed',
  'music-reviewed',
  'published',
  'withdrawn',
]);

const values = (entries) => new Set(entries.map((entry) => entry.id));

export function validateHymnMetadata(hymn) {
  const errors = [];
  if (!hymn || typeof hymn !== 'object' || Array.isArray(hymn)) {
    return ['Bản ghi phải là một đối tượng.'];
  }
  if (typeof hymn.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,119}$/.test(hymn.id)) {
    errors.push('id phải ổn định, duy nhất và không chứa thông tin thay đổi theo giao diện.');
  }
  if (typeof hymn.title !== 'string' || !hymn.title.trim() || hymn.title.length > 240) {
    errors.push('title là bắt buộc và tối đa 240 ký tự.');
  }
  for (const field of ['composers', 'lyricists', 'translators', 'seasons', 'massPositions', 'topics']) {
    if (hymn[field] !== undefined && (!Array.isArray(hymn[field]) || hymn[field].some((v) => typeof v !== 'string'))) {
      errors.push(field + ' phải là mảng chuỗi.');
    }
  }
  const check = (field, allowed) => {
    for (const value of hymn[field] || []) {
      if (!allowed.has(value)) errors.push(field + ' có mã phân loại không hợp lệ: ' + value);
    }
  };
  check('seasons', values(LITURGICAL_SEASONS));
  check('massPositions', values(MASS_POSITIONS));
  check('topics', values(DEVOTIONAL_TOPICS));
  if (hymn.reviewState && !HYMN_REVIEW_STATES.includes(hymn.reviewState)) {
    errors.push('reviewState không hợp lệ.');
  }
  if (hymn.rights && typeof hymn.rights !== 'object') {
    errors.push('rights phải là đối tượng mô tả quyền sử dụng.');
  }
  if (hymn.sources !== undefined && (!Array.isArray(hymn.sources) || hymn.sources.some((source) =>
    !source || typeof source !== 'object' || typeof source.name !== 'string' ||
    typeof source.url !== 'string' || !/^https:\/\//.test(source.url)))) {
    errors.push('Mỗi sources cần name và URL HTTPS chính xác.');
  }
  return errors;
}

export function filterCatholicHymns(hymns, filters = {}) {
  const normalize = (value) => String(value || '').replace(/[Đđ]/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').trim();
  const query = normalize(filters.q);
  return hymns.filter((hymn) => {
    if (filters.season && !(hymn.seasons || []).includes(filters.season)) return false;
    if (filters.massPosition && !(hymn.massPositions || []).includes(filters.massPosition)) return false;
    if (filters.topic && !(hymn.topics || []).includes(filters.topic)) return false;
    if (filters.composer && !(hymn.composers || []).some((name) => normalize(name).includes(normalize(filters.composer)))) return false;
    if (filters.lyricist && !(hymn.lyricists || []).some((name) => normalize(name).includes(normalize(filters.lyricist)))) return false;
    if (query) {
      const searchable = [hymn.title, hymn.subtitle, ...(hymn.composers || []), ...(hymn.lyricists || []),
        ...(hymn.translators || []), ...(hymn.topics || []), ...(hymn.tags || [])].map(normalize).join(' ');
      if (!searchable.includes(query)) return false;
    }
    return !filters.publishedOnly || hymn.reviewState === 'published';
  });
}
