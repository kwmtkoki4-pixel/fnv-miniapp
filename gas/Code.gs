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
  'メンバー': ['userId', '氏名', '会社名・学校名', '役職・学年', '事業内容・自己紹介', 'つながりたい分野', 'HP・SNS', '写真URL', 'ランク', '入会年月', '紹介者', '登録日時', '更新日時', '運営'],
  'イベント': ['イベントID', '開催日', 'タイトル', '開始時刻', '場所', '告知文', '回答締切', '種類', '公開'],
  '出欠': ['イベントID', 'userId', '氏名', '回答', '回答日時'],
  'ポイント記録': ['日付', '氏名', '内容', 'ポイント', 'メモ'],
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
  }
  ev.getRange('B:B').setNumberFormat('yyyy-mm-dd');
  ev.getRange('G:G').setNumberFormat('yyyy-mm-dd');
  ev.getRange('D:D').setNumberFormat('@');
  ev.getRange('I2:I200').insertCheckboxes();
  ev.getRange('I2').setValue(true);
  ss.getSheetByName('メンバー').getRange('J:J').setNumberFormat('@');
  ss.getSheetByName('メンバー').getRange('N2:N1000').insertCheckboxes();
  const rank = ss.getSheetByName('メンバー');
  rank.getRange('I2:I1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(RANKS, true).build());
  const st = ss.getSheetByName('設定');
  st.getRange('B:B').setNumberFormat('@');
  if (st.getLastRow() < 2) {
    st.appendRow(['チャネルID', '2012959699,2012959701,2012959702', 'LIFF IDの「-」より前の数字。開発用・審査用・本番用をカンマ区切りで']);
  }
  const s1 = ss.getSheetByName('シート1');
  if (s1 && ss.getSheets().length > 1 && s1.getLastRow() === 0) ss.deleteSheet(s1);
}

// ---------- 入口 ----------
function doGet() {
  return json({ ok: true, app: 'FNV メンバー' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    const userId = verifyIdToken(req.idToken);
    const lock = LockService.getScriptLock();
    if (req.action !== 'bootstrap') lock.waitLock(10000);
    try {
      if (req.action === 'bootstrap') return json(payload(userId));
      if (req.action === 'saveProfile') { saveProfile(userId, req.profile || {}, req.pictureUrl, req.photoData); return json(payload(userId)); }
      if (req.action === 'answer') { saveAnswer(userId, String(req.eventId), String(req.answer)); return json(payload(userId)); }
      if (req.action === 'adminSaveEvent') { requireAdmin(userId); saveEvent(req.event || {}); return json(payload(userId)); }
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
  cache.put(key, body.sub, 600);
  return body.sub;
}

function setting(name) {
  const rows = table('設定').rows;
  const r = rows.find((x) => x['項目'] === name);
  return r ? r['値'] : '';
}

// ---------- シート読み書き ----------
function sheet(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
function table(name) {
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
  return rowNum;
}

// ---------- 画面に返すデータ ----------
function payload(userId) {
  const mt = table('メンバー');
  const meRow = mt.rows.find((r) => r.userId === userId);
  if (!meRow) return { me: null, members: [], events: [] };

  const members = mt.rows.filter((r) => r.userId && r['氏名']);
  const inviteCount = {};
  members.forEach((r) => { const by = String(r['紹介者'] || '').trim(); if (by) inviteCount[by] = (inviteCount[by] || 0) + 1; });
  const toMember = (r, i) => ({
    id: r.userId === userId ? 'me' : 'm' + r._row,
    name: r['氏名'], company: r['会社名・学校名'], title: r['役職・学年'], bio: r['事業内容・自己紹介'],
    interests: r['つながりたい分野'], sns: r['HP・SNS'], photoUrl: r['写真URL'],
    rank: RANKS.indexOf(r['ランク']) >= 0 ? r['ランク'] : 'ルーキー',
    joinedAt: String(r['入会年月'] || ''), inviteCount: inviteCount[r['氏名']] || 0
  });

  const today = ymd(new Date());
  const att = table('出欠').rows;
  const events = table('イベント').rows
    .filter((r) => r['イベントID'] && (r['公開'] === true || String(r['公開']).toUpperCase() === 'TRUE') && ymd(r['開催日']) >= today)
    .sort((a, b) => ymd(a['開催日']).localeCompare(ymd(b['開催日'])))
    .map((r) => {
      const id = String(r['イベントID']);
      const mine = att.find((a) => String(a['イベントID']) === id && a.userId === userId);
      return {
        eventId: id, date: ymd(r['開催日']), title: r['タイトル'], start: r['開始時刻'] instanceof Date ? Utilities.formatDate(r['開始時刻'], TZ, 'H:mm') + '〜' : String(r['開始時刻'] || ''),
        venue: r['場所'], note: r['告知文'], deadline: ymd(r['回答締切']), type: r['種類'],
        yesCount: att.filter((a) => String(a['イベントID']) === id && a['回答'] === '参加').length,
        myAnswer: mine ? ({ '参加': 'yes', '未定': 'maybe', '不参加': 'no' })[mine['回答']] || '' : ''
      };
    });

  const me = toMember(meRow);
  me.isAdmin = isTrue(meRow['運営']);
  const out = { me, members: members.map(toMember), events };
  if (me.isAdmin) out.admin = adminData(members, att);
  return out;
}

function isTrue(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function requireAdmin(userId) {
  const r = table('メンバー').rows.find((x) => x.userId === userId);
  if (!r || !isTrue(r['運営'])) throw new Error('運営メンバーだけが使える操作です');
}

// 運営タブ用: 直近30日以降のイベントと、回答ごとの名前一覧
function adminData(members, att) {
  const from = ymd(new Date(Date.now() - 30 * 86400000));
  const names = members.map((m) => ({ userId: m.userId, name: m['氏名'] }));
  const events = table('イベント').rows
    .filter((r) => r['イベントID'] && ymd(r['開催日']) >= from)
    .sort((a, b) => ymd(a['開催日']).localeCompare(ymd(b['開催日'])))
    .map((r) => {
      const id = String(r['イベントID']);
      const ans = {};
      att.filter((a) => String(a['イベントID']) === id).forEach((a) => { ans[a.userId] = a['回答']; });
      const pick = (label) => names.filter((n) => ans[n.userId] === label).map((n) => n.name);
      return {
        eventId: id, date: ymd(r['開催日']), title: r['タイトル'],
        start: r['開始時刻'] instanceof Date ? Utilities.formatDate(r['開始時刻'], TZ, 'H:mm') : String(r['開始時刻'] || ''),
        venue: r['場所'], note: r['告知文'], deadline: ymd(r['回答締切']), type: r['種類'], published: isTrue(r['公開']),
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
  writeRow(t, cur ? cur._row : null, {
    'イベントID': id, '開催日': date, 'タイトル': title, '開始時刻': clip(e.start, 20), '場所': clip(e.venue, 80),
    '告知文': clip(e.note, 800), '回答締切': deadline, '種類': clip(e.type, 20) || 'イベント', '公開': !!e.published
  });
}

function saveProfile(userId, p, pictureUrl, photoData) {
  const req = ['name', 'company', 'title', 'bio'];
  req.forEach((k) => { if (!String(p[k] || '').trim()) throw new Error('必須の項目が入力されていません'); });
  const clip = (s, n) => String(s || '').trim().slice(0, n);
  const t = table('メンバー');
  const cur = t.rows.find((r) => r.userId === userId);
  const obj = {
    userId,
    '氏名': clip(p.name, 40), '会社名・学校名': clip(p.company, 60), '役職・学年': clip(p.title, 40),
    '事業内容・自己紹介': clip(p.bio, 600), 'つながりたい分野': clip(p.interests, 120), 'HP・SNS': clip(p.sns, 200),
    '写真URL': photoUrlFor(userId, cur ? String(cur['写真URL'] || '') : '', pictureUrl, photoData),
    'ランク': cur ? cur['ランク'] : 'ルーキー',
    '入会年月': cur ? cur['入会年月'] : Utilities.formatDate(new Date(), TZ, 'yyyy.MM'),
    '紹介者': cur ? cur['紹介者'] : '',
    '登録日時': cur ? cur['登録日時'] : now(),
    '更新日時': now()
  };
  writeRow(t, cur ? cur._row : null, obj);
}

function saveAnswer(userId, eventId, answer) {
  const label = { yes: '参加', maybe: '未定', no: '不参加' }[answer];
  if (!label) throw new Error('回答の種類が正しくありません');
  const ev = table('イベント').rows.find((r) => String(r['イベントID']) === eventId);
  if (!ev) throw new Error('イベントが見つかりません');
  const dl = ymd(ev['回答締切']);
  if (dl && ymd(new Date()) > dl) throw new Error('回答の締切を過ぎています。運営に直接ご連絡ください');
  const me = table('メンバー').rows.find((r) => r.userId === userId);
  if (!me) throw new Error('先にプロフィールを登録してください');
  const t = table('出欠');
  const cur = t.rows.find((r) => String(r['イベントID']) === eventId && r.userId === userId);
  if (cur && cur['回答'] === '参加') throw new Error('「参加」で確定済みのため変更できません。行けなくなった場合は運営に直接ご連絡ください');
  writeRow(t, cur ? cur._row : null, { 'イベントID': eventId, userId, '氏名': me['氏名'], '回答': label, '回答日時': now() });
}

// ---------- プロフィール写真 ----------
// アップロードされた写真はドライブの「FNV メンバー写真」フォルダに保存し、リンクを知っている人が見られる設定にする。
// 自分で写真を変えた人は、その後もLINEのアイコンで上書きしない。
const OWN_PHOTO = 'https://lh3.googleusercontent.com/d/';
function photoUrlFor(userId, current, linePicture, photoData) {
  if (photoData) {
    const m = String(photoData).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) throw new Error('写真の形式が正しくありません');
    const bytes = Utilities.base64Decode(m[2]);
    if (bytes.length > 1500000) throw new Error('写真が大きすぎます');
    const file = photoFolder().createFile(Utilities.newBlob(bytes, m[1], userId + '_' + Date.now() + '.jpg'));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (current.indexOf(OWN_PHOTO) === 0) {
      try { DriveApp.getFileById(current.slice(OWN_PHOTO.length)).setTrashed(true); } catch (e) {}
    }
    return OWN_PHOTO + file.getId();
  }
  if (current.indexOf(OWN_PHOTO) === 0) return current;
  return String(linePicture || '').slice(0, 400) || current;
}
function photoFolder() {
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
