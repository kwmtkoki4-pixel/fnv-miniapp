/**
 * FNV メンバー（LINEミニアプリ）のデータ置き場
 * スプレッドシートの「拡張機能 > Apps Script」に貼り付けて使います。
 *
 * 1. このコードを貼って保存
 * 2. 関数「setup」を選んで実行（シートが自動で作られます）
 * 3. デプロイ > 新しいデプロイ > 種類「ウェブアプリ」
 *    実行するユーザー: 自分 ／ アクセスできるユーザー: 全員
 * 4. 出てきたURLを、アプリの js/config.js の API_URL に入れる
 */

const TZ = 'Asia/Tokyo';
const RANKS = ['ルーキー', 'レギュラー', 'キーマン', 'アンバサダー'];

const SHEETS = {
  'メンバー': ['userId', '氏名', '会社名・学校名', '役職・学年', '事業内容・自己紹介', 'つながりたい分野', 'HP・SNS', '写真URL', 'ランク', '入会年月', '紹介者', '登録日時', '更新日時', '運営', 'ポッドキャストで話せること', '転機', '熱中していること', '顔出し同意', '祭りや福岡の思い出'],
  'イベント': ['イベントID', '開催日', 'タイトル', '開始時刻', '場所', '告知文', '回答締切', '種類', '公開', 'レポート', '写真URL'],
  'お知らせ': ['ID', '日付', '種類', 'タイトル', '本文', '画像URL', '公開'],
  '出欠': ['イベントID', 'userId', '氏名', '回答', '回答日時', 'ゲスト人数', 'ゲスト名'],
  'ポイント記録': ['日付', '氏名', '内容', 'ポイント', 'メモ'],
  'ロードマップ': ['時期', '内容', '状態'],
  'ポイントルール': ['ルールID', '内容', 'ポイント', '付け方', '説明'],
  'ポイント（自動）': ['日付', '氏名', '内容', 'ポイント', '根拠'],
  '設定': ['項目', '値', '説明']
};

// ---------- 初回だけ実行 ----------
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const head = SHEETS[name];
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#13122a').setFontColor('#f5f4fa');
    sh.setFrozenRows(1);
  });
  const ev = ss.getSheetByName('イベント');
  if (ev.getLastRow() < 2) {
    ev.appendRow(['e20261222', '2026-12-22', 'FNV 交流会', '', '天神（会場は個別にご連絡します）',
      '奮ってご参加ください。知り合いを誘っての参加も大歓迎です。会員以外の方もゲストとして参加できます。', '2026-12-16', '交流会', true]);
    ev.getRange('I2').insertCheckboxes().setValue(true);
  }
  ev.getRange('B:B').setNumberFormat('yyyy-mm-dd');
  ev.getRange('G:G').setNumberFormat('yyyy-mm-dd');
  ev.getRange('D:D').setNumberFormat('@');
  ss.getSheetByName('メンバー').getRange('J:J').setNumberFormat('@');
  ss.getSheetByName('メンバー').getRange('N2:N1000').insertCheckboxes();
  const rank = ss.getSheetByName('メンバー');
  rank.getRange('I2:I1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(RANKS, true).build());
  const st = ss.getSheetByName('設定');
  st.getRange('B:B').setNumberFormat('@');
  if (st.getLastRow() < 2) {
    st.appendRow(['チャネルID', '2012959699,2012959701,2012959702', 'LIFF IDの「-」より前の数字。開発用・審査用・本番用をカンマ区切りで']);
  }
  const nw = ss.getSheetByName('お知らせ');
  nw.getRange('B:B').setNumberFormat('yyyy-mm-dd');
  const s1 = ss.getSheetByName('シート1');
  if (s1 && ss.getSheets().length > 1 && s1.getLastRow() === 0) ss.deleteSheet(s1);
}

// ---------- 入口 ----------
function doGet() {
  return json({ ok: true, app: 'FNV メンバー' });
}

// 新しい版で増えたシートや列を、setup をやり直さなくても自動で足す
const SCHEMA_VER = 'v10';
const DEFAULT_ROADMAP = [
  ['2026年12月', '祭りの方向性を決める', '進行中'],
  ['2027年1〜3月', '企画・会場・協賛を固める', '予定'],
  ['2027年4〜6月', '担当チームで準備を進める', '予定'],
  ['2027年7〜8月', '告知と最終準備', '予定'],
  ['2027年9月', '第1弾の祭りを開催', '予定']
];
const PUBLIC_SETTINGS = [
  ['Instagram', '', '祭りページに表示するリンク（空欄なら表示しない）'],
  ['X', '', '同上'],
  ['ポッドキャスト', '', '同上'],
  ['LP', '', '同上（FNVとは）'],
  ['通知メール', '', '出欠の回答・新しい登録をメールで知らせる宛先（カンマ区切りで複数可）。空欄ならこのスプシの持ち主に届く。「オフ」で停止'],
  ['LINE通知', 'オフ', '「オン」にすると運営メンバー（メンバーシートの運営にチェック）のLINEにも届く。公式LINEの月の送信数を使います。スクリプトプロパティ LINE_TOKEN が必要'],
  ['目標人数', '38', 'ホームの「◯名まで、あと◯名」に使う人数。空欄にすると表示しない'],
  ['目標の期限', '2027-06-15', '目標人数に届きたい日（例：2027-06-15）'],
  ['1人あたりの招待の目安', '3', '期限までに1人が交流会へ誘う人数の目安。空欄にすると目安を表示しない'],
  ['祭りページに活動写真', 'オフ', '「オン」にすると、過去のイベントの写真が、誰でも見られる祭りページにも出る。オフならメンバー用アプリだけ']
];
// ポイントルールの初期値。点数はシート「ポイントルール」で変えられる（0にするとそのルールは止まる）
const DEFAULT_RULES = [
  ['answer_ontime', '締切までに出欠を回答', 1, '自動', 'イベントごとに1回'],
  ['attend', '交流会・定例会に参加', 3, '自動', '開催日を過ぎたイベントに「参加」と回答していた人。当日来なかった人は「無断欠席」を手入力'],
  ['referral_register', '紹介した人が登録', 3, '自動', 'メンバーシートの「紹介者」で判定'],
  ['referral_attend', '紹介した人が交流会に参加', 5, '自動', '紹介した人が初めてイベントに参加したとき1回'],
  ['team', '祭りの担当チームで動く', 5, '手入力', '月ごとに「ポイント記録」シートへ'],
  ['noshow', '「参加」で確定して無断欠席', -3, '手入力', '「ポイント記録」シートへ'],
  ['rank_regular', 'ランクの目安：レギュラー', 10, '目安', 'この点数を超えた人を「ランクアップ候補」として運営画面に表示'],
  ['rank_keyman', 'ランクの目安：キーマン', 30, '目安', '同上。アンバサダーは運営が任命']
];
function ensureSchema() {
  const cache = CacheService.getScriptCache();
  if (cache.get('schema') === SCHEMA_VER) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const head = SHEETS[name];
    const cur = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (head.some((h, i) => cur[i] !== h)) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#13122a').setFontColor('#f5f4fa');
      sh.setFrozenRows(1);
    }
  });
  const rs = ss.getSheetByName('ポイントルール');
  if (rs.getLastRow() < 2) rs.getRange(2, 1, DEFAULT_RULES.length, 5).setValues(DEFAULT_RULES);
  const rm = ss.getSheetByName('ロードマップ');
  if (rm.getLastRow() < 2) {
    rm.getRange(2, 1, DEFAULT_ROADMAP.length, 3).setValues(DEFAULT_ROADMAP);
    rm.getRange('C2:C50').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['済み', '進行中', '予定'], true).build());
  }
  const st = ss.getSheetByName('設定');
  const have = st.getRange(1, 1, Math.max(st.getLastRow(), 1), 1).getValues().map((r) => r[0]);
  PUBLIC_SETTINGS.filter((r) => have.indexOf(r[0]) < 0).forEach((r) => st.appendRow(r));
  TABLES = {};
  renameOldPhotos();
  keepAllIcons();
  sortPhotos();
  cache.put('schema', SCHEMA_VER, 21600);
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    // 祭りページ（ログイン不要・誰でも見られる）。個人情報は返さない
    if (req.action === 'publicFestival') { ensureSchema(); return json(publicFestival()); }
    const userId = verifyIdToken(req.idToken);
    ensureSchema();
    const lock = LockService.getScriptLock();
    if (req.action !== 'bootstrap') lock.waitLock(10000);
    try {
      // lite: 運営用の一覧とポイントの計算を省いて軽く返す（運営タブを開いたときに 'admin' で読む）
      if (req.action === 'bootstrap') return json(payload(userId, req.ref, req.lite));
      if (req.action === 'admin') { requireAdmin(userId); return json(payload(userId)); }
      if (req.action === 'saveProfile') { saveProfile(userId, req.profile || {}, req.pictureUrl, req.photoData, req.ref); return json(payload(userId, '', req.lite)); }
      if (req.action === 'answer') { saveAnswer(userId, String(req.eventId), String(req.answer), req.guests); return json(payload(userId, '', req.lite)); }
      if (req.action === 'setGuests') { saveGuests(userId, String(req.eventId), req.guests || {}); return json(payload(userId, '', req.lite)); }
      if (req.action === 'adminSaveEvent') { requireAdmin(userId); saveEvent(req.event || {}); return json(payload(userId)); }
      if (req.action === 'adminSaveNews') { requireAdmin(userId); saveNews(req.news || {}); return json(payload(userId)); }
      throw new Error('不明な操作です');
    } finally {
      if (req.action !== 'bootstrap') lock.releaseLock();
    }
  } catch (err) {
    return json({ error: String(err && err.message || err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- LINEのIDトークン確認 ----------
function verifyIdToken(idToken) {
  if (!idToken) throw new Error('LINEにログインしてから開いてください');
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  const hit = cache.get(key);
  if (hit) return hit;
  // トークンの中身から発行元のチャネル(aud)を読み、許可リストにあるかを確認してから LINE に検証してもらう
  let aud = '';
  try {
    const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = part + '==='.slice((part.length + 3) % 4);
    aud = String(JSON.parse(Utilities.newBlob(Utilities.base64Decode(pad)).getDataAsString()).aud || '');
  } catch (e) { throw new Error('ログイン情報を読み取れませんでした'); }
  const ids = String(setting('チャネルID') || '').split(/[,、\s]+/).map((s) => s.trim()).filter(Boolean);
  if (ids.indexOf(aud) < 0) {
    throw new Error('許可されていないチャネルです（' + aud + '）。設定シートのチャネルIDにこの番号を追加してください');
  }
  const res = UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'post', payload: { id_token: idToken, client_id: aud }, muteHttpExceptions: true
  });
  const body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() !== 200) {
    throw new Error('ログインの確認に失敗しました（' + (body.error_description || res.getResponseCode()) + '）。アプリを開き直してください');
  }
  // LINEのログイン情報の期限（約1時間）までは、同じ確認を繰り返さない
  const left = Number(body.exp) - Math.floor(Date.now() / 1000);
  cache.put(key, body.sub, Math.max(60, Math.min(left || 600, 3600)));
  return body.sub;
}

function publicFestival() {
  const news = table('お知らせ').rows
    .filter((r) => r['ID'] && isTrue(r['公開']))
    .map(toNews)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 20)
    .map((n) => ({ date: n.date, type: n.type, title: n.title, body: n.body, image: n.image }));
  const roadmap = table('ロードマップ').rows
    .filter((r) => String(r['内容'] || '').trim())
    .map((r) => ({ when: String(r['時期'] || ''), what: String(r['内容']), state: String(r['状態'] || '予定') }));
  const links = {};
  ['Instagram', 'X', 'ポッドキャスト', 'LP'].forEach((k) => {
    const v = String(setting(k) || '').trim();
    if (/^https:\/\//.test(v)) links[k] = v;
  });
  const members = table('メンバー').rows.filter((r) => r.userId && r['氏名']).length;
  // 活動の様子: 開催済みの公開イベントのうち、写真があるもの（レポート本文や参加者名は出さない）。設定シートで「オン」にしたときだけ出す
  const today = ymd(new Date());
  const activities = (String(setting('祭りページに活動写真')).trim() !== 'オン' ? [] : table('イベント').rows)
    .filter((r) => r['イベントID'] && isTrue(r['公開']) && ymd(r['開催日']) < today && splitUrls(r['写真URL']).length)
    .sort((a, b) => ymd(b['開催日']).localeCompare(ymd(a['開催日'])))
    .slice(0, 10)
    .map((r) => ({ date: ymd(r['開催日']), title: String(r['タイトル'] || ''), type: String(r['種類'] || ''), photos: splitUrls(r['写真URL']) }));
  return { news, roadmap, links, members, activities };
}

function setting(name) {
  const rows = table('設定').rows;
  const r = rows.find((x) => x['項目'] === name);
  return r ? r['値'] : '';
}

// ---------- シート読み書き ----------
function sheet(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
// 1回の呼び出しの中で同じシートを何度も読まない。書き込んだら読み直す
let TABLES = {};
function table(name) {
  if (!TABLES[name]) TABLES[name] = readTable(name);
  return TABLES[name];
}
function readTable(name) {
  const sh = sheet(name);
  const v = sh.getDataRange().getValues();
  const head = v.shift() || [];
  return { sh, head, rows: v.map((r, i) => { const o = { _row: i + 2 }; head.forEach((h, j) => { o[h] = r[j]; }); return o; }) };
}
function ymd(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').trim().replace(/\//g, '-');
}
function now() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
// 行を書き込む。更新のときは obj にない列の値（運営チェックなど）をそのまま残す。
// 追加のときは、チェックボックスだけが入った行を飛ばさないよう、A列が空の最初の行に書く。
function writeRow(t, rowNum, obj) {
  if (!rowNum) {
    const colA = t.sh.getRange(1, 1, Math.max(t.sh.getLastRow(), 1), 1).getValues();
    rowNum = colA.length + 1;
    for (let i = 1; i < colA.length; i++) { if (colA[i][0] === '') { rowNum = i + 1; break; } }
  }
  const range = t.sh.getRange(rowNum, 1, 1, t.head.length);
  const old = range.getValues()[0];
  range.setValues([t.head.map((h, j) => (h in obj ? obj[h] : old[j]))]);
  TABLES = {};
  return rowNum;
}

// ---------- 画面に返すデータ ----------
// 連れてくる人数の合計（「参加」の人の分だけ）
function guestsOf(a) { return a && a['回答'] === '参加' ? Math.max(0, Math.floor(Number(a['ゲスト人数']) || 0)) : 0; }
function sumGuests(att, id) { return att.filter((a) => String(a['イベントID']) === id).reduce((n, a) => n + guestsOf(a), 0); }
// 人数の目標（「設定」シートで変えられる）
function goal() {
  const n = Number(setting('目標人数')) || 0;
  return n > 0 ? { count: n, date: ymd(setting('目標の期限')), perMember: Number(setting('1人あたりの招待の目安')) || 0 } : null;
}

function payload(userId, ref, lite) {
  const mt = table('メンバー');
  const meRow = mt.rows.find((r) => r.userId === userId);
  if (!meRow) {
    // 未登録: 招待リンクから来た人には、紹介者の名前だけ返す
    const by = ref ? mt.rows.find((r) => r.userId && inviteCode(r.userId) === String(ref)) : null;
    return { me: null, members: [], events: [], inviter: by ? by['氏名'] : '', ver: SCHEMA_VER };
  }

  const members = mt.rows.filter((r) => r.userId && r['氏名']);
  const inviteCount = {};
  members.forEach((r) => { const by = nm(r['紹介者']); if (by) inviteCount[by] = (inviteCount[by] || 0) + 1; });
  const toMember = (r, i) => ({
    id: r.userId === userId ? 'me' : 'm' + r._row,
    name: r['氏名'], company: r['会社名・学校名'], title: r['役職・学年'], bio: r['事業内容・自己紹介'],
    interests: r['つながりたい分野'], sns: r['HP・SNS'], photoUrl: r['写真URL'],
    rank: RANKS.indexOf(r['ランク']) >= 0 ? r['ランク'] : 'ルーキー',
    joinedAt: String(r['入会年月'] || ''), inviteCount: inviteCount[nm(r['氏名'])] || 0
  });

  const today = ymd(new Date());
  const att = table('出欠').rows;
  const evRows = table('イベント').rows.filter((r) => r['イベントID'] && isTrue(r['公開']));
  // 開催日が空欄のイベントは「日程未定」として最後に出す（回答はできない）
  const evKey = (r) => ymd(r['開催日']) || '9999';
  const events = evRows.filter((r) => !ymd(r['開催日']) || ymd(r['開催日']) >= today)
    .sort((a, b) => evKey(a).localeCompare(evKey(b)))
    .map((r) => {
      const id = String(r['イベントID']);
      const mine = att.find((a) => String(a['イベントID']) === id && a.userId === userId);
      return {
        eventId: id, date: ymd(r['開催日']), title: r['タイトル'], start: r['開始時刻'] instanceof Date ? Utilities.formatDate(r['開始時刻'], TZ, 'H:mm') + '〜' : String(r['開始時刻'] || ''),
        venue: r['場所'], note: r['告知文'], deadline: ymd(r['回答締切']), type: r['種類'],
        yesCount: att.filter((a) => String(a['イベントID']) === id && a['回答'] === '参加').length,
        guestCount: sumGuests(att, id),
        myAnswer: mine ? ({ '参加': 'yes', '未定': 'maybe', '不参加': 'no' })[mine['回答']] || '' : '',
        myGuests: { count: guestsOf(mine), names: mine ? String(mine['ゲスト名'] || '') : '' }
      };
    });

  // 過去のイベント（アーカイブ）
  const archive = evRows.filter((r) => ymd(r['開催日']) && ymd(r['開催日']) < today)
    .sort((a, b) => ymd(b['開催日']).localeCompare(ymd(a['開催日'])))
    .map((r) => {
      const id = String(r['イベントID']);
      return {
        eventId: id, date: ymd(r['開催日']), title: r['タイトル'], type: r['種類'], venue: r['場所'],
        report: String(r['レポート'] || ''), photos: splitUrls(r['写真URL']), guestCount: sumGuests(att, id),
        yesCount: att.filter((a) => String(a['イベントID']) === id && a['回答'] === '参加').length
      };
    });
  const news = table('お知らせ').rows
    .filter((r) => r['ID'] && isTrue(r['公開']))
    .map(toNews)
    .sort((a, b) => b.date.localeCompare(a.date));

  const me = toMember(meRow);
  me.isAdmin = isTrue(meRow['運営']);
  // ポッドキャスト用の回答は本人の編集画面にだけ返す（メンバー一覧には出さない）
  me.talkTopics = String(meRow['ポッドキャストで話せること'] || '');
  me.turningPoint = String(meRow['転機'] || '');
  me.passion = String(meRow['熱中していること'] || '');
  me.festival = String(meRow['祭りや福岡の思い出'] || '');
  me.faceConsent = !!String(meRow['顔出し同意'] || '').trim();
  me.inviteCode = inviteCode(userId);
  me.referrer = String(meRow['紹介者'] || '');
  // 自分が交流会に誘った人（公開中のイベントに「参加」で書いたゲストの合計）
  const evIds = evRows.map((r) => String(r['イベントID']));
  me.guestCount = att.filter((a) => a.userId === userId && evIds.indexOf(String(a['イベントID'])) >= 0).reduce((n, a) => n + guestsOf(a), 0);
  const out = { me, members: members.map(toMember), events, archive, news, goal: goal(), ver: SCHEMA_VER };
  if (me.isAdmin && !lite) {
    out.admin = adminData(members, att);
    out.admin.news = table('お知らせ').rows.filter((r) => r['ID']).map(toNews).sort((a, b) => b.date.localeCompare(a.date));
    out.admin.members = memberStats(members, att, inviteCount);
    // 紹介者の名前がメンバーの氏名と合わず、紹介人数に入っていない人
    const known = members.map((r) => nm(r['氏名']));
    out.admin.unmatched = members.filter((r) => nm(r['紹介者']) && known.indexOf(nm(r['紹介者'])) < 0).map((r) => ({ name: r['氏名'], referrer: String(r['紹介者']) }));
  }
  return out;
}

// 運営用「メンバーの関わり」: 一人ひとりの出欠の回答状況・紹介人数・ポイント
function memberStats(members, att, inviteCount) {
  const today = ymd(new Date());
  const evs = table('イベント').rows.filter((r) => r['イベントID'] && isTrue(r['公開']))
    .map((r) => ({ id: String(r['イベントID']), date: ymd(r['開催日']), deadline: ymd(r['回答締切']) }));
  const pts = {}, manual = {};
  table('ポイント記録').rows.forEach((r) => {
    const n = String(r['氏名'] || '').trim();
    const v = Number(r['ポイント']);
    if (n && !isNaN(v) && r['ポイント'] !== '') { pts[n] = (pts[n] || 0) + v; manual[n] = (manual[n] || 0) + v; }
  });
  const auto = recalcPoints(members, att);
  Object.keys(auto).forEach((n) => { pts[n] = (pts[n] || 0) + auto[n]; });
  const rule = rules();
  return members.map((m) => {
    const reg = ymd(m['登録日時']).slice(0, 10) || '0000-00-00';
    // 登録後に締切が来たイベントだけを数える
    const target = evs.filter((e) => (e.deadline || e.date) >= reg);
    const mine = {};
    att.filter((a) => a.userId === m.userId).forEach((a) => { mine[String(a['イベントID'])] = a; });
    let yes = 0, maybe = 0, no = 0, none = 0, lead = [], last = '';
    target.forEach((e) => {
      const a = mine[e.id];
      const closedNow = (e.deadline || e.date) < today;
      if (!a) { if (closedNow) none++; return; }
      if (a['回答'] === '参加') { yes++; if (e.date < today && e.date > last) last = e.date; }
      else if (a['回答'] === '未定') maybe++;
      else no++;
      const at = ymd(a['回答日時']).slice(0, 10);
      if (e.deadline && at) lead.push((new Date(e.deadline) - new Date(at)) / 86400000);
    });
    return {
      name: m['氏名'], photoUrl: m['写真URL'], rank: RANKS.indexOf(m['ランク']) >= 0 ? m['ランク'] : 'ルーキー',
      joinedAt: String(m['入会年月'] || ''), events: target.length, yes, maybe, no, none, lastYes: last,
      leadDays: lead.length ? Math.round(lead.reduce((x, y) => x + y, 0) / lead.length * 10) / 10 : null,
      guests: target.reduce((n, e) => n + guestsOf(mine[e.id]), 0),
      invites: inviteCount[nm(m['氏名'])] || 0, points: pts[m['氏名']] || 0,
      autoPoints: auto[m['氏名']] || 0, manualPoints: manual[m['氏名']] || 0,
      candidate: rankCandidate(m['ランク'], pts[m['氏名']] || 0, rule)
    };
  });
}

// ---------- ポイント ----------
function rules() {
  const out = {};
  DEFAULT_RULES.forEach((r) => { out[r[0]] = { label: r[1], pt: r[2] }; });
  const sh = sheet('ポイントルール');
  if (sh) table('ポイントルール').rows.forEach((r) => {
    const id = String(r['ルールID'] || '').trim();
    if (!id) return;
    const v = Number(r['ポイント']);
    out[id] = { label: String(r['内容'] || id), pt: isNaN(v) ? 0 : v };
  });
  return out;
}
function rankCandidate(rank, pt, rule) {
  const lv = Math.max(RANKS.indexOf(rank), 0);
  if (lv < 2 && rule.rank_keyman && rule.rank_keyman.pt > 0 && pt >= rule.rank_keyman.pt) return 'キーマン';
  if (lv < 1 && rule.rank_regular && rule.rank_regular.pt > 0 && pt >= rule.rank_regular.pt) return 'レギュラー';
  return '';
}
// 自動でつくポイントを計算し、シート「ポイント（自動）」を作り直す（ルールを変えると過去分も新しい点数になる）
function recalcPoints(members, att) {
  const rule = rules();
  const today = ymd(new Date());
  const pt = (k) => (rule[k] ? rule[k].pt : 0);
  const evs = {};
  table('イベント').rows.filter((r) => r['イベントID'] && isTrue(r['公開'])).forEach((r) => {
    evs[String(r['イベントID'])] = { date: ymd(r['開催日']), deadline: ymd(r['回答締切']), title: String(r['タイトル'] || '') };
  });
  const byId = {};
  members.forEach((m) => { byId[m.userId] = m; });
  const rows = [];
  const add = (date, name, k, why) => { if (pt(k)) rows.push([date, name, rule[k].label, pt(k), why]); };
  const firstYes = {};
  att.forEach((a) => {
    const m = byId[a.userId], e = evs[String(a['イベントID'])];
    if (!m || !e) return;
    const at = ymd(a['回答日時']).slice(0, 10);
    if (at && (!e.deadline || at <= e.deadline)) add(at, m['氏名'], 'answer_ontime', e.title + '（' + e.date + '）');
    if (a['回答'] === '参加' && e.date < today) {
      add(e.date, m['氏名'], 'attend', e.title + '（' + e.date + '）');
      if (!firstYes[a.userId] || e.date < firstYes[a.userId].date) firstYes[a.userId] = e;
    }
  });
  members.forEach((m) => {
    const owner = members.find((x) => nm(m['紹介者']) && nm(x['氏名']) === nm(m['紹介者']));
    if (!owner || owner.userId === m.userId) return;
    const by = owner['氏名'];
    add(ymd(m['登録日時']).slice(0, 10), by, 'referral_register', m['氏名'] + 'さんが登録');
    const f = firstYes[m.userId];
    if (f) add(f.date, by, 'referral_attend', m['氏名'] + 'さんが' + f.title + 'に参加');
  });
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const sh = sheet('ポイント（自動）');
  // 中身が前と同じなら書き直さない（毎回の書き直しが遅さの原因だった）
  if (sh && pointKey(rows) !== pointKey(readTable('ポイント（自動）').rows.map((r) => [r['日付'], r['氏名'], r['内容'], r['ポイント'], r['根拠']]).filter((r) => r[1]))) {
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, 5).setValues(rows);
  }
  const total = {};
  rows.forEach((r) => { total[r[1]] = (total[r[1]] || 0) + r[3]; });
  return total;
}
function pointKey(rows) { return JSON.stringify(rows.map((r) => [ymd(r[0]), String(r[1]), String(r[2]), Number(r[3]), String(r[4])])); }
// スプシのメニューから手動で再計算する
function onOpen() {
  SpreadsheetApp.getUi().createMenu('FNV').addItem('ポイントを再計算', 'recalcFromMenu').addToUi();
}
function recalcFromMenu() {
  ensureSchema();
  const members = table('メンバー').rows.filter((r) => r.userId && r['氏名']);
  recalcPoints(members, table('出欠').rows);
}

function toNews(r) {
  return { id: String(r['ID']), date: ymd(r['日付']), type: String(r['種類'] || '祭りの進捗'), title: r['タイトル'], body: String(r['本文'] || ''), image: String(r['画像URL'] || ''), published: isTrue(r['公開']) };
}
function splitUrls(v) { return String(v || '').split(/\s+/).filter((u) => /^https:\/\//.test(u)); }

// 招待コード: userId から作る短い記号（userId そのものは外に出さない）
function inviteCode(userId) {
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'fnv:' + userId);
  return d.slice(0, 6).map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

// 氏名の照合用: 半角・全角の空白を無視する（「川又光稀」と「川又 光稀」を同じ人として数える）
// 最後の「さん」「様」も無視する
function nm(v) { return String(v || '').replace(/[\s\u3000]/g, '').replace(/(さん|様)$/, ''); }
function isTrue(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function requireAdmin(userId) {
  const r = table('メンバー').rows.find((x) => x.userId === userId);
  if (!r || !isTrue(r['運営'])) throw new Error('運営メンバーだけが使える操作です');
}

// 運営タブ用: 直近30日以降のイベントと、回答ごとの名前一覧
function adminData(members, att) {
  const names = members.map((m) => ({ userId: m.userId, name: m['氏名'] }));
  const events = table('イベント').rows
    .filter((r) => r['イベントID'])
    .sort((a, b) => (ymd(a['開催日']) || '9999').localeCompare(ymd(b['開催日']) || '9999'))
    .map((r) => {
      const id = String(r['イベントID']);
      const ans = {};
      att.filter((a) => String(a['イベントID']) === id).forEach((a) => { ans[a.userId] = a['回答']; });
      const pick = (label) => names.filter((n) => ans[n.userId] === label).map((n) => n.name);
      const guests = att.filter((a) => String(a['イベントID']) === id && guestsOf(a) > 0)
        .map((a) => ({ by: (names.find((n) => n.userId === a.userId) || { name: a['氏名'] }).name, count: guestsOf(a), names: String(a['ゲスト名'] || '') }));
      return {
        eventId: id, date: ymd(r['開催日']), title: r['タイトル'],
        start: r['開始時刻'] instanceof Date ? Utilities.formatDate(r['開始時刻'], TZ, 'H:mm') : String(r['開始時刻'] || ''),
        venue: r['場所'], note: r['告知文'], deadline: ymd(r['回答締切']), type: r['種類'], published: isTrue(r['公開']),
        report: String(r['レポート'] || ''), photos: splitUrls(r['写真URL']),
        guests, guestCount: guests.reduce((n, g) => n + g.count, 0),
        yes: pick('参加'), maybe: pick('未定'), no: pick('不参加'),
        none: names.filter((n) => !ans[n.userId]).map((n) => n.name)
      };
    });
  return { events };
}

function saveEvent(e) {
  const clip = (s, n) => String(s || '').trim().slice(0, n);
  const date = clip(e.date, 10), title = clip(e.title, 60);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) throw new Error('開催日とタイトルを入力してください');
  const deadline = clip(e.deadline, 10);
  if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw new Error('回答締切の日付が正しくありません');
  const t = table('イベント');
  const cur = e.eventId ? t.rows.find((r) => String(r['イベントID']) === String(e.eventId)) : null;
  const id = cur ? String(cur['イベントID']) : 'e' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmmss');
  const before = cur ? splitUrls(cur['写真URL']) : [];
  const photos = keepOrSave(e.photos, before, id, 8, DIR.event);
  const rowNum = writeRow(t, cur ? cur._row : null, {
    'イベントID': id, '開催日': date, 'タイトル': title, '開始時刻': clip(e.start, 20), '場所': clip(e.venue, 80),
    '告知文': clip(e.note, 800), '回答締切': deadline, '種類': clip(e.type, 20) || 'イベント', '公開': !!e.published,
    'レポート': clip(e.report, 2000), '写真URL': photos.join('\n')
  });
  t.sh.getRange(rowNum, t.head.indexOf('公開') + 1).insertCheckboxes().setValue(!!e.published);
}

function saveNews(n) {
  const clip = (s, k) => String(s || '').trim().slice(0, k);
  const date = clip(n.date, 10), title = clip(n.title, 60);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) throw new Error('日付とタイトルを入力してください');
  const t = table('お知らせ');
  const cur = n.id ? t.rows.find((r) => String(r['ID']) === String(n.id)) : null;
  const id = cur ? String(cur['ID']) : 'n' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmmss');
  const image = keepOrSave(n.image ? [n.image] : [], cur && cur['画像URL'] ? [String(cur['画像URL'])] : [], id, 1)[0] || '';
  const rowNum = writeRow(t, cur ? cur._row : null, {
    'ID': id, '日付': date, '種類': clip(n.type, 20) || '祭りの進捗', 'タイトル': title, '本文': clip(n.body, 2000), '画像URL': image, '公開': !!n.published
  });
  t.sh.getRange(rowNum, t.head.indexOf('公開') + 1).insertCheckboxes().setValue(!!n.published);
}

// 画像リスト: 既存のURLはそのまま、data:URL は新しく保存。外されたものはゴミ箱へ。
function keepOrSave(list, before, prefix, max, kind) {
  const out = [];
  (Array.isArray(list) ? list : []).slice(0, max).forEach((v, i) => {
    v = String(v || '');
    if (v.indexOf('data:') === 0) out.push(saveImage(v, prefix + '_' + Date.now() + '_' + i, kind));
    else if (before.indexOf(v) >= 0) out.push(v);
  });
  before.filter((u) => out.indexOf(u) < 0).forEach(trashOwn);
  return out;
}

function saveProfile(userId, p, pictureUrl, photoData, ref) {
  const req = ['name', 'company', 'title', 'bio'];
  req.forEach((k) => { if (!String(p[k] || '').trim()) throw new Error('必須の項目が入力されていません'); });
  const clip = (s, n) => String(s || '').trim().slice(0, n);
  const t = table('メンバー');
  const cur = t.rows.find((r) => r.userId === userId);
  const obj = {
    userId,
    '氏名': clip(p.name, 40), '会社名・学校名': clip(p.company, 60), '役職・学年': clip(p.title, 40),
    '事業内容・自己紹介': clip(p.bio, 600), 'つながりたい分野': clip(p.interests, 120), 'HP・SNS': clip(p.sns, 200),
    '写真URL': photoUrlFor(clip(p.name, 40), cur ? String(cur['写真URL'] || '') : '', pictureUrl, photoData),
    'ランク': cur ? cur['ランク'] : 'ルーキー',
    '入会年月': cur ? cur['入会年月'] : Utilities.formatDate(new Date(), TZ, 'yyyy.MM'),
    // 紹介者: 登録済みの人はプロフィール編集から直せる（送られてきたときだけ書く）。自分自身は入れない
    '紹介者': cur ? (p.referrer !== undefined ? clip(p.referrer, 40) : cur['紹介者']) : referrerName(t.rows, ref, p.referrer),
    '登録日時': cur ? cur['登録日時'] : now(),
    '更新日時': now(),
    '転機': clip(p.turningPoint, 1000), '熱中していること': clip(p.passion, 1000),
    '祭りや福岡の思い出': clip(p.festival, 1000),
    // 顔出し同意: 登録画面からは外した（出演のたびに個別に確認する）。過去に同意した日時はそのまま残す
    '顔出し同意': cur ? cur['顔出し同意'] : ''
  };
  // 「ポッドキャストで話せること」は12/22に画面から外した。送られてきたときだけ書き、なければ前の回答を残す
  if (p.talkTopics !== undefined) obj['ポッドキャストで話せること'] = clip(p.talkTopics, 1000);
  if (nm(obj['紹介者']) && nm(obj['紹介者']) === nm(obj['氏名'])) obj['紹介者'] = '';
  writeRow(t, cur ? cur._row : null, obj);
  // 氏名を直した人は、写真のファイル名も合わせる
  if (cur && !photoData && cur['氏名'] !== obj['氏名']) renamePhoto(obj['写真URL'], obj['氏名'], ymd(new Date()));
  keepIcon(userId, obj['氏名'], obj['写真URL']);
  if (!cur) notify('【FNV】新しいメンバー登録: ' + obj['氏名'] + 'さん', obj['氏名'] + 'さん（' + (obj['会社名・学校名'] || '') + '）がミニアプリに登録しました。' + (obj['紹介者'] ? '\n紹介者: ' + obj['紹介者'] : ''));
}

// 紹介者: 招待リンクから来たらその人、なければ本人が書いた名前
function referrerName(rows, ref, typed) {
  // 登録画面で本人が紹介者の欄を書いた（直した）ときは、それを優先する
  if (typed !== undefined) return String(typed || '').trim().slice(0, 40);
  if (ref) {
    const by = rows.find((r) => r.userId && inviteCode(r.userId) === String(ref));
    if (by) return by['氏名'];
  }
  return String(typed || '').trim().slice(0, 40);
}

// 連れてくる人: 人数（0〜9）と、分かれば名前。名前は運営と本人にだけ見せる
function cleanGuests(g) {
  const count = Math.max(0, Math.min(9, Math.floor(Number(g && g.count) || 0)));
  return { count, names: count ? String((g && g.names) || '').trim().slice(0, 500) : '' };
}
function saveGuests(userId, eventId, guests) {
  const ev = table('イベント').rows.find((r) => String(r['イベントID']) === eventId);
  if (!ev) throw new Error('イベントが見つかりません');
  const dl = ymd(ev['回答締切']) || ymd(ev['開催日']);
  if (dl && ymd(new Date()) > dl) throw new Error('締切を過ぎています。連れてくる人が変わったら運営に直接ご連絡ください');
  const t = table('出欠');
  const cur = t.rows.find((r) => String(r['イベントID']) === eventId && r.userId === userId);
  if (!cur || cur['回答'] !== '参加') throw new Error('「参加」と回答した人だけが書けます');
  const g = cleanGuests(guests), before = guestsOf(cur);
  if (before === g.count && String(cur['ゲスト名'] || '') === g.names) return;
  writeRow(t, cur._row, { 'ゲスト人数': g.count, 'ゲスト名': g.names });
  const total = sumGuests(table('出欠').rows, eventId);
  notify('【FNV】' + cur['氏名'] + 'さんのゲストが' + g.count + '名に変わりました',
    cur['氏名'] + 'さんが「' + ev['タイトル'] + '」（' + ymd(ev['開催日']) + '）に連れてくる人を' + g.count + '名にしました。（前回: ' + before + '名）' + (g.names ? '\nお名前: ' + g.names.replace(/\n/g, '、') : '') + '\n現在のゲスト: ' + total + '名');
}

function saveAnswer(userId, eventId, answer, guests) {
  const label = { yes: '参加', maybe: '未定', no: '不参加' }[answer];
  if (!label) throw new Error('回答の種類が正しくありません');
  const ev = table('イベント').rows.find((r) => String(r['イベントID']) === eventId);
  if (!ev) throw new Error('イベントが見つかりません');
  if (!ymd(ev['開催日'])) throw new Error('日程が決まってから回答できます');
  const dl = ymd(ev['回答締切']);
  if (dl && ymd(new Date()) > dl) throw new Error('回答の締切を過ぎています。運営に直接ご連絡ください');
  const me = table('メンバー').rows.find((r) => r.userId === userId);
  if (!me) throw new Error('先にプロフィールを登録してください');
  const t = table('出欠');
  const cur = t.rows.find((r) => String(r['イベントID']) === eventId && r.userId === userId);
  if (cur && cur['回答'] === '参加') throw new Error('「参加」で確定済みのため変更できません。行けなくなった場合は運営に直接ご連絡ください');
  const g = label === '参加' ? cleanGuests(guests) : { count: 0, names: '' };
  writeRow(t, cur ? cur._row : null, { 'イベントID': eventId, userId, '氏名': me['氏名'], '回答': label, '回答日時': now(), 'ゲスト人数': g.count || '', 'ゲスト名': g.names });
  if (!cur || cur['回答'] !== label) {
    const cnt = t.rows.filter((r) => String(r['イベントID']) === eventId && r.userId !== userId && r['回答'] === '参加').length + (label === '参加' ? 1 : 0);
    notify('【FNV】' + me['氏名'] + 'さんが「' + label + '」と回答',
      me['氏名'] + 'さんが「' + ev['タイトル'] + '」（' + ymd(ev['開催日']) + '）に「' + label + '」と回答しました。' + (cur ? '（前回: ' + cur['回答'] + '）' : '') + (g.count ? '\n連れてくる人: ' + g.count + '名' + (g.names ? '（' + g.names.replace(/\n/g, '、') + '）' : '') : '') + '\n現在の参加: ' + cnt + '名／ゲスト: ' + sumGuests(table('出欠').rows, eventId) + '名');
  }
}

// ---------- 運営への通知（メール／LINE） ----------
// 通知に失敗しても、回答や登録そのものは止めない
function notify(subject, body) {
  try {
    const to = String(setting('通知メール') || '').trim();
    if (to !== 'オフ') {
      const addr = to || Session.getEffectiveUser().getEmail();
      if (addr) MailApp.sendEmail(addr, subject, body + '\n\nスプレッドシート: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
    }
  } catch (e) { console.error('mail', e); }
  try {
    const token = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN');
    if (String(setting('LINE通知')).trim() !== 'オン' || !token) return;
    const ids = table('メンバー').rows.filter((r) => isTrue(r['運営']) && r.userId).map((r) => r.userId);
    if (!ids.length) return;
    UrlFetchApp.fetch('https://api.line.me/v2/bot/message/multicast', {
      method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true,
      payload: JSON.stringify({ to: ids.slice(0, 500), messages: [{ type: 'text', text: body.slice(0, 4900) }] })
    });
  } catch (e) { console.error('line', e); }
}
// 初回に一度実行して、メール送信を許可する（テスト通知が届きます）
function testNotify() {
  notify('【FNV】通知のテスト', 'ミニアプリからの通知のテストです。出欠の回答や新しい登録があると、このように届きます。');
}

// ---------- プロフィール写真 ----------
// アップロードされた写真はドライブの「FNV メンバー写真」フォルダに保存し、リンクを知っている人が見られる設定にする。
// 自分で写真を変えた人は、その後もLINEのアイコンで上書きしない。
const OWN_PHOTO = 'https://lh3.googleusercontent.com/d/';
// ファイル名は「氏名_日付.jpg」。ドライブで誰の写真か見て分かるようにする
function photoName(name, day) { return (String(name || '').trim().replace(/[\\\/:*?"<>|]/g, '') || '氏名なし') + '_' + day; }
function renamePhoto(url, name, day) {
  url = String(url || '');
  if (url.indexOf(OWN_PHOTO) !== 0) return;
  try { DriveApp.getFileById(url.slice(OWN_PHOTO.length)).setName(photoName(name, day) + '.jpg'); } catch (e) { console.error('photo name', e); }
}
// 前の版で「ユーザーID」の名前で保存された写真を、1回だけ氏名に直す（写真のURLは変わらない）
function renameOldPhotos() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('PHOTO_NAMES') === 'done') return;
  table('メンバー').rows.filter((r) => r.userId && r['氏名']).forEach((r) => renamePhoto(r['写真URL'], r['氏名'], ymd(r['更新日時']).slice(0, 10)));
  props.setProperty('PHOTO_NAMES', 'done');
}
function photoUrlFor(name, current, linePicture, photoData) {
  if (photoData) {
    const url = saveImage(photoData, photoName(name, ymd(new Date())), DIR.profile);
    trashOwn(current);
    return url;
  }
  if (current.indexOf(OWN_PHOTO) === 0) return current;
  return String(linePicture || '').slice(0, 400) || current;
}
// LINEのアイコンのままの人の画像も、同じフォルダに「氏名_日付_LINEアイコン.jpg」で控えておく。
// アプリの表示は今までどおりLINEの画像を使い、控えにはリンクの公開設定を付けない（見られるのはフォルダを見られる人だけ）。
// どのアイコンを控えたかはスクリプトプロパティ ICON_<userId> に残し、同じ画像は二度保存しない。
const LINE_ICON = /^https:\/\/s?profile\.line-scdn\.net\//;
function keepIcon(userId, name, url) {
  try {
    url = String(url || '');
    const props = PropertiesService.getScriptProperties(), key = 'ICON_' + userId;
    let old = null;
    try { old = JSON.parse(props.getProperty(key) || 'null'); } catch (e) {}
    const drop = () => { if (old && old.id) { try { DriveApp.getFileById(old.id).setTrashed(true); } catch (e) {} } };
    const isIcon = LINE_ICON.test(url);
    // 自分で写真を選んだ人のアイコンの控えも、消さずに残す
    if (!isIcon) return;
    if (old && old.src === url) {
      if (old.id && old.name !== name) {
        DriveApp.getFileById(old.id).setName(iconName(name, old.ext));
        props.setProperty(key, JSON.stringify(Object.assign(old, { name })));
      }
      return;
    }
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const code = res.getResponseCode();
    // もう無い画像（本人がアイコンを変えたなど）は、同じURLを何度も取りに行かない。前の控えは残す
    if (code === 404 || code === 410) { if (!old) props.setProperty(key, JSON.stringify({ src: url, name })); return; }
    if (code !== 200) return;
    const blob = res.getBlob(), type = String(blob.getContentType() || '');
    if (type.indexOf('image/') !== 0) return;
    const ext = type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg';
    const file = photoFolder(DIR.line).createFile(blob.setName(iconName(name, ext)));
    drop();
    props.setProperty(key, JSON.stringify({ src: url, id: file.getId(), name, ext }));
  } catch (e) { console.error('icon', e); }
}
function iconName(name, ext) { return photoName(name, ymd(new Date())) + '_LINEアイコン' + (ext || '.jpg'); }
// 登録済みの人の分。控えがある人は飛ばすので、何度動いても増えない
function keepAllIcons() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const all = PropertiesService.getScriptProperties().getProperties();
    table('メンバー').rows.filter((r) => r.userId && r['氏名'] && LINE_ICON.test(String(r['写真URL'])) && !all['ICON_' + r.userId])
      .forEach((r) => keepIcon(String(r.userId), String(r['氏名']), r['写真URL']));
  } finally { lock.releaseLock(); }
}
function saveImage(dataUrl, name, kind) {
  const m = String(dataUrl).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('写真の形式が正しくありません');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 1500000) throw new Error('写真が大きすぎます');
  const file = photoFolder(kind).createFile(Utilities.newBlob(bytes, m[1], name + '.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return OWN_PHOTO + file.getId();
}
function trashOwn(url) {
  url = String(url || '');
  if (url.indexOf(OWN_PHOTO) !== 0) return;
  try { DriveApp.getFileById(url.slice(OWN_PHOTO.length)).setTrashed(true); } catch (e) {}
}
// 写真フォルダの中を「プロフィール」「LINEアイコン」「定例会」に分ける。種類のないもの（お知らせの画像）は親フォルダに置く。
// 中のフォルダはIDで覚えるので、ドライブで名前を変えてもそのまま使われる。
const DIR = { profile: 'プロフィール', line: 'LINEアイコン', event: '定例会' };
function photoFolder(kind) {
  const root = photoRoot();
  if (!kind) return root;
  const props = PropertiesService.getScriptProperties(), key = 'DIR_' + kind;
  const id = props.getProperty(key);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = root.getFoldersByName(kind);
  const f = it.hasNext() ? it.next() : root.createFolder(kind);
  props.setProperty(key, f.getId());
  return f;
}
// 親フォルダに入っている今までの写真を、1回だけ3つに分ける。移しても写真のURLと公開設定は変わらない
function sortPhotos() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('PHOTO_DIRS') === 'done') return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    if (props.getProperty('PHOTO_DIRS') === 'done') return;
    const own = (v) => String(v || '').split('\n').map((u) => u.trim()).filter((u) => u.indexOf(OWN_PHOTO) === 0).map((u) => u.slice(OWN_PHOTO.length).split('=')[0]);
    const kindOf = {};
    table('イベント').rows.forEach((r) => own(r['写真URL']).forEach((id) => { kindOf[id] = DIR.event; }));
    table('メンバー').rows.forEach((r) => own(r['写真URL']).forEach((id) => { kindOf[id] = DIR.profile; }));
    const all = props.getProperties();
    Object.keys(all).filter((k) => k.indexOf('ICON_') === 0).forEach((k) => { try { const o = JSON.parse(all[k]); if (o.id) kindOf[o.id] = DIR.line; } catch (e) {} });
    [DIR.profile, DIR.line, DIR.event].forEach((k) => photoFolder(k));
    const files = [], it = photoRoot().getFiles();
    while (it.hasNext()) files.push(it.next());
    // どれにも当てはまらないもの（手で入れた写真など）は動かさない
    files.forEach((f) => { const k = kindOf[f.getId()]; if (k) f.moveTo(photoFolder(k)); });
    props.setProperty('PHOTO_DIRS', 'done');
  } catch (e) { console.error('photo dirs', e); } finally { lock.releaseLock(); }
}
function photoRoot() {
  const id = String(setting('写真フォルダID') || '');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const folder = DriveApp.createFolder('FNV メンバー写真');
  const st = sheet('設定');
  const t = table('設定');
  const row = t.rows.find((r) => r['項目'] === '写真フォルダID');
  writeRow(t, row ? row._row : null, { '項目': '写真フォルダID', '値': folder.getId(), '説明': 'プロフィール写真の保存先（自動で作成）' });
  return folder;
}
// 初回に一度実行して、ドライブへのアクセスを許可するための関数
function authorizeDrive() {
  photoFolder();
}
