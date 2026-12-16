// Firebase Console > Project settings > Your apps > Web app の設定値
// Firebase Web の apiKey 等は公開識別情報です。秘密鍵・サービスアカウントJSONは置かないでください。
export const firebaseConfig = {
  apiKey: "AIzaSyCKvCOY_hCvioEZn0hxYj-P01e4lPYWmtQ",
  authDomain: "aikatsu-encore-2f03a.firebaseapp.com",
  projectId: "aikatsu-encore-2f03a",
  storageBucket: "aikatsu-encore-2f03a.firebasestorage.app",
  messagingSenderId: "544932141290",
  appId: "1:544932141290:web:6b5af07062d16d24a01f93",
  measurementId: "G-TV6YJGMLCC"
};
export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);
