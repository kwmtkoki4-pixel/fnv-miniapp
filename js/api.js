// LINEログインとデータの読み書き。
// API_URL が空、または URL に ?demo=1 がついているときはデモデータで動く。
(function () {
  const C = window.FNV_CONFIG;
  const params = new URLSearchParams(location.search);
  const DEMO = !C.API_URL || params.get('demo') === '1';

  let idToken = null;
  let lineProfile = null;
  let userId = '';
  // 招待リンク (?ref=xxxx) の紹介コード。ログインで画面が切り替わっても消えないよう保存しておく
  let ref = '';
  function readRef() {
    let r = new URLSearchParams(location.search).get('ref') || '';
    if (!r) { const st = new URLSearchParams(location.search).get('liff.state'); if (st) r = new URLSearchParams(st.replace(/^[^?]*\?/, '')).get('ref') || ''; }
    r = r.replace(/[^0-9a-f]/gi, '').slice(0, 20);
    try { if (r) sessionStorage.setItem('fnv_ref', r); else r = sessionStorage.getItem('fnv_ref') || ''; } catch (e) {}
    ref = r;
  }
  readRef();

  async function initLiff() {
    if (DEMO && !window.liff) return;
    try {
      await liff.init({ liffId: C.LIFF_ID });
    } catch (e) {
      if (DEMO) return; // デモなら LINE の外でも動かす
      throw new Error('LINEの初期化に失敗しました: ' + e.message);
    }
    if (!liff.isLoggedIn()) {
      if (DEMO && !liff.isInClient()) return;
      liff.login({ redirectUri: location.href });
      await new Promise(() => {}); // ログイン画面へ移動するまで待つ
    }
    readRef();
    idToken = liff.getIDToken();
    try { userId = (liff.getDecodedIDToken() || {}).sub || ''; } catch (e) { userId = ''; }
    try { lineProfile = await liff.getProfile(); } catch (e) { lineProfile = null; }
  }

  async function call(action, data) {
    if (DEMO) return Demo.call(action, Object.assign({ ref }, data || {}), lineProfile);
    const res = await fetch(C.API_URL, {
      method: 'POST',
      // text/plain にすると GAS へのリクエストで事前確認(CORS)が発生しない
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, idToken, ref }, data || {}))
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  }

  // ---------- デモデータ ----------
  const Demo = (function () {
    const today = new Date();
    const ymd = (d) => d.toISOString().slice(0, 10);
    const add = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
    const state = {
      me: null,
      members: [
        { id: 'm1', name: '扈山 哲平', company: 'FNV 代表', title: '代表', bio: '半径5mを幸せに。100年続く祭りを、本気の仲間と一緒につくります。', interests: '祭りづくり、採用、人材育成', sns: '', photoUrl: '', rank: 'アンバサダー', joinedAt: '2026.10', inviteCount: 5 },
        { id: 'm2', name: '中村 颯太', company: '福岡大学', title: '3年', bio: '就活の前に、大学の外で本気の大人と話してみたくて入会しました。', interests: 'イベント企画、SNS', sns: '', photoUrl: '', rank: 'キーマン', joinedAt: '2026.11', inviteCount: 2 },
        { id: 'm3', name: '田中 健太', company: '居酒屋たなか', title: '代表', bio: '天神で居酒屋を3店舗。祭りに屋台を出したいです。', interests: '飲食、屋台', sns: '', photoUrl: '', rank: 'レギュラー', joinedAt: '2026.11', inviteCount: 1 },
        { id: 'm4', name: '山本 彩', company: 'フリーランス', title: 'デザイナー', bio: '祭りのロゴやポスターを自分の手でつくってみたい。', interests: 'デザイン、ブランディング', sns: '', photoUrl: '', rank: 'レギュラー', joinedAt: '2026.12', inviteCount: 0 },
        { id: 'm5', name: '井上 蓮', company: '専門学校', title: '1年', bio: '福岡に残るか迷っていて、この街の面白い人に会いたかった。', interests: '映像', sns: '', photoUrl: '', rank: 'ルーキー', joinedAt: '2026.12', inviteCount: 0 }
      ],
      events: [
        { eventId: 'e1', date: ymd(add(19)), title: 'FNV 交流会', start: '', venue: '天神（会場は個別にご連絡します）', note: '奮ってご参加ください。知り合いを誘っての参加も大歓迎です。会員以外の方もゲストとして参加できます。', deadline: ymd(add(13)), type: '交流会', yesCount: 8, guestCount: 3 },
        { eventId: 'e2', date: ymd(add(33)), title: '定例会：各社プレゼンとフィードバック', start: '', venue: '天神', note: '', deadline: ymd(add(26)), type: '定例会', yesCount: 3 },
        { eventId: 'e3', date: ymd(add(61)), title: 'FNV 交流会', start: '', venue: '天神', note: '', deadline: ymd(add(54)), type: '交流会', yesCount: 0 },
        { eventId: 'e4', date: ymd(add(89)), title: 'FNV 交流会', start: '', venue: '天神', note: '', deadline: ymd(add(82)), type: '交流会', yesCount: 0 }
      ],
      answers: {},
      guests: {},
      news: [
        { id: 'n2', date: ymd(add(-2)), type: '祭りの進捗', title: '祭りの名前が「Fukuoka New Vintage」に決まりました', body: '定例会で話し合い、祭りの名前が決まりました。\n福岡の新しいヴィンテージ＝100年後に「古き良き」と言われる祭りを、いまからつくります。', image: '', published: true },
        { id: 'n1', date: ymd(add(-12)), type: '祭りの進捗', title: 'ドローンショーのシミュレーションを作りました', body: 'アクロス福岡の上空で、どのくらいの機数でどんな絵が描けるかを試せるシミュレーターができました。次回の定例会で見てもらいます。', image: '', published: true }
      ],
      archive: [
        { eventId: 'e0', date: ymd(add(-20)), title: 'FNV キックオフ交流会', type: '交流会', venue: '天神', report: '学生から経営者まで12名が集まりました。自己紹介のあと、「どんな祭りにしたいか」を全員で出し合い、100を超えるアイデアが出ました。次回はこのアイデアを絞り込みます。', photos: [], yesCount: 12 }
      ]
    };
    function adminData() {
      const all = state.members.concat(state.me ? [state.me] : []);
      const fake = { e1: { yes: ['中村 颯太', '田中 健太'], maybe: ['山本 彩'], no: [] }, e2: { yes: ['扈山 哲平'], maybe: [], no: ['井上 蓮'] } };
      return {
        events: state.events.map((e) => {
          const f = fake[e.eventId] || { yes: [], maybe: [], no: [] };
          const mine = state.answers[e.eventId];
          const L = { yes: f.yes.slice(), maybe: f.maybe.slice(), no: f.no.slice() };
          if (mine && state.me) L[mine].push(state.me.name);
          const answered = [].concat(L.yes, L.maybe, L.no);
          const g = state.guests[e.eventId];
          const guests = (e.eventId === 'e1' ? [{ by: '中村 颯太', count: 1, names: '' }, { by: '田中 健太', count: 2, names: '佐藤さん\n伊藤さん' }] : []).concat(g && g.count && state.me ? [{ by: state.me.name, count: g.count, names: g.names }] : []);
          return Object.assign({ report: '', photos: [] }, e, L, { guests, guestCount: guests.reduce((n, x) => n + x.count, 0), published: e.published !== false, none: all.map((m) => m.name).filter((n) => answered.indexOf(n) < 0) });
        }).concat(state.archive.map((e) => Object.assign({ yes: [], maybe: [], no: [], none: [], published: true, deadline: '', note: '', start: '' }, e)))
          .sort((a, b) => a.date.localeCompare(b.date)),
        news: state.news.slice(),
        members: all.map((m, i) => {
          const f = [[3, 0, 0, 0, 4.5, 12], [2, 1, 0, 0, 3, 6], [2, 0, 1, 0, 1.5, 3], [1, 1, 0, 1, 0.5, 0], [0, 0, 1, 1, 0, 0]][i] || [0, 0, 0, 0, null, 0];
          const mine = state.answers;
          return { name: m.name, photoUrl: m.photoUrl, rank: m.rank, joinedAt: m.joinedAt, events: 3,
            yes: f[0] + (m.id === 'me' ? Object.values(mine).filter((v) => v === 'yes').length : 0), maybe: f[1], no: f[2], none: f[3],
            leadDays: f[4], lastYes: f[0] ? ymd(add(-20)) : '', guests: f[0], invites: m.inviteCount || 0, points: f[5], autoPoints: Math.max(f[5] - 2, 0), manualPoints: Math.min(f[5], 2), candidate: f[5] >= 10 && m.rank === 'ルーキー' ? 'レギュラー' : '' };
        })
      };
    }
    function payload() {
      return {
        me: state.me ? Object.assign({}, state.me, { guestCount: Object.values(state.guests).reduce((n, g) => n + g.count, 0) }) : null,
        members: state.me ? state.members.concat([state.me]) : [],
        events: state.events.filter((e) => e.published !== false).map((e) => {
          const g = state.guests[e.eventId] || { count: 0, names: '' };
          return Object.assign({}, e, { myAnswer: state.answers[e.eventId] || '', myGuests: g, guestCount: (e.guestCount || 0) + g.count });
        }),
        ver: 'v8',
        admin: state.me ? adminData() : null,
        archive: state.archive.slice(),
        news: state.news.filter((n) => n.published),
        inviter: state.me ? '' : (state.ref ? '扈山 哲平' : ''),
        demo: true
      };
    }
    return {
      call(action, data, profile) {
        return new Promise((resolve, reject) => setTimeout(() => {
          try {
            if (data.ref) state.ref = data.ref;
            if (action === 'bootstrap' || action === 'admin') return resolve(payload());
            if (action === 'saveProfile') {
              const p = data.profile;
              const first = !state.me;
              state.me = Object.assign(state.me || { id: 'me', rank: 'ルーキー', isAdmin: true, inviteCode: 'demo01', joinedAt: ymd(today).slice(0, 7).replace('-', '.'), inviteCount: 0 }, p,
                { photoUrl: data.photoData || (state.me && state.me.photoUrl) || (profile && profile.pictureUrl) || '' });
              if (first) { const by = state.ref ? '扈山 哲平' : p.referrer; const m = state.members.find((x) => x.name === by); if (m) m.inviteCount += 1; }
              return resolve(payload());
            }
            if (action === 'adminSaveEvent') {
              const e = data.event;
              if (!e.date || !e.title) throw new Error('開催日とタイトルを入力してください');
              const past = state.archive.find((x) => x.eventId === e.eventId);
              if (past) { Object.assign(past, e); return resolve(payload()); }
              const cur = state.events.find((x) => x.eventId === e.eventId);
              if (cur) Object.assign(cur, e);
              else state.events.push(Object.assign({ eventId: 'e' + Date.now(), yesCount: 0 }, e));
              state.events.sort((a, b) => a.date.localeCompare(b.date));
              return resolve(payload());
            }
            if (action === 'adminSaveNews') {
              const n = data.news;
              if (!n.date || !n.title) throw new Error('日付とタイトルを入力してください');
              const cur = state.news.find((x) => x.id === n.id);
              if (cur) Object.assign(cur, n); else state.news.push(Object.assign({}, n, { id: 'n' + Date.now() }));
              state.news.sort((a, b) => b.date.localeCompare(a.date));
              return resolve(payload());
            }
            if (action === 'answer') {
              const cur = state.answers[data.eventId];
              if (cur === 'yes') throw new Error('「参加」で確定済みのため変更できません。行けなくなった場合は運営に直接ご連絡ください。');
              state.answers[data.eventId] = data.answer;
              const ev = state.events.find((e) => e.eventId === data.eventId);
              if (ev && data.answer === 'yes') { ev.yesCount += 1; state.guests[data.eventId] = data.guests || { count: 0, names: '' }; }
              return resolve(payload());
            }
            if (action === 'setGuests') { state.guests[data.eventId] = data.guests; return resolve(payload()); }
            throw new Error('unknown action');
          } catch (e) { reject(e); }
        }, 250));
      }
    };
  })();

  window.FNV_API = {
    DEMO,
    initLiff,
    call,
    lineProfile: () => lineProfile,
    userId: () => userId,
    ref: () => ref,
    isInLine: () => !!(window.liff && liff.isInClient && liff.isInClient())
  };
})();
