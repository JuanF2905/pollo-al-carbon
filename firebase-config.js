const firebaseConfig = {
  apiKey: "AIzaSyAou140aKoqD0LCTYMmwlBh8iIwgtbiI8w",
  authDomain: "pollo-al-carbon.firebaseapp.com",
  projectId: "pollo-al-carbon",
  storageBucket: "pollo-al-carbon.firebasestorage.app",
  messagingSenderId: "474766261250",
  appId: "1:474766261250:web:5f954c4183b8d101e8fb1b",
  measurementId: "G-63VR86XDK9"
};

let db = null;
let auth = null;

if (window.firebase && firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("PEGA_AQUI")) {
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
  db = firebase.firestore();
  if (typeof firebase.auth === "function") {
    auth = firebase.auth();
  }
}