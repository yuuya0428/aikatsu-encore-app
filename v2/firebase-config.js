// Firebase Console > Project settings > Your apps > Web app の設定値をここに貼り付けてください。
// このファイルは公開リポジトリに置かれるため、秘密鍵・サービスアカウントJSONは絶対に貼らないでください。
// Firebase Web の apiKey / authDomain / projectId / appId 等は通常のWeb設定値です。
// firebaseConfig の中身だけをFirebaseコンソールの表示と同じ値に置き換えます。
export const firebaseConfig = {
  apiKey: "ここにapiKey",
  authDomain: "ここにauthDomain",
  projectId: "aikatsu-encore-2f03a",
  storageBucket: "ここにstorageBucket",
  messagingSenderId: "544932141290",
  appId: "ここにappId",
  measurementId: "ここにmeasurementId"
};
export const firebaseConfigured = Object.values(firebaseConfig).every(v => v && !String(v).startsWith("ここに"));