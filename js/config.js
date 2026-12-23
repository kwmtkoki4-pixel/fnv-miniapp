// FNV メンバー（LINEミニアプリ）の設定
// ここを書き換えるだけで、接続先を切り替えられます。
window.FNV_CONFIG = {
  // LINE Developers > FNV メンバー > ウェブアプリ設定 の LIFF ID
  // 本番用: 2012959702-9wTEq3dN ／ 開発用: 2012959699-z4vdmBHf
  LIFF_ID: '2012959702-9wTEq3dN',

  // スプレッドシートのGAS（ウェブアプリ）のURL。空のままだとデモデータで動きます。
  API_URL: 'https://script.google.com/macros/s/AKfycbzoPQm9Lt2Kr3TNrhpYWF7t69zv8Ol8bqVkNjLlL6oMc9v1PgPY14OsJGYzIlp4q50M/exec',

  // 公式LINE
  OA_ID: '@648bhaqu',
  CONTACT_URL: 'https://lin.ee/nYV7ONu',
  // 「仲間を誘う」で送る公式LINEの友だち追加リンク（今は上の公式LINEのリンクと同じ）
  FRIEND_URL: 'https://lin.ee/nYV7ONu',

  // 第1弾の祭り（カウントダウン用）
  FESTIVAL_DATE: '2027-09-25',
  FESTIVAL_NAME: 'Fukuoka New Vintage',

  // 人数の目標。新しいGASでは「設定」シートの値が優先される
  GOAL: { count: 38, date: '2027-06-15', perMember: 3 },
  // 祭りページの「いま◯名のメンバーが動いています」は、この人数になるまで出さない
  SHOW_MEMBERS_FROM: 10
};
