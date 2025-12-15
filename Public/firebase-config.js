const firebaseConfig = {
    apiKey: "AIzaSyCGNXK-shC6dBNBZy7StMzoGiKxl_gFNQA",
    authDomain: "chatsession2-da170.firebaseapp.com",
    projectId: "chatsession2-da170",
    storageBucket: "chatsession2-da170.firebasestorage.app",
    messagingSenderId: "375391803288",
    appId: "1:375391803288:web:9a48299fd8ad62d4f8bded"
};

try {
    firebase.initializeApp(firebaseConfig);
    window.db = firebase.firestore();
    window.auth = firebase.auth();
    
    // Настроить язык сообщений об ошибках
    firebase.auth().useDeviceLanguage();
    
    console.log('Firebase инициализирован');
} catch (error) {
    console.error('Ошибка Firebase:', error);
}