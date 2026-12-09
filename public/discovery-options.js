export const GENRES = [
 {id:1,name:'Nhạc Vàng',slug:'nhac-vang',icon:'🎵'},
 {id:2,name:'Nhạc Trữ tình',slug:'nhac-tru-tinh',icon:'💕'},
 {id:3,name:'Nhạc Trẻ',slug:'nhac-tre',icon:'🔥'},
 {id:4,name:'Nhạc Quê hương',slug:'nhac-que-huong',icon:'🌿'},
 {id:5,name:'Nhạc Ngoại lời Việt',slug:'nhac-ngoai-loi-viet',icon:'🌍'},
 {id:6,name:'Nhạc Đỏ',slug:'nhac-do',icon:'🚩'},
 {id:7,name:'Nhạc Dân ca',slug:'nhac-dan-ca',icon:'🛶'},
 {id:8,name:'Nhạc Quốc tế',slug:'nhac-quoc-te',icon:'🌐'},
 {id:9,name:'Nhạc Học trò',slug:'nhac-hoc-tro',icon:'🎓'},
 {id:10,name:'Nhạc Thiếu nhi',slug:'nhac-thieu-nhi',icon:'🧸'},
 {id:11,name:'Nhạc Thánh ca',slug:'nhac-thanh-ca',icon:'✨',href:'/thanh-ca'},
 {id:12,name:'Nhạc Phật giáo',slug:'nhac-phat-giao',icon:'☸️'},
 {id:13,name:'Nhạc Chế - Vui',slug:'nhac-che-vui',icon:'😄'}
];

export const rhythms = [
  'Boléro', 'Slow', 'Slow Rock', 'Slow Surf', 'Blues', 'Ballad', 'Chachacha', 'Disco', 'Rhumba', 'Tango',
  'Boston', 'Fox', 'Rock', 'Valse', 'Bossa Nova', 'Pop', 'Habanera', 'Twist', 'March', 'Pasodoble',
  'Slow Ballad', 'Rap', 'Samba', 'Pop Ballad', 'Rock Ballad',
];

export const letters = ['0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

export function musicDirectory(params, genres = GENRES) {
  const view = params.get('view') || 'sheets';
  const page = Number(params.get('page') || 0);
  if (!Number.isInteger(page) || page < 0 || page > 2000) throw new Error('invalid_page');
  const url = new URL('https://hopamviet.vn/');
  if (view === 'sheets') {
    const q = (params.get('q') || '').trim().normalize('NFC').slice(0, 120);
    if (q) {
      url.pathname = '/chord/search';
      url.searchParams.set('song', q);
      url.searchParams.set('type', params.get('type') === 'composer' ? 'composer' : 'title');
    } else {
      const id = params.get('genre');
      const genre = genres.find(entry => String(entry.id) === id);
      if (id && !genre) throw new Error('invalid_genre');
      if (genre?.href) {
        url.pathname = genre.href;
      } else {
        url.pathname = genre ? '/sheet/category/' + genre.id + '/' + genre.slug : '/sheet';
      }
    }
  } else if (view === 'rhythm') {
    const id = Number(params.get('rhythm') || 1);
    if (!Number.isInteger(id) || id < 1 || id > rhythms.length) throw new Error('invalid_rhythm');
    const slug = rhythms[id - 1].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll(' ', '-');
    url.pathname = '/chord/rhythm/' + id + '/' + slug;
  } else if (view === 'singer' || view === 'composer') {
    url.pathname = view === 'singer' ? '/info/singers' : '/info/composers';
    const letter = params.get('letter') || '';
    if (letter && !letters.includes(letter)) throw new Error('invalid_letter');
    if (letter) url.searchParams.set('letter', letter);
  } else {
    throw new Error('invalid_view');
  }
  const sheetList = url.pathname.startsWith('/sheet');
  const hymnList = url.pathname === '/thanh-ca';
  if (page) url.searchParams.set('page', String(sheetList ? page + 1 : page));
  return {view, page, url, sheetList, hymnList};
}

