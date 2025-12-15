class FirebaseChat {
    constructor() {
        this.currentUser = null;
        this.username = '';
        this.userEmail = '';
        this.unsubscribeMessages = null;
        this.unsubscribeUsers = null;
        this.isAnonymous = false;
        this.initializeApp();
    }

    initializeApp() {
        this.bindEvents();
        this.initAuth();
        this.setupFormSwitching();
    }

    setupFormSwitching() {
        // Переключение между формами
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.dataset.tab;
                this.switchAuthForm(tab);
            });
        });

        document.querySelectorAll('.switch-form').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const target = e.target.dataset.target;
                this.switchAuthForm(target);
            });
        });

        // Показать/скрыть пароль
        document.querySelectorAll('.toggle-password').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetId = e.target.closest('.toggle-password').dataset.target;
                const input = document.getElementById(targetId);
                const icon = e.target.closest('.toggle-password').querySelector('i');
                
                if (input.type === 'password') {
                    input.type = 'text';
                    icon.classList.remove('fa-eye');
                    icon.classList.add('fa-eye-slash');
                } else {
                    input.type = 'password';
                    icon.classList.remove('fa-eye-slash');
                    icon.classList.add('fa-eye');
                }
            });
        });

        // Проверка силы пароля
        document.getElementById('registerPassword')?.addEventListener('input', (e) => {
            this.checkPasswordStrength(e.target.value);
        });

        // Проверка совпадения паролей
        document.getElementById('confirmPassword')?.addEventListener('input', (e) => {
            this.checkPasswordMatch();
        });
    }

    switchAuthForm(formName) {
        // Обновить табы
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === formName);
        });

        // Показать нужную форму
        document.querySelectorAll('.auth-form').forEach(form => {
            form.classList.toggle('active', form.id === `${formName}Form`);
        });

        // Скрыть уведомления
        this.hideNotification();
    }

    bindEvents() {
        // Вход
        document.getElementById('loginButton').addEventListener('click', () => this.login());
        document.getElementById('loginPassword').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.login();
        });

        // Регистрация
        document.getElementById('registerButton').addEventListener('click', () => this.register());
        document.getElementById('confirmPassword').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.register();
        });

        // Восстановление пароля
        document.getElementById('resetButton').addEventListener('click', () => this.resetPassword());
        document.getElementById('resetEmail').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.resetPassword();
        });

        // Анонимный вход
        document.getElementById('anonymousLogin').addEventListener('click', () => this.anonymousLogin());

        // Чат
        document.getElementById('sendButton').addEventListener('click', () => this.sendMessage());
        document.getElementById('messageInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        document.getElementById('logoutButton').addEventListener('click', () => this.logout());
        document.getElementById('messageInput').addEventListener('input', (e) => {
            this.updateCharCount(e.target.value.length);
        });
    }

    initAuth() {
        auth.onAuthStateChanged(async (user) => {
            if (user) {
                this.currentUser = user;
                this.isAnonymous = user.isAnonymous;
                await this.getUserProfile(user.uid);
            } else {
                this.showAuthInterface();
            }
        });
    }

    async getUserProfile(userId) {
        try {
            const userDoc = await db.collection('users').doc(userId).get();
            if (userDoc.exists) {
                const userData = userDoc.data();
                this.username = userData.username;
                this.userEmail = userData.email || userData.username;
                this.showChatInterface();
                this.setupFirestoreListeners();
                
                // Обновить онлайн статус
                await this.updateUserStatus(true);
            } else if (this.isAnonymous) {
                // Для анонимных пользователей
                this.username = 'Аноним';
                this.userEmail = 'Гость';
                this.showChatInterface();
                this.setupFirestoreListeners();
                await this.updateUserStatus(true);
            } else {
                this.showAuthInterface();
            }
        } catch (error) {
            console.error('Ошибка получения профиля:', error);
            this.showNotification('Ошибка загрузки профиля', 'error');
            this.showAuthInterface();
        }
    }

    async login() {
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const rememberMe = document.getElementById('rememberMe').checked;

        if (!email || !password) {
            this.showNotification('Заполните все поля', 'error');
            return;
        }

        try {
            // Установить persistence в зависимости от выбора пользователя
            await auth.setPersistence(rememberMe ? 
                firebase.auth.Auth.Persistence.LOCAL : 
                firebase.auth.Auth.Persistence.SESSION
            );

            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            this.currentUser = userCredential.user;
            this.userEmail = email;
            
            this.showNotification('Успешный вход!', 'success');
            
        } catch (error) {
            console.error('Ошибка входа:', error);
            let message = 'Ошибка входа';
            
            switch(error.code) {
                case 'auth/invalid-email':
                    message = 'Неверный формат email';
                    break;
                case 'auth/user-disabled':
                    message = 'Аккаунт отключен';
                    break;
                case 'auth/user-not-found':
                    message = 'Пользователь не найден';
                    break;
                case 'auth/wrong-password':
                    message = 'Неверный пароль';
                    break;
                case 'auth/too-many-requests':
                    message = 'Слишком много попыток. Попробуйте позже';
                    break;
            }
            
            this.showNotification(message, 'error');
        }
    }

    async register() {
        const username = document.getElementById('registerUsername').value.trim();
        const email = document.getElementById('registerEmail').value.trim();
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const agreeTerms = document.getElementById('agreeTerms').checked;

        // Валидация
        if (!this.validateRegistration(username, email, password, confirmPassword, agreeTerms)) {
            return;
        }

        try {
            // Создать пользователя в Firebase Auth
            const userCredential = await auth.createUserWithEmailAndPassword(email, password);
            this.currentUser = userCredential.user;

            // Сохранить дополнительную информацию в Firestore
            await db.collection('users').doc(this.currentUser.uid).set({
                username: username,
                email: email,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                isOnline: true,
                isAnonymous: false
            });

            this.username = username;
            this.userEmail = email;
            
            this.showNotification('Регистрация успешна!', 'success');
            
            // Автоматически войти после регистрации
            this.showChatInterface();
            this.setupFirestoreListeners();
            
        } catch (error) {
            console.error('Ошибка регистрации:', error);
            let message = 'Ошибка регистрации';
            
            switch(error.code) {
                case 'auth/email-already-in-use':
                    message = 'Email уже используется';
                    break;
                case 'auth/invalid-email':
                    message = 'Неверный формат email';
                    break;
                case 'auth/operation-not-allowed':
                    message = 'Регистрация отключена';
                    break;
                case 'auth/weak-password':
                    message = 'Пароль слишком слабый';
                    break;
            }
            
            this.showNotification(message, 'error');
        }
    }

    async anonymousLogin() {
        const usernameInput = document.getElementById('usernameInput');
        let username = '';
        
        if (!usernameInput) {
            username = prompt('Введите имя для анонимного входа (2-20 символов):', 'Аноним');
            if (!username || username.length < 2 || username.length > 20) {
                this.showNotification('Имя должно содержать от 2 до 20 символов', 'error');
                return;
            }
        } else {
            username = usernameInput.value.trim();
            if (!this.validateUsername(username)) return;
        }

        try {
            const userCredential = await auth.signInAnonymously();
            this.currentUser = userCredential.user;
            this.isAnonymous = true;
            this.username = username;

            // Сохранить анонимного пользователя в Firestore
            await db.collection('users').doc(this.currentUser.uid).set({
                username: username,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                isOnline: true,
                isAnonymous: true
            }, { merge: true });

            this.showNotification('Анонимный вход выполнен', 'info');
            this.showChatInterface();
            this.setupFirestoreListeners();
            
        } catch (error) {
            console.error('Ошибка анонимного входа:', error);
            this.showNotification('Ошибка при входе', 'error');
        }
    }

    async resetPassword() {
        const email = document.getElementById('resetEmail').value.trim();
        
        if (!email) {
            this.showNotification('Введите ваш email', 'error');
            return;
        }

        try {
            await auth.sendPasswordResetEmail(email);
            this.showNotification('Ссылка для восстановления отправлена на email', 'success');
            document.getElementById('resetEmail').value = '';
            
            // Вернуться к форме входа через 3 секунды
            setTimeout(() => {
                this.switchAuthForm('login');
            }, 3000);
            
        } catch (error) {
            console.error('Ошибка восстановления пароля:', error);
            let message = 'Ошибка отправки email';
            
            switch(error.code) {
                case 'auth/invalid-email':
                    message = 'Неверный формат email';
                    break;
                case 'auth/user-not-found':
                    message = 'Пользователь не найден';
                    break;
            }
            
            this.showNotification(message, 'error');
        }
    }

    async logout() {
        try {
            if (this.currentUser) {
                await this.updateUserStatus(false);
            }
            this.cleanup();
            await auth.signOut();
            this.showNotification('Вы вышли из системы', 'info');
            this.showAuthInterface();
        } catch (error) {
            console.error('Ошибка выхода:', error);
            this.showNotification('Ошибка при выходе', 'error');
        }
    }

    validateRegistration(username, email, password, confirmPassword, agreeTerms) {
        if (!username || !email || !password || !confirmPassword) {
            this.showNotification('Заполните все поля', 'error');
            return false;
        }

        if (!this.validateUsername(username)) {
            return false;
        }

        if (!this.validateEmail(email)) {
            this.showNotification('Неверный формат email', 'error');
            return false;
        }

        if (password !== confirmPassword) {
            this.showNotification('Пароли не совпадают', 'error');
            return false;
        }

        if (password.length < 6) {
            this.showNotification('Пароль должен содержать минимум 6 символов', 'error');
            return false;
        }

        if (!agreeTerms) {
            this.showNotification('Необходимо согласие с правилами', 'error');
            return false;
        }

        return true;
    }

    validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }

    validateUsername(username) {
        if (!username) {
            this.showNotification('Введите имя', 'error');
            return false;
        }
        if (username.length < 2 || username.length > 20) {
            this.showNotification('Имя должно содержать от 2 до 20 символов', 'error');
            return false;
        }
        return true;
    }

    checkPasswordStrength(password) {
        const strengthBar = document.getElementById('passwordStrength');
        const strengthText = document.getElementById('strengthText');
        
        if (!password) {
            strengthBar.style.width = '0%';
            strengthBar.style.background = '#ff4444';
            strengthText.textContent = 'Надежность пароля';
            return;
        }

        let strength = 0;
        
        // Длина
        if (password.length >= 8) strength += 25;
        if (password.length >= 12) strength += 10;
        
        // Разнообразие символов
        if (/[a-z]/.test(password)) strength += 10;
        if (/[A-Z]/.test(password)) strength += 15;
        if (/[0-9]/.test(password)) strength += 15;
        if (/[^A-Za-z0-9]/.test(password)) strength += 25;

        // Обновить индикатор
        strengthBar.style.width = Math.min(strength, 100) + '%';
        
        // Обновить цвет и текст
        if (strength < 40) {
            strengthBar.style.background = '#ff4444';
            strengthText.textContent = 'Слабый пароль';
        } else if (strength < 70) {
            strengthBar.style.background = '#ffbb33';
            strengthText.textContent = 'Средний пароль';
        } else {
            strengthBar.style.background = '#00C851';
            strengthText.textContent = 'Надежный пароль';
        }
    }

    checkPasswordMatch() {
        const password = document.getElementById('registerPassword').value;
        const confirm = document.getElementById('confirmPassword').value;
        
        if (confirm && password !== confirm) {
            document.getElementById('confirmPassword').style.borderColor = '#ff4444';
        } else if (confirm) {
            document.getElementById('confirmPassword').style.borderColor = '#00C851';
        } else {
            document.getElementById('confirmPassword').style.borderColor = '#e1e5e9';
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        const text = document.getElementById('notificationText');
        
        text.textContent = message;
        notification.className = `notification ${type} show`;
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    hideNotification() {
        const notification = document.getElementById('notification');
        notification.classList.remove('show');
    }

    // Остальные методы остаются без изменений...
    async updateUserStatus(isOnline) {
        if (!this.currentUser) return;
        try {
            await db.collection('users').doc(this.currentUser.uid).set({
                username: this.username,
                email: this.isAnonymous ? null : this.userEmail,
                isOnline: isOnline,
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                isAnonymous: this.isAnonymous
            }, { merge: true });
        } catch (error) {
            console.error('Ошибка обновления статуса:', error);
        }
    }

    showChatInterface() {
        document.getElementById('authContainer').style.display = 'none';
        document.getElementById('chatInterface').style.display = 'flex';
        document.getElementById('currentUsername').textContent = this.username;
        document.getElementById('userEmail').textContent = this.isAnonymous ? '' : `(${this.userEmail})`;
        
        const messageInput = document.getElementById('messageInput');
        const sendButton = document.getElementById('sendButton');
        messageInput.disabled = false;
        sendButton.disabled = false;
        messageInput.focus();
    }

    showAuthInterface() {
        document.getElementById('authContainer').style.display = 'flex';
        document.getElementById('chatInterface').style.display = 'none';
        
        // Сбросить формы
        document.getElementById('loginForm').querySelectorAll('input').forEach(input => {
            if (input.type !== 'checkbox') input.value = '';
        });
        
        document.getElementById('messageInput').disabled = true;
        document.getElementById('sendButton').disabled = true;
        
        // Показать форму входа по умолчанию
        this.switchAuthForm('login');
    }

    // ... остальные методы (sendMessage, setupFirestoreListeners, renderMessages и т.д.)
    // остаются без изменений из вашего оригинального кода
}

document.addEventListener('DOMContentLoaded', () => {
    window.chatApp = new FirebaseChat();
    
    window.addEventListener('beforeunload', () => {
        if (window.chatApp?.currentUser) {
            window.chatApp.updateUserStatus(false);
            window.chatApp.cleanup();
        }
    });
});