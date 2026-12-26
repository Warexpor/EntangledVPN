<script>
  import { afterUpdate, tick } from 'svelte'
  import {
    chatMessages, chatTarget, status, view, settings,
    addNotification, addChatMessage, updateMessageStatus, markThreadRead, activeThreadKey
  } from '../stores/app.js'
  import { t, fmt } from '../locales/index.js'

  let inputText = ''
  let chatContainer
  let textareaEl
  let isNearBottom = true
  let lastReadKey = ''

  $: currentThreadKey = activeThreadKey()
  $: if ($view === 'chat' && currentThreadKey !== lastReadKey) {
    lastReadKey = currentThreadKey
    isNearBottom = true
    markThreadRead(currentThreadKey)
    tick().then(scrollToBottom)
  }

  afterUpdate(() => {
    if (chatContainer && isNearBottom) {
      chatContainer.scrollTop = chatContainer.scrollHeight
    }
  })

  function onScroll() {
    if (!chatContainer) return
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1
    const diff = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight
    isNearBottom = diff < 60 * scale
  }

  function scrollToBottom() {
    if (!chatContainer) return
    chatContainer.scrollTop = chatContainer.scrollHeight
    isNearBottom = true
  }

  async function sendMessage() {
    const text = inputText.trim()
    if (!text) return

    if (!$status.connected) {
      addNotification($t.error_not_connected, 'error')
      return
    }
    if (!$status.room) {
      addNotification($t.send_disabled_no_room, 'error')
      return
    }

    let payload = text
    const runes = [...text]
    if (runes.length > 1000) {
      payload = runes.slice(0, 1000).join('')
      addNotification($t.msg_truncated, 'info')
    }

    const threadKey = activeThreadKey()
    inputText = ''
    if (textareaEl) textareaEl.style.height = 'auto'

    const localId = 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)
    addChatMessage(localId, $settings.nickname || $t.you_self, payload, true, 'pending')

    try {
      if ($chatTarget && $chatTarget.id) {
        await window.go.main.App.SendChat($chatTarget.id, payload)
      } else {
        await window.go.main.App.BroadcastChat(payload)
      }
      updateMessageStatus(localId, 'sent', threadKey)
    } catch (e) {
      updateMessageStatus(localId, 'failed', threadKey)
      addNotification(fmt($t.error_send, { err: e }), 'error')
    }
  }

  async function retryMessage(msg) {
    const threadKey = msg.threadKey || activeThreadKey()
    updateMessageStatus(msg.id, 'pending', threadKey)
    try {
      if (msg.threadKey?.startsWith('peer:')) {
        await window.go.main.App.SendChat(msg.threadKey.slice(5), msg.message)
      } else {
        await window.go.main.App.BroadcastChat(msg.message)
      }
      updateMessageStatus(msg.id, 'sent', threadKey)
    } catch (e) {
      updateMessageStatus(msg.id, 'failed', threadKey)
      addNotification(fmt($t.error_send, { err: e }), 'error')
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  function formatDateLabel(timestamp) {
    const d = new Date(timestamp)
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const yesterday = new Date(today - 86400000)
    const msgDate = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    if (msgDate.getTime() === today.getTime()) return $t.today
    if (msgDate.getTime() === yesterday.getTime()) return $t.yesterday
    return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
  }

  function shouldShowDateSeparator(msg, i, msgs) {
    if (i === 0) return true
    const prev = msgs[i - 1]
    if (!prev) return true
    return new Date(msg.timestamp).toDateString() !== new Date(prev.timestamp).toDateString()
  }

  function onTextInput() {
    if (textareaEl) {
      textareaEl.style.height = 'auto'
      textareaEl.style.height = Math.min(textareaEl.scrollHeight, 120) + 'px'
    }
  }

  function closeChat() {
    chatTarget.set(null)
    view.set('network')
  }

  $: title = $chatTarget
    ? fmt($t.chat_with, { name: $chatTarget.nickname })
    : fmt($t.room_chat_title, { room: $status.room || $t.network })
  $: canSend = $status.connected && !!$status.room
</script>

<div class="chat-view">
  <div class="chat-header panel-header">
    <button class="back-btn" on:click={closeChat} title={$t.back} aria-label={$t.back}>&lt;</button>
    <span class="chat-title panel-title">{title}</span>
  </div>

  <div class="chat-body">
  <div class="chat-messages" role="log" aria-live="polite" aria-label={$t.chat} bind:this={chatContainer} on:scroll={onScroll}>
    {#if $chatMessages.length === 0}
      <div class="empty-chat">
        <div class="empty-chat-icon">[ . . . ]</div>
        <div class="empty-chat-label">{$t.no_messages}</div>
        <div class="empty-chat-desc">{$t.no_messages_desc}</div>
      </div>
    {/if}
    {#each $chatMessages as msg, i (msg.id)}
      {#if shouldShowDateSeparator(msg, i, $chatMessages)}
        <div class="date-sep">{formatDateLabel(msg.timestamp)}</div>
      {/if}
      {#if msg.system}
        <div class="system-line">{msg.message}</div>
      {:else}
        <div class="msg" class:self={msg.isSelf}>
          <div class="msg-meta">
            <span class="msg-nick">{msg.isSelf ? ($settings.nickname || $t.you_self) : msg.nickname}</span>
            <span class="msg-time">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            {#if msg.status === 'pending'}<span class="msg-status">…</span>{/if}
            {#if msg.status === 'failed'}
              <button class="retry-btn" on:click={() => retryMessage(msg)} aria-label={$t.retry}>{$t.retry}</button>
            {/if}
          </div>
          <div class="msg-body">{msg.message}</div>
        </div>
      {/if}
    {/each}
  </div>
  {#if !isNearBottom && $chatMessages.length > 0}
    <button type="button" class="scroll-bottom-btn" on:click={scrollToBottom} aria-label="Scroll to latest messages">
      [ ↓ ]
    </button>
  {/if}
  </div>

  <div class="chat-input-area">
    <textarea
      bind:this={textareaEl}
      bind:value={inputText}
      on:keydown={handleKeydown}
      on:input={onTextInput}
      placeholder={canSend ? $t.type_message : $t.send_disabled_no_room}
      rows="1"
      disabled={!canSend}
    ></textarea>
    <button class="send-btn" on:click={sendMessage} disabled={!canSend || !inputText.trim()}>{$t.send}</button>
  </div>
</div>

<style>
  .chat-view {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .chat-header {
    /* height/padding/border from .panel-header */
  }
  .back-btn {
    width: calc(28px * var(--ui-scale));
    height: calc(28px * var(--ui-scale));
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-secondary);
    cursor: pointer;
    font-family: var(--font-mono);
    flex-shrink: 0;
    transition: border-color 0.12s ease, color 0.12s ease, background 0.12s ease;
  }
  .back-btn:hover {
    color: var(--text-bright);
    border-color: var(--border-hover);
    background: var(--bg-raised);
  }
  .chat-title {
    min-width: 0;
  }
  .chat-body {
    flex: 1;
    min-height: 0;
    position: relative;
    display: flex;
    flex-direction: column;
  }
  .chat-messages {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    min-height: 0;
  }
  .scroll-bottom-btn {
    position: absolute;
    right: 16px;
    bottom: 12px;
    padding: 4px 10px;
    background: var(--bg-raised);
    border: 1px solid var(--border-light);
    color: var(--text-bright);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    box-shadow: var(--shadow-menu);
    transition: border-color 0.12s ease, background 0.12s ease;
  }
  .scroll-bottom-btn:hover {
    border-color: var(--border-hover);
    background: var(--bg-hover);
  }
  .empty-chat {
    text-align: center;
    padding: 40px 16px;
    color: var(--text-muted);
  }
  .empty-chat-label { color: var(--text-secondary); margin: 8px 0 4px; }
  .empty-chat-desc { font-size: var(--font-size-xs); }
  .date-sep {
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--text-dim);
    margin: 12px 0;
  }
  .system-line {
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    margin: 8px 0;
  }
  .msg {
    margin-bottom: 10px;
    max-width: 80%;
  }
  .msg.self { margin-left: auto; text-align: right; }
  .msg-meta {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    margin-bottom: 3px;
  }
  .msg-time {
    color: var(--text-dim);
  }
  .msg-body {
    display: inline-block;
    max-width: 100%;
    padding: 8px 10px;
    background: var(--input-bg);
    border: 1px solid var(--border);
    color: var(--text-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
    text-align: left;
  }
  .msg.self .msg-body {
    background: var(--bg-active);
    border-color: var(--border-hover);
    color: var(--text-bright);
  }
  .retry-btn {
    margin-left: 6px;
    background: transparent;
    border: none;
    color: var(--error);
    cursor: pointer;
    font-size: var(--font-size-xs);
  }
  .chat-input-area {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid var(--border);
    background: var(--bg-surface);
  }
  textarea {
    flex: 1;
    resize: none;
    background: var(--input-bg);
    border: 1px solid var(--border-light);
    color: var(--text-bright);
    padding: 8px 10px;
    font-family: var(--font-mono);
    font-size: var(--font-size);
    min-height: calc(36px * var(--ui-scale));
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  textarea::placeholder { color: var(--text-muted); }
  textarea:focus {
    outline: none;
    border-color: var(--text-bright);
    background: var(--input-bg-focus);
  }
  textarea:disabled { opacity: 0.5; }
  .send-btn {
    background: var(--accent);
    color: var(--accent-ink);
    border: none;
    min-height: calc(36px * var(--ui-scale));
    padding: 0 16px;
    cursor: pointer;
    font-family: var(--font-mono);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    transition: background 0.12s ease, opacity 0.12s ease;
  }
  .send-btn:hover:not(:disabled) { background: var(--accent-hover); }
  .send-btn:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
