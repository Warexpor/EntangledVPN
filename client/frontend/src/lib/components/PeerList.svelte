<script>
  import { status, peers, view, chatTarget, settings, unread, markThreadRead, addNotification } from '../stores/app.js'
  import { t, fmt } from '../locales/index.js'

  let pinging = {}

  $: sortedPeers = [...$peers].sort((a, b) => (a.nickname || '').localeCompare(b.nickname || ''))
  $: roomUnread = $unread['room:' + ($status.room || 'network')] || 0

  function openPeerChat(peer) {
    if (!peer.connected) {
      addNotification($t.chat_peer_offline, 'error')
      return
    }
    chatTarget.set({ id: peer.id, nickname: peer.nickname || peer.id })
    markThreadRead('peer:' + peer.id)
    view.set('chat')
  }

  function openRoomChat() {
    chatTarget.set(null)
    markThreadRead('room:' + ($status.room || 'network'))
    view.set('chat')
  }

  async function copyIP(ip) {
    if (!ip) return
    try {
      await window.go.main.App.CopyText(ip)
      addNotification($t.copied)
    } catch (_) {}
  }

  async function pingPeer(peer) {
    if (!peer?.id || !peer.connected || pinging[peer.id]) return
    pinging = { ...pinging, [peer.id]: true }
    try {
      await window.go.main.App.PingPeer(peer.id)
      addNotification(fmt($t.ping_sent, { name: peer.nickname || peer.id }))
    } catch (e) {
      addNotification(fmt($t.error_ping, { err: e }), 'error')
    } finally {
      setTimeout(() => {
        const next = { ...pinging }
        delete next[peer.id]
        pinging = next
      }, 800)
    }
  }

  function peerUnread(id) {
    return $unread['peer:' + id] || 0
  }

  function pathLabel(path) {
    if (path === 'p2p') return $t.path_p2p
    if (path === 'relay') return $t.path_relay
    if (path === 'ws') return $t.path_ws
    return $t.path_unknown
  }

  function pathTip(path) {
    if (path === 'p2p') return $t.path_p2p_tip
    if (path === 'relay') return $t.path_relay_tip
    if (path === 'ws') return $t.path_ws_tip
    return ''
  }

  function onIpKey(e, ip) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      copyIP(ip)
    }
  }
</script>

<div class="peer-view">
  <div class="peer-header panel-header">
    <div class="peer-header-lead">
      <h2>{$status.room || $t.network}</h2>
      <button class="ip-badge" on:click={() => copyIP($status.virtualIP)} title={$t.virtual_ip} aria-label={$t.copy_virtual_ip}>
        {$status.virtualIP || $t.na}
      </button>
    </div>
    {#if $status.room}
      <button class="room-chat-btn" on:click={openRoomChat} title={$t.room_chat}>
        [ {$t.chat} ]
        {#if roomUnread > 0}<span class="badge">{roomUnread}</span>{/if}
      </button>
    {/if}
  </div>

  <div class="peer-table" role="table" aria-label={$t.networks}>
    <div class="table-row table-header-row" role="row">
      <span class="col-status" role="columnheader">{$t.col_status}</span>
      <span class="col-name" role="columnheader">{$t.col_nickname}</span>
      <span class="col-ip" role="columnheader">{$t.col_ip}</span>
      <span class="col-ping" role="columnheader">{$t.col_ping}</span>
      <span class="col-path" role="columnheader">{$t.col_path}</span>
      <span class="col-action" role="columnheader"></span>
    </div>

    <div class="table-row self-row" role="row">
      <span class="col-status status-cell" role="cell">
        <span class="sq sq-online" aria-hidden="true"></span>
        <span class="status-text">{$t.status_online}</span>
      </span>
      <span class="col-name" role="cell">
        <span class="nickname">{$settings.nickname || $t.you}</span>
        <span class="self-tag">{$t.me}</span>
      </span>
      <span
        class="col-ip clickable"
        role="button"
        tabindex="0"
        on:click={() => copyIP($status.virtualIP)}
        on:keydown={(e) => onIpKey(e, $status.virtualIP)}
      >{$status.virtualIP || $t.na}</span>
      <span class="col-ping" role="cell">-</span>
      <span class="col-path" role="cell">-</span>
      <span class="col-action" role="cell"></span>
    </div>

    {#each sortedPeers as peer (peer.id)}
      <div class="table-row" role="row">
        <span class="col-status status-cell" role="cell">
          <span class="sq {peer.connected ? 'sq-online' : 'sq-offline'}" aria-hidden="true"></span>
          <span class="status-text">{peer.connected ? $t.status_online : $t.status_offline}</span>
        </span>
        <span class="col-name" role="cell">
          <span class="nickname">{peer.nickname || peer.id}</span>
          {#if peerUnread(peer.id) > 0}<span class="badge">{peerUnread(peer.id)}</span>{/if}
        </span>
        <span
          class="col-ip clickable"
          role="button"
          tabindex="0"
          on:click={() => copyIP(peer.virtualIP)}
          on:keydown={(e) => onIpKey(e, peer.virtualIP)}
        >{peer.virtualIP || $t.na}</span>
        <span class="col-ping" role="cell" class:probing={peer.connected && (peer.ping < 0 || pinging[peer.id])}>
          {#if !peer.connected}
            -
          {:else if peer.ping >= 0 && !pinging[peer.id]}
            {peer.ping}ms
          {:else}
            ...
          {/if}
        </span>
        <span
          class="col-path"
          role="cell"
          title={pathTip(peer.path)}
        >{peer.path ? pathLabel(peer.path) : $t.path_unknown}</span>
        <span class="col-action" role="cell">
          <button
            class="row-btn"
            on:click={() => pingPeer(peer)}
            disabled={!peer.connected || !!pinging[peer.id]}
            title={$t.ping_peer}
            aria-label={$t.ping_peer}
          >[~]</button>
          <button
            class="row-btn"
            on:click={() => openPeerChat(peer)}
            title="{$t.chat} {peer.nickname || peer.id}"
            aria-label="{$t.chat} {peer.nickname || peer.id}"
          >[&gt;]</button>
        </span>
      </div>
    {:else}
      <div class="empty-peers">
        <div class="empty-icon">[ . . . ]</div>
        <div class="empty-label">{$t.no_peers}</div>
        <div class="empty-desc">{$t.no_peers_desc}</div>
      </div>
    {/each}
  </div>
</div>

<style>
  .peer-view {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .peer-header {
    /* height/padding/border from .panel-header */
    flex-wrap: nowrap;
    gap: 12px;
  }
  .peer-header-lead {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
  }
  .peer-header h2 {
    /* title chrome from .panel-header h2 */
    flex: 0 1 auto;
    min-width: 0;
  }
  .ip-badge {
    box-sizing: border-box;
    flex-shrink: 0;
    padding: 3px 9px;
    min-height: calc(24px * var(--ui-scale));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-raised);
    font-size: var(--font-size-xs);
    font-family: var(--font-mono);
    color: var(--text-secondary);
    border: 1px solid var(--border);
    cursor: pointer;
    line-height: 1.1;
    transition: border-color 0.12s ease, color 0.12s ease;
  }
  .ip-badge:hover { border-color: var(--border-hover); color: var(--text-bright); }
  .room-chat-btn {
    box-sizing: border-box;
    flex-shrink: 0;
    margin-left: 0;
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    padding: 3px 10px;
    min-height: calc(24px * var(--ui-scale));
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    position: relative;
    line-height: 1.1;
    transition: border-color 0.12s ease, color 0.12s ease, background 0.12s ease;
  }
  .room-chat-btn:hover { color: var(--text-bright); border-color: var(--border-hover); background: var(--bg-raised); }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: calc(16px * var(--ui-scale));
    padding: 1px 4px;
    margin-left: 5px;
    background: var(--accent);
    color: var(--accent-ink);
    font-size: var(--font-size-xs);
    line-height: 1.2;
    text-align: center;
  }
  .peer-table {
    flex: 1;
    overflow: auto;
    min-height: 0;
    min-width: 0;
    --peer-cols: calc(96px * var(--ui-scale)) minmax(calc(110px * var(--ui-scale)), 1.4fr) calc(124px * var(--ui-scale)) calc(68px * var(--ui-scale)) calc(86px * var(--ui-scale)) calc(74px * var(--ui-scale));
  }
  .table-row {
    display: grid;
    grid-template-columns: var(--peer-cols);
    gap: 8px;
    align-items: center;
    padding: 0 16px;
    min-height: calc(40px * var(--ui-scale));
    border-bottom: 1px solid var(--border-deep);
    font-size: var(--font-size-sm);
    transition: background 0.1s ease;
  }
  .table-row:not(.table-header-row):not(.self-row):hover {
    background: var(--bg-hover);
  }
  .table-row > * {
    min-width: 0;
  }
  .table-header-row {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg-primary);
    color: var(--text-muted);
    text-transform: uppercase;
    font-size: var(--font-size-xs);
    letter-spacing: 0.4px;
    min-height: calc(34px * var(--ui-scale));
  }
  .self-row {
    background: var(--bg-surface);
    box-shadow: inset 2px 0 0 var(--border-hover);
  }
  .col-name {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
  }
  .nickname { color: var(--text-bright); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .self-tag {
    flex-shrink: 0;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }
  .col-ip, .col-ping, .col-path {
    font-family: var(--font-mono);
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .col-ping.probing { color: var(--text-bright); }
  .clickable { cursor: pointer; }
  .clickable:hover { color: var(--text-bright); }
  .col-status, .status-cell {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .status-text {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    line-height: 1;
  }
  .sq {
    width: 8px;
    height: 8px;
    display: inline-block;
    flex-shrink: 0;
  }
  .sq-online { background: var(--success); }
  .sq-offline { background: var(--text-dim); }
  .col-action {
    display: flex;
    gap: 2px;
    justify-content: flex-end;
  }
  .row-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-family: var(--font-mono);
    min-width: calc(30px * var(--ui-scale));
    min-height: calc(30px * var(--ui-scale));
    padding: 0 4px;
    transition: color 0.12s ease, border-color 0.12s ease, background 0.12s ease;
  }
  .row-btn:hover:not(:disabled) {
    color: var(--text-bright);
    border-color: var(--border-light);
    background: var(--bg-raised);
  }
  .row-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
  .empty-peers {
    padding: 48px 24px;
    text-align: center;
    color: var(--text-muted);
  }
  .empty-label {
    color: var(--text-secondary);
    margin: 8px 0 4px;
  }
  .empty-desc { font-size: var(--font-size-xs); }
  @media (max-width: 860px) {
    .peer-table { --peer-cols: calc(88px * var(--ui-scale)) minmax(calc(90px * var(--ui-scale)), 1.4fr) calc(114px * var(--ui-scale)) calc(58px * var(--ui-scale)) calc(70px * var(--ui-scale)); }
    .table-row { padding-left: 12px; padding-right: 12px; gap: 6px; }
    .col-path { display: none; }
  }
  @media (max-width: 560px) {
    .peer-table { --peer-cols: 16px minmax(0, 1fr) calc(96px * var(--ui-scale)) calc(48px * var(--ui-scale)) calc(64px * var(--ui-scale)); }
    .status-text { display: none; }
    .table-header-row .col-status { visibility: hidden; }
  }
</style>
