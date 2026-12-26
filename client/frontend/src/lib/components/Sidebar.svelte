<script>
  import { onMount, onDestroy, tick } from 'svelte'
  import { status, view, addNotification, peers, pendingJoin, clearDurableError } from '../stores/app.js'
  import { t, fmt } from '../locales/index.js'
  import ConfirmDialog from './ConfirmDialog.svelte'

  let savedRooms = []
  let showCreate = false
  let showJoin = false
  let roomName = ''
  let roomPass = ''
  let joinName = ''
  let joinPass = ''
  let createError = ''
  let joinError = ''
  let createNameErr = ''
  let joinNameErr = ''
  let serverAddr = ''
  let nickname = ''
  let joining = ''
  let prevView = 'network'
  let menuOpen = null
  let menuPos = { top: 0, left: 0 }
  let menuEl = null
  let menuTriggerEl = null
  let createDialog
  let joinDialog
  let confirmRequest = null

  $: activeMenuRoom = menuOpen ? savedRooms.find(r => r.name === menuOpen) : null

  $: if ($pendingJoin) {
    joinName = $pendingJoin
    joinPass = ''
    joinError = ''
    joinNameErr = ''
    pendingJoin.set('')
    showJoin = true
    tick().then(() => document.getElementById('join-pass')?.focus())
  }

  onMount(async () => {
    savedRooms = await window.go.main.App.GetSavedRooms()
    const cfg = await window.go.main.App.LoadConfig()
    if (cfg.serverAddr) serverAddr = cfg.serverAddr
    if (cfg.nickname) nickname = cfg.nickname
    window.addEventListener('keydown', onGlobalKey)
    window.addEventListener('click', onGlobalClick)
    window.addEventListener('resize', onGlobalClick)
  })

  onDestroy(() => {
    window.removeEventListener('keydown', onGlobalKey)
    window.removeEventListener('click', onGlobalClick)
    window.removeEventListener('resize', onGlobalClick)
  })

  function closeMenu(restoreFocus = false) {
    menuOpen = null
    if (restoreFocus && menuTriggerEl) {
      const btn = menuTriggerEl
      menuTriggerEl = null
      tick().then(() => btn.focus())
    } else {
      menuTriggerEl = null
    }
  }

  function onGlobalKey(e) {
    if (e.key === 'Escape') {
      if (menuOpen) { closeMenu(true); return }
      if (showCreate) { closeCreate(); return }
      if (showJoin) { closeJoin(); return }
    }
  }

  function onGlobalClick() {
    if (menuOpen) closeMenu(false)
  }

  async function loadSavedRooms() {
    savedRooms = await window.go.main.App.GetSavedRooms()
  }

  function openCreate() {
    createError = ''
    createNameErr = ''
    showCreate = true
    clearDurableError()
    tick().then(() => document.getElementById('create-name')?.focus())
  }

  function closeCreate() {
    showCreate = false
    createError = ''
    createNameErr = ''
  }

  function openJoin() {
    joinError = ''
    joinNameErr = ''
    showJoin = true
    clearDurableError()
    tick().then(() => document.getElementById('join-name')?.focus())
  }

  function closeJoin() {
    showJoin = false
    joinError = ''
    joinNameErr = ''
  }

  async function createRoom() {
    createNameErr = ''
    createError = ''
    if (!roomName.trim()) {
      createNameErr = $t.field_required
      return
    }
    try {
      await window.go.main.App.CreateRoom(roomName, roomPass)
      addNotification(fmt($t.notif_created, { name: roomName }))
      $view = 'network'
      closeCreate()
      roomName = ''
      roomPass = ''
      await loadSavedRooms()
    } catch (e) {
      createError = fmt($t.error_create, { err: e })
      addNotification(createError, 'error')
    }
  }

  async function joinRoom(name, password) {
    joinNameErr = ''
    joinError = ''
    const n = name || joinName
    const p = password !== undefined ? password : joinPass
    if (!n.trim()) {
      joinNameErr = $t.field_required
      return
    }
    try {
      await window.go.main.App.JoinRoom(n, p)
      addNotification(fmt($t.notif_joined, { name: n }))
      $view = 'network'
      closeJoin()
      joinName = ''
      joinPass = ''
      await loadSavedRooms()
    } catch (e) {
      joinError = fmt($t.error_join, { err: e })
      addNotification(joinError, 'error')
      if (!showJoin) {
        joinName = n
        joinPass = ''
        showJoin = true
      }
    }
  }

  function requestConfirm(message, action, danger = false) {
    confirmRequest = { message, action, danger }
  }

  function resolveConfirm() {
    const action = confirmRequest?.action
    confirmRequest = null
    action?.()
  }

  function leaveRoom() {
    requestConfirm($t.confirm_leave, executeLeaveRoom)
  }

  async function executeLeaveRoom() {
    try {
      await window.go.main.App.LeaveRoom()
      addNotification($t.notif_left)
      await loadSavedRooms()
    } catch (e) {
      addNotification(fmt($t.error_leave, { err: e }), 'error')
    }
  }

  function removeSaved(name) {
    const active = $status.room === name
    if (active) {
      requestConfirm($t.confirm_leave_remove, () => removeSavedNow(name), true)
    } else {
      requestConfirm(fmt($t.confirm_remove, { name }), () => removeSavedNow(name))
    }
  }

  async function removeSavedNow(name) {
    const active = $status.room === name
    try {
      if (active) await window.go.main.App.LeaveRoom()
      await window.go.main.App.RemoveSavedRoom(name)
      addNotification(fmt($t.notif_removed, { name }))
      await loadSavedRooms()
    } catch (e) {
      addNotification(fmt($t.error_remove, { err: e }), 'error')
    }
  }

  function deleteNetwork(name) {
    requestConfirm(fmt($t.confirm_delete, { name }), () => deleteNetworkNow(name), true)
  }

  async function deleteNetworkNow(name) {
    try {
      await window.go.main.App.DeleteRoom(name)
      await window.go.main.App.RemoveSavedRoom(name)
      addNotification(fmt($t.notif_deleted, { name }))
      await loadSavedRooms()
    } catch (e) {
      addNotification(String(e), 'error')
    }
  }

  async function copyInvite(room) {
    try {
      const invite = await window.go.main.App.FormatInvite(room.name, room.password || '')
      await window.go.main.App.CopyText(invite)
      const parts = String(invite).split('|')
      const hasPass = parts.length >= 3 && parts[2] !== ''
      if (room.locked && !hasPass) {
        addNotification($t.invite_no_password, 'info')
      } else {
        addNotification($t.invite_copied)
      }
    } catch (e) {
      addNotification(String(e), 'error')
    }
  }

  async function refreshConfig() {
    try {
      const cfg = await window.go.main.App.LoadConfig()
      if (cfg.serverAddr) serverAddr = cfg.serverAddr
      if (cfg.nickname) nickname = cfg.nickname
    } catch (_) {}
  }

  async function switchRoom(name, password, server) {
    if (joining) return
    const room = savedRooms.find(item => item.name === name)
    if (room?.locked && !password) {
      joinName = name
      joinPass = ''
      joinError = ''
      joinNameErr = ''
      showJoin = true
      await tick()
      document.getElementById('join-pass')?.focus()
      return
    }
    joining = name
    menuOpen = null
    try {
      await refreshConfig()
      const addr = server || serverAddr
      if (!$status.connected) {
        if (!addr || !nickname) {
          addNotification($t.notif_need_config, 'error')
          $view = 'connect'
          return
        }
        const s = await window.go.main.App.Connect(addr, nickname)
        status.set(s)
        await loadSavedRooms()
      }
      await window.go.main.App.JoinRoom(name, password || '')
      $view = 'network'
      await loadSavedRooms()
    } catch (e) {
      const msg = fmt($t.error_join, { err: e })
      addNotification(msg, 'error')
      joinName = name
      joinPass = ''
      joinError = msg
      showJoin = true
    } finally {
      joining = ''
    }
  }

  function onRowKey(e, room) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      switchRoom(room.name, room.password, room.server)
    }
  }

  function toggleMenu(e, name) {
    e.stopPropagation()
    if (menuOpen === name) {
      closeMenu(true)
      return
    }
    const trigger = e.currentTarget
    const rect = trigger.getBoundingClientRect()
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1
    const isActive = $status.room === name
    const itemCount = 2 + (isActive ? 1 : 0) + (isActive && $status.isOwner ? 1 : 0)
    const menuWidth = Math.round(176 * scale)
    const itemHeight = Math.round(38 * scale)
    const estHeight = itemCount * itemHeight + 4
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
    const openAbove = rect.bottom + estHeight > window.innerHeight - 12 && rect.top > estHeight
    const top = openAbove
      ? Math.max(8, rect.top - estHeight - 4)
      : Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - estHeight - 8))
    menuPos = { top, left }
    menuTriggerEl = trigger
    menuOpen = name
    tick().then(() => {
      menuEl?.querySelector('[role="menuitem"]')?.focus()
    })
  }

  function onMenuKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeMenu(true)
      return
    }
    if (!menuEl) return
    const items = [...menuEl.querySelectorAll('[role="menuitem"]')]
    if (!items.length) return
    const idx = items.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(idx + 1 + items.length) % items.length].focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(idx - 1 + items.length) % items.length].focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0].focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1].focus()
    } else if (e.key === 'Tab') {
      closeMenu(false)
    }
  }

  function menuAction(e, fn) {
    e.stopPropagation()
    closeMenu(false)
    fn()
  }

  function onModalKeydown(e, action, dialog) {
    if (e.key === 'Enter') {
      e.preventDefault()
      action()
      return
    }
    if (e.key === 'Tab' && dialog) {
      const focusable = [...dialog.querySelectorAll('input, button:not(:disabled)')]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }
</script>

<aside class="sidebar" aria-label={$t.networks}>
  <div class="sidebar-header panel-header">
    <h2>{$t.networks}</h2>
    <div class="sidebar-meta">
      {fmt($t.network_count, { n: savedRooms.length })}
    </div>
  </div>

  <div class="sidebar-actions">
    <button class="btn" on:click={openCreate} disabled={!$status.connected}>
      {$t.create_network}
    </button>
    <button class="btn" on:click={openJoin} disabled={!$status.connected}>
      {$t.join_network}
    </button>
  </div>

  <div class="network-list" role="list" on:scroll={() => { if (menuOpen) menuOpen = null }}>
    {#each savedRooms as room (room.name)}
      <div
        class="network-item"
        class:active={$status.room === room.name}
        class:disabled={!$status.connected && !joining}
        role="button"
        tabindex="0"
        aria-current={$status.room === room.name ? 'true' : undefined}
        aria-label={room.locked ? `${room.name} — ${$t.locked}` : room.name}
        on:click={() => switchRoom(room.name, room.password, room.server)}
        on:keydown={(e) => onRowKey(e, room)}
      >
        <div class="network-indicator" class:active-dot={$status.room === room.name} aria-hidden="true"></div>
        <div class="network-info">
          <div class="network-name">
            <span class="network-name-text">{room.name}</span>
            {#if room.locked}<span class="locked-label">{$t.locked}</span>{/if}
          </div>
          <div class="network-meta">
            {#if joining === room.name}
              {$t.connecting}
            {:else if $status.room === room.name}
              {fmt($t.peer_count, { n: $status.peerCount })}
            {:else if !$status.connected}
              {$t.offline_click}
            {:else}
              {$t.saved}
            {/if}
          </div>
        </div>
        <div class="row-actions">
          <button
            type="button"
            class="menu-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen === room.name}
            aria-label={$t.more_actions}
            title={$t.more_actions}
            on:click={(e) => toggleMenu(e, room.name)}
          >⋯</button>
        </div>
      </div>
    {:else}
      <div class="empty-state">
        <div>{$t.no_networks}</div>
        <div class="empty-desc">{$t.no_networks_desc}</div>
      </div>
    {/each}
  </div>

  <div class="sidebar-footer">
    <button
      class="btn settings-btn"
      class:active={$view === 'settings'}
      aria-pressed={$view === 'settings'}
      on:click={() => {
        if ($view === 'settings') {
          $view = prevView
        } else {
          prevView = $view
          $view = 'settings'
        }
      }}
    >
      {$t.settings}
    </button>
  </div>

  {#if activeMenuRoom}
    <div
      class="overflow-menu"
      style="top: {menuPos.top}px; left: {menuPos.left}px;"
      role="menu"
      tabindex="-1"
      bind:this={menuEl}
      on:click|stopPropagation
      on:keydown|stopPropagation={onMenuKeydown}
    >
      <button type="button" role="menuitem" class="menu-item" on:click={(e) => menuAction(e, () => copyInvite(activeMenuRoom))}>
        {$t.copy_invite}
      </button>
      {#if $status.room === activeMenuRoom.name}
        <button type="button" role="menuitem" class="menu-item" on:click={(e) => menuAction(e, leaveRoom)}>
          {$t.leave}
        </button>
      {/if}
      <button type="button" role="menuitem" class="menu-item danger" on:click={(e) => menuAction(e, () => removeSaved(activeMenuRoom.name))}>
        {$t.remove}
      </button>
      {#if $status.room === activeMenuRoom.name && $status.isOwner}
        <button type="button" role="menuitem" class="menu-item danger" on:click={(e) => menuAction(e, () => deleteNetwork(activeMenuRoom.name))}>
          {$t.delete_room}
        </button>
      {/if}
    </div>
  {/if}

  {#if showCreate}
    <div
      class="modal-overlay"
      role="presentation"
      on:click={closeCreate}
      on:keydown={(e) => e.key === 'Escape' && closeCreate()}
    >
      <!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        bind:this={createDialog}
        on:click|stopPropagation
        on:keydown={(e) => onModalKeydown(e, createRoom, createDialog)}
      >
        <h3 id="create-title">{$t.create_network}</h3>
        <label class="sr-only" for="create-name">{$t.network_name}</label>
        <input
          id="create-name"
          type="text"
          placeholder={$t.network_name}
          bind:value={roomName}
          class:invalid={createNameErr}
          aria-invalid={!!createNameErr}
        />
        {#if createNameErr}
          <span class="field-error" role="alert">{createNameErr}</span>
        {/if}
        <label class="sr-only" for="create-pass">{$t.password_opt}</label>
        <input id="create-pass" type="password" placeholder={$t.password_opt} bind:value={roomPass} />
        {#if createError}
          <div class="modal-error" role="alert">{createError}</div>
        {/if}
        <div class="modal-actions">
          <button class="btn" on:click={closeCreate}>{$t.cancel}</button>
          <button class="btn primary" on:click={createRoom}>{$t.create}</button>
        </div>
      </div>
    </div>
  {/if}

  {#if showJoin}
    <div
      class="modal-overlay"
      role="presentation"
      on:click={closeJoin}
      on:keydown={(e) => e.key === 'Escape' && closeJoin()}
    >
      <!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-title"
        bind:this={joinDialog}
        on:click|stopPropagation
        on:keydown={(e) => onModalKeydown(e, () => joinRoom(), joinDialog)}
      >
        <h3 id="join-title">{$t.join_network}</h3>
        <label class="sr-only" for="join-name">{$t.network_name}</label>
        <input
          id="join-name"
          type="text"
          placeholder={$t.network_name}
          bind:value={joinName}
          class:invalid={joinNameErr}
          aria-invalid={!!joinNameErr}
        />
        {#if joinNameErr}
          <span class="field-error" role="alert">{joinNameErr}</span>
        {/if}
        <label class="sr-only" for="join-pass">{$t.password_opt}</label>
        <input id="join-pass" type="password" placeholder={$t.password_opt} bind:value={joinPass} />
        {#if joinError}
          <div class="modal-error" role="alert">{joinError}</div>
        {/if}
        <div class="modal-actions">
          <button class="btn" on:click={closeJoin}>{$t.cancel}</button>
          <button class="btn primary" on:click={() => joinRoom()}>{$t.join}</button>
        </div>
      </div>
    </div>
  {/if}
</aside>

<style>
  .sidebar {
    width: 100%;
    height: 100%;
    background: var(--bg-surface);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
  }
  .sidebar-header {
    /* height/padding/border from .panel-header */
    justify-content: space-between;
  }
  .sidebar-header h2 {
    color: var(--text-secondary);
    flex: 0 1 auto;
    min-width: 0;
  }
  .sidebar-meta {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    line-height: 1;
    margin: 0;
    flex-shrink: 0;
  }
  .sidebar-actions {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    border-bottom: 1px solid var(--border);
  }
  .sidebar-actions .btn {
    min-height: 36px;
    padding: 8px 10px;
  }
  .network-list {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 4px 0;
  }
  .network-item {
    display: flex;
    align-items: center;
    padding: 10px 12px 10px 14px;
    min-height: 44px;
    cursor: pointer;
    gap: 8px;
    border-bottom: 1px solid var(--border-deep);
    transition: background 0.12s ease, opacity 0.12s ease;
    position: relative;
  }
  .network-item::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 2px;
    background: transparent;
  }
  .network-item:hover, .network-item:focus-visible {
    background: var(--bg-hover);
  }
  .network-item.active {
    background: var(--bg-active);
  }
  .network-item.active::before {
    background: var(--accent);
  }
  .network-item.disabled {
    opacity: 0.55;
  }
  .network-indicator {
    width: 6px;
    height: 6px;
    background: var(--text-muted);
    flex-shrink: 0;
  }
  .network-indicator.active-dot {
    background: var(--accent);
  }
  .network-info {
    flex: 1;
    min-width: 0;
  }
  .network-name {
    display: flex;
    align-items: baseline;
    gap: 4px;
    font-size: var(--font-size);
    color: var(--text-bright);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .network-name-text {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .locked-label {
    flex-shrink: 0;
    margin-left: 6px;
    color: var(--warning);
    font-size: var(--font-size-xs);
    letter-spacing: 0.06em;
  }
  .network-meta {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    line-height: 1.4;
  }
  .row-actions {
    position: relative;
    flex-shrink: 0;
  }
  .menu-btn {
    background: none;
    border: 1px solid transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-family: var(--font-mono);
    font-size: 16px;
    line-height: 1;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .menu-btn:hover, .menu-btn[aria-expanded="true"] {
    color: var(--text-bright);
    border-color: var(--border);
    background: var(--bg-raised);
  }
  .overflow-menu {
    position: fixed;
    z-index: var(--z-menu);
    min-width: calc(176px * var(--ui-scale));
    background: var(--bg-raised);
    border: 1px solid var(--border-light);
    display: flex;
    flex-direction: column;
    box-shadow: var(--shadow-menu);
  }
  .menu-item {
    background: none;
    border: none;
    text-align: left;
    padding: calc(9px * var(--ui-scale)) 12px;
    min-height: calc(36px * var(--ui-scale));
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    cursor: pointer;
  }
  .menu-item:hover { background: var(--bg-hover); color: var(--text-bright); }
  .menu-item.danger { color: var(--error); }
  .menu-item.danger:hover { background: var(--error-surface); }
  .empty-desc {
    margin-top: 6px;
    font-size: var(--font-size-xs);
    color: var(--text-dim);
  }
  .empty-state {
    padding: 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }
  .sidebar-footer {
    padding: 8px;
    border-top: 1px solid var(--border);
  }
  .settings-btn {
    width: 100%;
    min-height: 36px;
  }
  .settings-btn.active {
    background: var(--bg-active);
    border-color: var(--border-hover);
    color: var(--text-bright);
  }
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: var(--overlay-bg);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: var(--z-modal);
    animation: fadeIn 0.12s ease-out;
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  .modal {
    background: var(--bg-surface);
    border: 1px solid var(--border-light);
    box-shadow: var(--shadow-modal);
    padding: 20px;
    width: min(calc(340px * var(--ui-scale)), calc(100vw - 32px));
    max-height: 80vh;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .modal h3 {
    font-size: var(--font-size);
    color: var(--text-bright);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .modal input {
    padding: 10px 10px;
    min-height: 40px;
    border: 1px solid var(--border-light);
    background: var(--input-bg);
    color: var(--text-bright);
    font-size: var(--font-size);
    font-family: var(--font-mono);
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  .modal input::placeholder {
    color: var(--text-muted);
  }
  .modal input:focus {
    outline: none;
    border-color: var(--text-bright);
    background: var(--input-bg-focus);
  }
  .modal input.invalid {
    border-color: var(--error);
  }
  .field-error, .modal-error {
    font-size: var(--font-size-xs);
    color: var(--error);
  }
  .modal-error {
    padding: 8px;
    border: 1px solid var(--error);
    background: var(--error-surface);
  }
  .modal-actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }
  .modal-actions .btn { min-height: 36px; padding: 8px 12px; }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
</style>

{#if confirmRequest}
  <ConfirmDialog
    open={true}
    message={confirmRequest.message}
    danger={confirmRequest.danger}
    on:cancel={() => (confirmRequest = null)}
    on:confirm={resolveConfirm}
  />
{/if}
