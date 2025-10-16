// App State
const state = {
    chatHistory: [],
    hasMessages: false,
    isWaitingForResponse: false,
    selectedFiles: [],
    currentModel: 'Z-5 X',
    modelLocked: false,
    currentChatId: null,
    chats: []
};

// DOM Elements
const el = {
    textInput: document.getElementById('messageInput'),
    fileInput: document.getElementById('fileInput'),
    clearChatButton: document.getElementById('clearChatButton'),
    sendButton: document.getElementById('sendButton'),
    chatForm: document.getElementById('chatForm'),
    chatContainer: document.getElementById('chatContainer'),
    sidebar: document.getElementById('sidebar'),
    toggleSidebarBtn: document.getElementById('toggleSidebar'),
    closeSidebarBtn: document.getElementById('closeSidebar'),
    mainContent: document.getElementById('mainContent'),
    initialState: document.getElementById('initialState')
};

// Utility Functions
function safeBase64Encode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash).toString(36).slice(0, 10);
}

function showNotification(message, duration = 3000) {
    const notification = document.createElement('div');
    notification.className = 'fixed top-4 right-4 bg-white border border-gray-200 rounded-xl p-4 shadow-lg z-[9999] animate-fade-in';
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, duration);
}

function updateSendButton() {
    const hasContent = el.textInput.value.trim();
    el.sendButton.disabled = state.isWaitingForResponse;
    
    if (state.isWaitingForResponse) {
        el.sendButton.className = 'w-10 h-10 flex items-center justify-center rounded-full bg-gray-100 text-gray-600';
        el.sendButton.innerHTML = '<div class="circle-loader"></div>';
    } else if (hasContent) {
        el.sendButton.className = 'w-10 h-10 flex items-center justify-center rounded-full bg-gray-800 text-white transition';
        el.sendButton.innerHTML = '<span class="material-icons">keyboard_arrow_up</span>';
    } else {
        el.sendButton.className = 'w-10 h-10 flex items-center justify-center rounded-full bg-gray-50 text-gray-600 transition';
        el.sendButton.innerHTML = '<span class="material-icons">keyboard_arrow_up</span>';
    }
}

function toggleSidebar() {
    const overlay = document.getElementById('sidebarOverlay');
    const isOpen = !el.sidebar.classList.contains('-translate-x-full');
    
    if (isOpen) {
        closeSidebar();
    } else {
        el.sidebar.classList.remove('-translate-x-full');
        el.sidebar.classList.add('translate-x-0');
        overlay.classList.remove('opacity-0', 'pointer-events-none');
        overlay.classList.add('opacity-100');
        document.body.classList.add('overflow-hidden');
    }
}

function closeSidebar() {
    const overlay = document.getElementById('sidebarOverlay');
    el.sidebar.classList.remove('translate-x-0');
    el.sidebar.classList.add('-translate-x-full');
    overlay.classList.remove('opacity-100');
    overlay.classList.add('opacity-0', 'pointer-events-none');
    document.body.classList.remove('overflow-hidden');
}

// Chat History Manager
const chatHistoryManager = {
    loadChats() {
        try {
            const savedChats = localStorage.getItem('z5x-chats');
            state.chats = savedChats ? JSON.parse(savedChats) : [];
            this.renderChatList();
        } catch (error) {
            console.error('Failed to load chats:', error);
            state.chats = [];
            this.renderChatList();
        }
    },

    renderChatList() {
        const chatHistoryContainer = document.getElementById('chatHistory');
        chatHistoryContainer.innerHTML = '';
        
        if (state.chats.length === 0) {
            chatHistoryContainer.innerHTML = '<div class="text-xs text-gray-400 text-center py-4">No chats yet</div>';
            return;
        }
        
        state.chats.forEach(chat => {
            const chatItem = document.createElement('div');
            chatItem.className = `flex items-center justify-between py-3 px-4 hover:bg-gray-100 cursor-pointer transition-colors rounded-xl border border-gray-200 ${
                state.currentChatId === chat.id ? 'bg-gray-100' : ''
            }`;
            
            const chatInfo = document.createElement('div');
            chatInfo.className = 'flex-1 min-w-0';
            chatInfo.onclick = () => this.loadChat(chat.id);
            
            const title = document.createElement('div');
            title.className = 'text-xs text-gray-700 truncate';
            title.textContent = chat.title;
            
            const meta = document.createElement('div');
            meta.className = 'text-xs text-gray-500';
            meta.textContent = 'Z-5 X';
            
            chatInfo.append(title, meta);
            
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'p-1 text-gray-400 hover:text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity';
            deleteBtn.innerHTML = '<span class="material-icons text-sm">delete</span>';
            deleteBtn.onclick = (e) => {
                e.stopPropagation();
                this.deleteChat(chat.id);
            };
            
            chatItem.className += ' group';
            chatItem.append(chatInfo, deleteBtn);
            chatHistoryContainer.appendChild(chatItem);
        });
    },

    createNewChat() {
        chatManager.clear();
        state.currentChatId = null;
        state.chatHistory = [];
        this.loadChats();
        closeSidebar();
    },

    loadChat(chatId) {
        try {
            const savedChats = JSON.parse(localStorage.getItem('z5x-chats') || '[]');
            const chat = savedChats.find(c => c.id === chatId);
            
            if (chat) {
                this.displayChat(chat);
            } else {
                showNotification('Chat not found');
            }
        } catch (error) {
            console.error('Failed to load chat:', error);
            showNotification('Failed to load chat');
        }
    },

    displayChat(chat) {
        el.chatContainer.innerHTML = '';
        
        const filteredMessages = chat.messages.filter(msg => msg.role !== 'system');
        
        state.chatHistory = chat.messages;
        state.currentChatId = chat.id;
        state.hasMessages = filteredMessages.length > 0;
        state.modelLocked = filteredMessages.length > 0;
        
        if (filteredMessages.length === 0) {
            el.chatContainer.appendChild(el.initialState);
            el.initialState.classList.remove('hidden');
            el.clearChatButton.classList.add('hidden');
        } else {
            el.initialState.classList.add('hidden');
            el.clearChatButton.classList.remove('hidden');
            
            filteredMessages.forEach(msg => {
                if (msg.role === 'user') {
                    let textContent = '';
                    if (Array.isArray(msg.content)) {
                        msg.content.forEach(item => {
                            if (item.type === 'text') {
                                textContent = item.text;
                            }
                        });
                    } else {
                        textContent = msg.content;
                    }
                    messageManager.add(textContent, 'user');
                } else if (msg.role === 'assistant') {
                    messageManager.add(msg.content, 'ai');
                }
            });
            messageManager.scrollToMessage();
        }
        
        this.renderChatList();
        closeSidebar();
    },

    deleteChat(chatId) {
        if (!confirm('Are you sure you want to delete this chat?')) return;
        
        try {
            let savedChats = JSON.parse(localStorage.getItem('z5x-chats') || '[]');
            savedChats = savedChats.filter(chat => chat.id !== chatId);
            localStorage.setItem('z5x-chats', JSON.stringify(savedChats));
            
            if (state.currentChatId === chatId) {
                this.createNewChat();
            } else {
                this.loadChats();
            }
        } catch (error) {
            console.error('Failed to delete chat:', error);
            showNotification('Failed to delete chat');
        }
    },

    saveChat() {
        if (!state.currentChatId || state.chatHistory.length === 0) return;
        
        const chatData = {
            id: state.currentChatId,
            title: state.chatHistory[0]?.content || "New Chat",
            messages: state.chatHistory,
            model: state.currentModel,
            timestamp: new Date().toISOString()
        };
        
        try {
            let savedChats = JSON.parse(localStorage.getItem('z5x-chats') || '[]');
            const existingIndex = savedChats.findIndex(c => c.id === state.currentChatId);
            
            if (existingIndex !== -1) {
                savedChats[existingIndex] = chatData;
            } else {
                savedChats.push(chatData);
            }
            
            localStorage.setItem('z5x-chats', JSON.stringify(savedChats));
        } catch (error) {
            console.error('Failed to save chat:', error);
        }
    }
};

// Message Manager
const messageManager = {
    add(message, type, messageId = null) {
        // Hide initial state when first message is added
        if (!state.hasMessages) {
            el.initialState.classList.add('hidden');
            el.clearChatButton.classList.remove('hidden');
            state.hasMessages = true;
        }
        
        const messageDiv = document.createElement('div');
        messageDiv.className = `text-xs mb-4 flex mx-3 animate-fade-in ${type === 'user' ? 'justify-end' : 'justify-start'}`;
        
        if (messageId) {
            messageDiv.setAttribute('data-message-id', messageId);
        }
    
        const bubbleDiv = document.createElement('div');
        bubbleDiv.className = `text-[14px] break-words leading-relaxed ${
            type === 'user' 
                ? 'py-3 px-4 text-[#222] text-left max-w-[80%] bg-gray-100 rounded-2xl' 
                : 'text-[#333] max-w-full p-0 pl-1 leading-relaxed'
        }`;
        
        if (type === 'ai' && message === 'Thinking...') {
            const loadingContainer = document.createElement('div');
            loadingContainer.className = 'flex items-center gap-2 py-2';
            
            const circleLoader = document.createElement('div');
            circleLoader.className = 'circle-loader';
            
            const loadingText = document.createElement('span');
            loadingText.className = 'text-gray-600 text-sm';
            loadingText.textContent = 'Thinking...';
            
            loadingContainer.append(circleLoader, loadingText);
            bubbleDiv.appendChild(loadingContainer);
        } else if (type === 'user') {
            const textDiv = document.createElement('div');
            textDiv.className = 'user-message-text';
            textDiv.textContent = message;
            
            const editButton = document.createElement('button');
            editButton.className = 'edit-user-button absolute -top-2 -right-2 w-6 h-6 bg-white border border-gray-300 rounded-full flex items-center justify-center hover:bg-gray-50 text-gray-500 hover:text-gray-700';
            editButton.innerHTML = '<span class="material-icons text-xs">edit</span>';
            editButton.onclick = () => this.editUserMessage(messageDiv, message);
            editButton.style.display = 'none';
            
            bubbleDiv.style.position = 'relative';
            bubbleDiv.appendChild(textDiv);
            bubbleDiv.appendChild(editButton);
            
        } else if (type === 'ai') {
            const contentDiv = document.createElement('div');
            contentDiv.className = 'flex flex-col gap-3';
            
            const textDiv = document.createElement('div');
            const messageText = typeof message === 'string' ? message : String(message);
            textDiv.innerHTML = marked.parse(messageText);
            
            this.styleMarkdownContent(textDiv); 
            
            contentDiv.appendChild(textDiv);
            bubbleDiv.appendChild(contentDiv);
            
            if (message !== 'Thinking...') {
                const actionButtons = document.createElement('div');
                actionButtons.className = 'flex gap-5 mt-3 justify-start';
                
                const copyButton = document.createElement('button');
                copyButton.className = 'text-gray-500';
                copyButton.innerHTML = '<span class="material-icons text-base">content_copy</span>';
                copyButton.title = 'Copy message';
                copyButton.onclick = () => {
                    navigator.clipboard.writeText(message).then(() => {
                        showNotification('Message copied to clipboard');
                    }).catch(() => {
                        showNotification('Failed to copy message');
                    });
                };
                
                const regenerateButton = document.createElement('button');
                regenerateButton.className = 'regenerate-button text-gray-500';
                regenerateButton.innerHTML = '<span class="material-icons text-xl">refresh</span>';
                regenerateButton.title = 'Regenerate response';
                regenerateButton.onclick = () => this.regenerateAiMessage(messageDiv);
                regenerateButton.style.display = 'none';
                
                const modelButton = document.createElement('button');
                modelButton.className = 'text-xs text-gray-500';
                modelButton.textContent = 'Z-5 X';
                modelButton.title = 'Model: Z-5 X';
                
                actionButtons.append(copyButton, regenerateButton, modelButton);
                bubbleDiv.appendChild(actionButtons);
            }
        } else {
            bubbleDiv.textContent = message;
        }

        messageDiv.appendChild(bubbleDiv);
        el.chatContainer.appendChild(messageDiv);
        this.scrollToMessage();
        this.updateButtonVisibility();
        
        return messageDiv;
    },

    updateButtonVisibility() {
        document.querySelectorAll('.edit-user-button').forEach(btn => {
            btn.style.display = 'none';
        });
        
        document.querySelectorAll('.regenerate-button').forEach(btn => {
            btn.style.display = 'none';
        });
        
        const allMessages = el.chatContainer.querySelectorAll('[data-message-id], .text-xs.mb-4');
        const userMessages = Array.from(allMessages).filter(msg => 
            msg.querySelector('.justify-end') || msg.classList.contains('justify-end')
        );
        const aiMessages = Array.from(allMessages).filter(msg => 
            msg.querySelector('.justify-start') || msg.classList.contains('justify-start')
        );
        
        if (userMessages.length > 0) {
            const lastUserMessage = userMessages[userMessages.length - 1];
            const editButton = lastUserMessage.querySelector('.edit-user-button');
            if (editButton) {
                editButton.style.display = 'flex';
            }
        }
        
        if (aiMessages.length > 0) {
            const lastAiMessage = aiMessages[aiMessages.length - 1];
            const regenerateButton = lastAiMessage.querySelector('.regenerate-button');
            if (regenerateButton) {
                regenerateButton.style.display = 'inline-flex';
            }
        }
    },

    regenerateAiMessage(aiMessageDiv) {
        if (state.isWaitingForResponse) return;
        
        const allAiMessages = Array.from(el.chatContainer.querySelectorAll('[data-message-id], .text-xs.mb-4')).filter(msg => 
            msg.querySelector('.justify-start') || msg.classList.contains('justify-start')
        );
        const lastAiMessage = allAiMessages[allAiMessages.length - 1];
        
        if (aiMessageDiv !== lastAiMessage) {
            showNotification('You can only regenerate the last AI response');
            return;
        }
        
        let nextSibling = aiMessageDiv.nextElementSibling;
        while (nextSibling) {
            const toRemove = nextSibling;
            nextSibling = nextSibling.nextElementSibling;
            toRemove.remove();
        }
        aiMessageDiv.remove();
        
        if (state.chatHistory.length > 0 && state.chatHistory[state.chatHistory.length - 1].role === 'assistant') {
            state.chatHistory.pop();
        }
        
        this.sendAiRequest();
    },

    editUserMessage(messageDiv, originalText) {
        const allUserMessages = Array.from(el.chatContainer.querySelectorAll('[data-message-id], .text-xs.mb-4')).filter(msg => 
            msg.querySelector('.justify-end') || msg.classList.contains('justify-end')
        );
        const lastUserMessage = allUserMessages[allUserMessages.length - 1];
        
        if (messageDiv !== lastUserMessage) {
            showNotification('You can only edit the last user message');
            return;
        }
        
        const textElement = messageDiv.querySelector('.user-message-text');
        if (!textElement) return;
        
        const textarea = document.createElement('textarea');
        textarea.className = 'w-full p-2 bg-gray-100 rounded-lg text-sm outline-none ring-none resize-none';
        textarea.value = originalText;
        textarea.style.minHeight = '60px';
        textarea.style.maxHeight = '120px';
        
        textarea.oninput = function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        };
        
        const buttonsDiv = document.createElement('div');
        buttonsDiv.className = 'flex gap-2 mt-2 justify-end';
        
        const saveBtn = document.createElement('button');
        saveBtn.className = 'px-3 py-1.5 bg-gray-800 text-white text-xs rounded-lg hover:bg-gray-700 transition-colors';
        saveBtn.textContent = 'Save & Resend';
        saveBtn.onclick = () => {
            const newText = textarea.value.trim();
            if (newText) {
                textElement.textContent = newText;
                textarea.replaceWith(textElement);
                buttonsDiv.remove();
                this.resendFromMessage(messageDiv, newText);
            }
        };
        
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'px-3 py-1.5 bg-gray-100 text-gray-700 text-xs rounded-lg hover:bg-gray-200 transition-colors';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () => {
            textarea.replaceWith(textElement);
            buttonsDiv.remove();
        };
        
        buttonsDiv.append(cancelBtn, saveBtn);
        
        textElement.replaceWith(textarea);
        textarea.parentNode.appendChild(buttonsDiv);
        
        textarea.focus();
        textarea.select();
        
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    },

    resendFromMessage(userMessageDiv, newText) {
        let nextSibling = userMessageDiv.nextElementSibling;
        while (nextSibling) {
            const toRemove = nextSibling;
            nextSibling = nextSibling.nextElementSibling;
            toRemove.remove();
        }
        
        const messageId = userMessageDiv.getAttribute('data-message-id');
        if (messageId) {
            const messageIndex = state.chatHistory.findIndex((msg, index) => index.toString() === messageId);
            if (messageIndex !== -1) {
                state.chatHistory = state.chatHistory.slice(0, messageIndex + 1);
                state.chatHistory[messageIndex].content = newText;
            }
        }
        
        this.sendAiRequest();
    },

    async sendAiRequest() {
        if (state.isWaitingForResponse) return;
        
        state.isWaitingForResponse = true;
        updateSendButton();
        
        const loadingMessage = this.add('Thinking...', 'ai');
        this.scrollToMessage();
        
        try {
            const lastUserMessage = state.chatHistory[state.chatHistory.length - 1];
            const userMessage = Array.isArray(lastUserMessage.content) 
                ? lastUserMessage.content.find(item => item.type === 'text')?.text || ''
                : lastUserMessage.content;
            
            console.log('Sending message to AI:', userMessage);
            
            // Use streaming API for real-time response
            const response = await fetch('/api/ai/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    message: userMessage,
                    chatHistory: state.chatHistory
                })
            });

            if (!response.ok) {
                throw new Error('Network response was not ok');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let aiResponse = '';
            
            // Remove loading message
            if (loadingMessage && loadingMessage.parentNode) {
                loadingMessage.remove();
            }
            
            // Add empty AI message that will be updated
            const aiMessageDiv = this.add('', 'ai');
            const contentDiv = aiMessageDiv.querySelector('.flex.flex-col.gap-3 div');
            
            while (true) {
                const { done, value } = await reader.read();
                
                if (done) break;
                
                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');
                
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.delta) {
                                aiResponse += data.delta;
                                contentDiv.innerHTML = marked.parse(aiResponse);
                                this.styleMarkdownContent(contentDiv);
                                this.scrollToMessage();
                            }
                        } catch (e) {
                            // Ignore parsing errors
                        }
                    }
                }
            }
            
            console.log('AI response:', aiResponse);
            
            state.chatHistory.push({ role: 'assistant', content: aiResponse });
            
            // Save chat and update history
            chatHistoryManager.saveChat();
            chatHistoryManager.loadChats();
        } catch (error) {
            console.error('Error during AI request:', error);
            
            // Remove loading message
            if (loadingMessage && loadingMessage.parentNode) {
                loadingMessage.remove();
            }
            
            // Add error message
            this.add('No Response :( Error: ' + (error.message || 'Unknown error'), 'ai');
        } finally {
            state.isWaitingForResponse = false;
            updateSendButton();
            this.scrollToMessage();
        }
    },

    styleMarkdownContent(element) {
        const textContent = element.textContent || element.innerText || '';
        
        const codeBlockRegex = /```(\w+)?\s*\n([\s\S]*?)```/g;
        let match;
        
        while ((match = codeBlockRegex.exec(textContent)) !== null) {
            const language = match[1] || '';
            const code = match[2].trim();
            
            const codeHash = safeBase64Encode(code).slice(0, 10);
            if (element.querySelector(`[data-code-hash="${codeHash}"]`)) continue;
            
            const preElements = element.querySelectorAll('pre');
            let targetPre = null;
            
            for (const pre of preElements) {
                if (pre.textContent.includes(code) && !pre.querySelector('.relative.text-sm.my-3')) {
                    targetPre = pre;
                    break;
                }
            }
            
            if (targetPre) {
                const wrapper = document.createElement('div');
                wrapper.className = 'relative text-sm my-3 bg-gray-50 border border-gray-200 rounded-2xl p-3 cursor-pointer hover:bg-gray-100 transition-colors';
                wrapper.setAttribute('data-code-hash', codeHash);
                
                const previewContainer = document.createElement('div');
                previewContainer.className = 'flex items-center justify-between';
                
                const codeInfo = document.createElement('div');
                codeInfo.className = 'flex items-center gap-3 flex-1 min-w-0';
                
                const codeIcon = document.createElement('div');
                codeIcon.className = 'w-10 h-10 bg-gray-200 rounded-lg flex items-center justify-center flex-shrink-0';
                codeIcon.innerHTML = '<span class="material-icons text-gray-600">code</span>';
                
                const codeDetails = document.createElement('div');
                codeDetails.className = 'flex-1 min-w-0';
                
                const codeTitle = document.createElement('div');
                codeTitle.className = 'text-sm font-medium text-gray-800 truncate';
                
                const codePreview = document.createElement('div');
                codePreview.className = 'text-xs text-gray-500 mt-1 truncate';
                
                let detectedLang = language;
                if (!detectedLang) {
                    if (code.includes('<!DOCTYPE') || code.includes('<html') || (code.includes('<') && code.includes('>'))) {
                        detectedLang = 'html';
                    } else if (code.includes('<?php') || code.includes('$_') || code.includes('echo ')) {
                        detectedLang = 'php';
                    } else if (code.includes('def ') || code.includes('import ') || code.includes('print(')) {
                        detectedLang = 'python';
                    } else if (code.includes('function ') || code.includes('const ') || code.includes('let ') || code.includes('var ')) {
                        detectedLang = 'javascript';
                    } else if (code.includes('#include') || code.includes('int main') || code.includes('printf')) {
                        detectedLang = 'c';
                    } else if (code.includes('public class') || code.includes('System.out') || code.includes('public static')) {
                        detectedLang = 'java';
                    } else if (code.includes('SELECT') || code.includes('INSERT') || code.includes('UPDATE')) {
                        detectedLang = 'sql';
                    } else if (code.includes('{') && code.includes('}') && (code.includes(':') || code.includes(';'))) {
                        detectedLang = 'css';
                    }
                }
                
                const displayLang = detectedLang.toUpperCase() || 'Text';
                codeTitle.textContent = `${displayLang} Code`;
                codePreview.textContent = code.split('\n')[0].slice(0, 50) + (code.length > 50 ? '...' : '');
                
                const expandIcon = document.createElement('div');
                expandIcon.className = 'text-gray-400';
                expandIcon.innerHTML = '<span class="material-icons">expand_more</span>';
                
                codeDetails.append(codeTitle, codePreview);
                codeInfo.append(codeIcon, codeDetails);
                previewContainer.append(codeInfo, expandIcon);
                wrapper.appendChild(previewContainer);
                
                wrapper.onclick = () => {
                    openCodeModal(code, detectedLang);
                };
                
                targetPre.parentNode.insertBefore(wrapper, targetPre);
                targetPre.remove();
            }
        }
        
        element.querySelectorAll('pre').forEach(preBlock => {
            if (preBlock.querySelector('.relative.text-sm.my-3')) return;
            
            const codeBlock = preBlock.querySelector('code');
            if (!codeBlock) return;
            
            const code = codeBlock.textContent.trim();
            if (!code) return;
            
            const codeHash = safeBase64Encode(code);
            if (element.querySelector(`[data-code-hash="${codeHash}"]`)) return;
            
            const wrapper = document.createElement('div');
            wrapper.className = 'relative text-sm my-3 bg-gray-50 border border-gray-200 rounded-2xl p-3 cursor-pointer hover:bg-gray-100 transition-colors';
            wrapper.setAttribute('data-code-hash', codeHash);
            
            const previewContainer = document.createElement('div');
            previewContainer.className = 'flex items-center justify-between';
            
            const codeInfo = document.createElement('div');
            codeInfo.className = 'flex items-center gap-3 flex-1 min-w-0';
            
            const codeIcon = document.createElement('div');
            codeIcon.className = 'w-10 h-10 bg-gray-200 rounded-lg flex items-center justify-center flex-shrink-0';
            codeIcon.innerHTML = '<span class="material-icons text-gray-600">code</span>';
            
            const codeDetails = document.createElement('div');
            codeDetails.className = 'flex-1 min-w-0';
            
            const codeTitle = document.createElement('div');
            codeTitle.className = 'text-sm font-medium text-gray-800 truncate';
            
            const codePreview = document.createElement('div');
            codePreview.className = 'text-xs text-gray-500 mt-1 truncate';
            
            let detectedLang = '';
            const classMatch = codeBlock.className.match(/language-(\w+)/);
            if (classMatch) {
                detectedLang = classMatch[1];
            } else {
                if (code.includes('<!DOCTYPE') || code.includes('<html') || (code.includes('<') && code.includes('>'))) {
                    detectedLang = 'html';
                } else if (code.includes('<?php') || code.includes('$_') || code.includes('echo ')) {
                    detectedLang = 'php';
                } else if (code.includes('def ') || code.includes('import ') || code.includes('print(')) {
                    detectedLang = 'python';
                } else if (code.includes('function ') || code.includes('const ') || code.includes('let ') || code.includes('var ')) {
                    detectedLang = 'javascript';
                } else if (code.includes('#include') || code.includes('int main') || code.includes('printf')) {
                    detectedLang = 'c';
                } else if (code.includes('public class') || code.includes('System.out') || code.includes('public static')) {
                    detectedLang = 'java';
                } else if (code.includes('SELECT') || code.includes('INSERT') || code.includes('UPDATE')) {
                    detectedLang = 'sql';
                } else if (code.includes('{') && code.includes('}') && (code.includes(':') || code.includes(';'))) {
                    detectedLang = 'css';
                }
            }
            
            const displayLang = detectedLang.toUpperCase() || 'Text';
            codeTitle.textContent = `${displayLang} Code`;
            codePreview.textContent = code.split('\n')[0].slice(0, 50) + (code.length > 50 ? '...' : '');
            
            const expandIcon = document.createElement('div');
            expandIcon.className = 'text-gray-400';
            expandIcon.innerHTML = '<span class="material-icons">expand_more</span>';
            
            codeDetails.append(codeTitle, codePreview);
            codeInfo.append(codeIcon, codeDetails);
            previewContainer.append(codeInfo, expandIcon);
            wrapper.appendChild(previewContainer);
            
            wrapper.onclick = () => {
                openCodeModal(code, detectedLang);
            };
            
            preBlock.parentNode.insertBefore(wrapper, preBlock);
            preBlock.remove();
        });
        
        element.querySelectorAll('p').forEach(p => {
            if (!p.className) p.className = 'mb-4 last:mb-0 leading-relaxed';
        });
        
        element.querySelectorAll('ul').forEach(list => {
            if (!list.className) list.className = 'mb-4 pl-6 list-disc space-y-1';
        });
        
        element.querySelectorAll('ol').forEach(list => {
            if (!list.className) list.className = 'mb-4 pl-6 list-decimal space-y-1';
        });
        
        element.querySelectorAll('li').forEach(item => {
            if (!item.className) item.className = 'mb-1 last:mb-0 leading-relaxed';
        });
        
        element.querySelectorAll('blockquote').forEach(quote => {
            if (!quote.className) quote.className = 'border-l-4 border-gray-300 pl-4 my-4 italic bg-gray-50 py-2 rounded-r';
        });
        
        element.querySelectorAll('h1').forEach(h => {
            if (!h.className) h.className = 'text-2xl font-bold my-4 text-gray-900 border-b border-gray-200 pb-2';
        });
        
        element.querySelectorAll('h2').forEach(h => {
            if (!h.className) h.className = 'text-xl font-bold my-3 text-gray-900';
        });
        
        element.querySelectorAll('h3').forEach(h => {
            if (!h.className) h.className = 'text-lg font-semibold my-2 text-gray-800';
        });
        
        element.querySelectorAll('h4').forEach(h => {
            if (!h.className) h.className = 'text-base font-semibold my-2 text-gray-800';
        });
        
        element.querySelectorAll('h5').forEach(h => {
            if (!h.className) h.className = 'text-sm font-semibold my-2 text-gray-700';
        });
        
        element.querySelectorAll('h6').forEach(h => {
            if (!h.className) h.className = 'text-xs font-semibold my-2 text-gray-600 uppercase tracking-wide';
        });
        
        element.querySelectorAll('code').forEach(code => {
            if (code.closest('pre') === null && !code.className) {
                code.className = 'bg-gray-100 px-1.5 py-0.5 font-mono text-sm border border-gray-200 rounded text-gray-800';
            }
        });
        
        element.querySelectorAll('a').forEach(a => {
            if (!a.className) a.className = 'text-gray-700 text-medium underline hover:text-gray-800 transition-colors';
        });
        
        element.querySelectorAll('table').forEach(table => {
            if (!table.className) {
                table.className = 'border-collapse w-full my-4 border border-gray-200 rounded-lg overflow-hidden';
                table.querySelectorAll('th').forEach(th => {
                    if (!th.className) th.className = 'border-b border-gray-200 p-3 text-left bg-gray-100 font-semibold text-gray-800';
                });
                table.querySelectorAll('td').forEach(td => {
                    if (!td.className) td.className = 'border-b border-gray-200 p-3 text-gray-700';
                });
            }
        });
        
        element.querySelectorAll('hr').forEach(hr => {
            if (!hr.className) hr.className = 'my-6 border-t border-gray-300';
        });
        
        element.querySelectorAll('strong, b').forEach(strong => {
            if (!strong.className) strong.className = 'font-semibold text-gray-900';
        });
        
        element.querySelectorAll('em, i').forEach(em => {
            if (!em.className) em.className = 'italic';
        });
    },

    scrollToMessage() {
        setTimeout(() => {
            window.scrollTo({
                top: document.body.scrollHeight,
                behavior: 'smooth'
            });
        }, 50);
    }
};

// Chat Manager
const chatManager = {
    clear() {
        state.chatHistory = [];
        state.hasMessages = false;
        state.currentChatId = null;
        
        el.chatContainer.innerHTML = '';
        el.chatContainer.appendChild(el.initialState);
        el.initialState.classList.remove('hidden');
        el.clearChatButton.classList.add('hidden');
        
        el.textInput.value = '';
        el.textInput.style.height = '20px';
        
        document.querySelector('[data-preview-container]')?.remove();
        state.selectedFiles = [];
        el.fileInput.value = '';
        
        updateSendButton();
    },

    async submit() {
        if (state.isWaitingForResponse) return;
    
        const message = el.textInput.value.trim();
        if (!message) return;
        
        // Create new chat ID if needed
        if (!state.currentChatId) {
            state.currentChatId = uuidv4();
        }
        
        state.isWaitingForResponse = true;
        updateSendButton();
        
        // Add user message to UI
        messageManager.add(message, 'user', state.chatHistory.length.toString());
        messageManager.scrollToMessage();
        
        // Add user message to history
        state.chatHistory.push({
            role: 'user',
            content: message
        });
        
        // Clear input
        el.textInput.value = '';
        el.textInput.style.height = '20px';
        
        // Show loading indicator
        const loadingMessage = messageManager.add('Thinking...', 'ai');
        messageManager.scrollToMessage();
        
        try {
            // Send to AI using streaming
            console.log('Sending to AI:', message);
            
            const response = await fetch('/api/ai/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    message: message,
                    chatHistory: state.chatHistory
                })
            });

            if (!response.ok) {
                throw new Error('Network response was not ok');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let aiResponse = '';
            
            // Remove loading message
            if (loadingMessage && loadingMessage.parentNode) {
                loadingMessage.remove();
            }
            
            // Add empty AI message that will be updated
            const aiMessageDiv = messageManager.add('', 'ai');
            const contentDiv = aiMessageDiv.querySelector('.flex.flex-col.gap-3 div');
            
            while (true) {
                const { done, value } = await reader.read();
                
                if (done) break;
                
                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');
                
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.delta) {
                                aiResponse += data.delta;
                                contentDiv.innerHTML = marked.parse(aiResponse);
                                messageManager.styleMarkdownContent(contentDiv);
                                messageManager.scrollToMessage();
                            }
                        } catch (e) {
                            // Ignore parsing errors
                        }
                    }
                }
            }
            
            console.log('AI response:', aiResponse);
            
            // Add AI response to history
            state.chatHistory.push({ role: 'assistant', content: aiResponse });
            
            // Save chat and update history
            chatHistoryManager.saveChat();
            chatHistoryManager.loadChats();
        } catch (error) {
            console.error('Error during chat submission:', error);
            
            // Remove loading message
            if (loadingMessage && loadingMessage.parentNode) {
                loadingMessage.remove();
            }
            
            // Add error message
            messageManager.add('No Response :( Error: ' + (error.message || 'Unknown error'), 'ai');
        } finally {
            state.isWaitingForResponse = false;
            state.selectedFiles = [];
            el.fileInput.value = '';
            updateSendButton();
            messageManager.scrollToMessage();
        }
    }
};

// Code Modal Functions
let currentCodeContent = '';
let currentCodeLanguage = '';

function openCodeModal(code, language) {
    currentCodeContent = code;
    currentCodeLanguage = language;
    
    const modal = document.getElementById('codeModal');
    const modalContent = document.getElementById('codeModalContent');
    const codeElement = document.getElementById('modalCodeContent');
    
    codeElement.textContent = code;
    codeElement.className = `block px-4 text-sm leading-relaxed overflow-x-auto`; 
    
    if (language && hljs.getLanguage(language)) {
        const highlighted = hljs.highlight(code, { language });
        codeElement.innerHTML = highlighted.value;
        codeElement.classList.add(`language-${language}`);
    } else {
        hljs.highlightElement(codeElement);
    }
    
    modal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    
    requestAnimationFrame(() => {
        modal.classList.remove('opacity-0');
        modal.classList.add('opacity-100');
        modalContent.classList.remove('translate-y-full');
        modalContent.classList.add('translate-y-0');
    });
}

function closeCodeModal() {
    const modal = document.getElementById('codeModal');
    const modalContent = document.getElementById('codeModalContent');
    
    modal.classList.remove('opacity-100');
    modal.classList.add('opacity-0');
    modalContent.classList.remove('translate-y-0');
    modalContent.classList.add('translate-y-full');
    
    setTimeout(() => {
        modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
    }, 300);
}

// Initialize Event Listeners
function initializeEventListeners() {
    // Form submit handler - prevent default behavior
    el.chatForm.addEventListener('submit', function(e) {
        e.preventDefault(); // Prevent form from submitting and refreshing page
        e.stopPropagation(); // Stop event from bubbling
        console.log('Form submitted, preventing default');
        chatManager.submit();
        return false; // Extra safety
    });
    
    // Send button click handler
    el.sendButton.addEventListener('click', function(e) {
        e.preventDefault(); // Prevent default button behavior
        e.stopPropagation(); // Stop event from bubbling
        console.log('Send button clicked');
        chatManager.submit();
        return false; // Extra safety
    });
    
    // Other event listeners
    el.toggleSidebarBtn.addEventListener('click', toggleSidebar);
    el.closeSidebarBtn.addEventListener('click', closeSidebar);
    el.clearChatButton.addEventListener('click', () => chatManager.clear());
    el.attachButton.addEventListener('click', () => el.fileInput.click());
    document.getElementById('newChatBtn').addEventListener('click', () => chatHistoryManager.createNewChat());
    
    el.textInput.addEventListener('input', function() {
        this.style.height = "auto";
        this.style.height = Math.min(this.scrollHeight, 150) + "px";
        updateSendButton();
    });
    
    el.fileInput.addEventListener('change', (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            const file = files[0];
            const reader = new FileReader();
            reader.onload = () => {
                state.selectedFiles = [{ file, base64: reader.result.split(',')[1] }];
                updateSendButton();
            };
            reader.readAsDataURL(file);
        } else {
            state.selectedFiles = [];
            updateSendButton();
        }
    });
    
    document.addEventListener('click', (e) => {
        if (!el.sidebar.contains(e.target) && 
            !el.toggleSidebarBtn.contains(e.target) && 
            !el.sidebar.classList.contains('-translate-x-full')) {
            closeSidebar();
        }
    });
    
    // Code modal event listeners
    document.getElementById('closeCodeModal').addEventListener('click', closeCodeModal);
    document.getElementById('codeModal').addEventListener('click', (e) => {
        if (e.target.id === 'codeModal') {
            closeCodeModal();
        }
    });
    
    document.getElementById('copyModalCode').addEventListener('click', () => {
        navigator.clipboard.writeText(currentCodeContent).then(() => {
            const btn = document.getElementById('copyModalCode');
            const originalContent = btn.innerHTML;
            btn.innerHTML = '<span class="material-icons text-sm">check</span>Copied!';
            setTimeout(() => {
                btn.innerHTML = originalContent;
            }, 2000);
        });
    });
    
    document.getElementById('downloadModalCode').addEventListener('click', () => {
        const extension = currentCodeLanguage === 'javascript' ? 'js' : 
                        currentCodeLanguage === 'python' ? 'py' :
                        currentCodeLanguage === 'html' ? 'html' :
                        currentCodeLanguage === 'css' ? 'css' :
                        currentCodeLanguage === 'php' ? 'php' :
                        currentCodeLanguage === 'java' ? 'java' :
                        currentCodeLanguage === 'c' ? 'c' :
                        currentCodeLanguage === 'sql' ? 'sql' : 'txt';
        
        const blob = new Blob([currentCodeContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `code.${extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
}

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    console.log('Initializing app...');
    initializeEventListeners();
    chatHistoryManager.loadChats();
    updateSendButton();
    
    console.log('App initialized successfully');
});