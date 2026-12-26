<script>
  import { onMount, onDestroy } from 'svelte'
  import { settings, addNotification } from '../stores/app.js'
  import { t, setLang, currentLang, fmt } from '../locales/index.js'
  import ConfirmDialog from './ConfirmDialog.svelte'

  let cfg = { ...$settings }
  let version = '1.0.0'
  let needsReconnect = false
  let updateBusy = false
  let updateStatus = '' // '', 'checking', 'latest', 'available', 'downloading', 'error'
  let updateLatest = ''
  let updateError = ''
  let confirmRequest = null
  let settingsSaveSerial = Promise.resolve()

  async function checkForUpdate() {
    updateBusy = true
    updateStatus = 'checking'
    updateError = ''
    updateLatest = ''
    try {
      const info = await window.go.main.App.CheckForUpdate()
      if (info?.available) {
        updateStatus = 'available'
        updateLatest = info.latest || ''
      } else {
        updateStatus = 'latest'
      }
    } catch (e) {
      updateStatus = 'error'
      updateError = String(e)
      addNotification($t.error_update_check + e, 'error')
    } finally {
      updateBusy = false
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

  function applyUpdate() {
    requestConfirm($t.confirm_update, executeApplyUpdate, true)
  }

  async function executeApplyUpdate() {
    updateBusy = true
    updateStatus = 'downloading'
    updateError = ''
    try {
      await window.go.main.App.ApplyUpdate()
      addNotification($t.notif_updating, 'info')
    } catch (e) {
      updateStatus = 'error'
      updateError = String(e)
      updateBusy = false
      addNotification($t.error_update + e, 'error')
    }
  }

  async function save() {
    $settings = { ...cfg }
    try {
      needsReconnect = !!(await window.go.main.App.SaveSettings(cfg))
      if (cfg.lang) setLang(cfg.lang)
      addNotification($t.notif_settings_saved, 'info')
      if (needsReconnect) {
        addNotification($t.notif_reconnect_required, 'info')
      }
    } catch (e) {
      addNotification($t.error_save + e, 'error')
    }
  }

  function resetDefaults() {
    requestConfirm($t.confirm_reset, executeResetDefaults, true)
  }

  async function executeResetDefaults() {
    try {
      cfg = await window.go.main.App.ResetSettings()
      $settings = { ...cfg }
      needsReconnect = false
      if (cfg.lang) setLang(cfg.lang)
      addNotification($t.notif_settings_saved, 'info')
    } catch (e) {
      addNotification($t.error_save + e, 'error')
    }
  }

  function onScaleInput(e) {
    const n = Math.min(150, Math.max(75, Number(e.target.value) || 100))
    cfg.uiScale = n
    document.documentElement.style.setProperty('--ui-scale', String(n / 100))
  }

  function onScaleChange() {
    const n = Math.min(150, Math.max(75, Number(cfg.uiScale) || 100))
    const previousScale = $settings.uiScale
    const nextSettings = { ...$settings, uiScale: n }
    $settings = nextSettings

    settingsSaveSerial = settingsSaveSerial.then(async () => {
      try {
        await window.go.main.App.SaveSettings(nextSettings)
      } catch (e) {
        if ($settings.uiScale === n) {
          $settings = { ...$settings, uiScale: previousScale }
        }
        if (cfg.uiScale === n) {
          cfg = { ...cfg, uiScale: previousScale }
        }
        addNotification($t.error_save + e, 'error')
      }
    })
  }

  function handleLangChange(e) {
    cfg.lang = e.target.value
    setLang(e.target.value)
  }

  async function openLogFolder() {
    try {
      await window.go.main.App.OpenLogFolder()
    } catch (e) {
      addNotification($t.error_open_logs + e, 'error')
    }
  }

  function onThemeChange() {
    const previousTheme = $settings.theme
    const nextSettings = { ...$settings, theme: cfg.theme }
    $settings = nextSettings

    settingsSaveSerial = settingsSaveSerial.then(async () => {
      try {
        await window.go.main.App.SaveSettings(nextSettings)
      } catch (e) {
        if ($settings.theme === nextSettings.theme) {
          $settings = { ...$settings, theme: previousTheme }
        }
        if (cfg.theme === nextSettings.theme) {
          cfg = { ...cfg, theme: previousTheme }
        }
        addNotification($t.error_save + e, 'error')
      }
    })
  }

  onMount(async () => {
    try {
      const saved = await window.go.main.App.GetSettings()
      if (saved) {
        cfg = { ...cfg, ...saved }
        if (!cfg.connectionMode) cfg.connectionMode = 'direct'
        $settings = cfg
        if (cfg.lang) setLang(cfg.lang)
      }
      if (window.go.main.App.GetVersion) {
        version = await window.go.main.App.GetVersion()
      }
    } catch (e) {}
  })

  onDestroy(() => {
    const savedScale = Math.min(150, Math.max(75, Number($settings.uiScale) || 100))
    document.documentElement.style.setProperty('--ui-scale', String(savedScale / 100))
  })
</script>

<div class="settings-view">
  <div class="settings-header panel-header">
    <h2>{$t.settings_title}</h2>
  </div>
  <div class="settings-content">
  <div class="settings-inner">
  {#if needsReconnect}
    <p class="reconnect-banner" role="status">{$t.notif_reconnect_required}</p>
  {/if}
  <div class="section">
    <div class="section-title"><span>{$t.section_connection}</span></div>

    <div class="setting-row">
      <label class="setting-label" for="cfg-server">{$t.server_addr}</label>
      <input id="cfg-server" type="text" bind:value={cfg.serverAddr} placeholder={$t.server_placeholder} />
    </div>

    <div class="setting-row">
      <label class="setting-label" for="cfg-nick">{$t.nickname}</label>
      <input id="cfg-nick" type="text" bind:value={cfg.nickname} placeholder={$t.nickname_placeholder} />
    </div>

    <div class="setting-row">
      <label class="setting-label" for="cfg-token">{$t.server_token}</label>
      <input id="cfg-token" type="password" bind:value={cfg.serverToken} placeholder={$t.server_token_desc} />
    </div>
    <p class="hint reconnect-hint">{$t.reconnect_apply}</p>

    <label class="setting-row toggle-row">
      <span class="setting-label">{$t.auto_connect}</span>
      <span class="toggle-control">
        <input type="checkbox" bind:checked={cfg.autoConnect} />
        <span class="toggle-label">{$t.auto_connect_desc}</span>
      </span>
    </label>

    <label class="setting-row toggle-row">
      <span class="setting-label">{$t.auto_join}</span>
      <span class="toggle-control">
        <input type="checkbox" bind:checked={cfg.autoJoinLastRoom} />
        <span class="toggle-label">{$t.auto_join_desc}</span>
      </span>
    </label>
  </div>

  <div class="section">
    <div class="section-title"><span>{$t.section_network}</span></div>
    <p class="hint">{$t.advanced_warn}</p>

    <div class="setting-row">
      <label class="setting-label" for="cfg-conn">{$t.connection_mode}</label>
      <select id="cfg-conn" bind:value={cfg.connectionMode}>
        <option value="direct">{$t.connection_direct}</option>
        <option value="relay">{$t.connection_relay}</option>
      </select>
    </div>
    <p class="hint">{$t.connection_mode_desc}</p>

    <div class="setting-row">
      <label class="setting-label" for="cfg-mtu">{$t.mtu}</label>
      <input id="cfg-mtu" type="number" bind:value={cfg.mtu} min="576" max="9000" placeholder="1500" />
    </div>
    <p class="hint">{$t.mtu_desc}</p>

    <div class="setting-row">
      <label class="setting-label" for="cfg-dns">{$t.dns_server}</label>
      <input id="cfg-dns" type="text" bind:value={cfg.dnsServer} placeholder={$t.system_default} />
    </div>
    <p class="hint">{$t.dns_desc}</p>

    <div class="setting-row">
      <label class="setting-label" for="cfg-socks">{$t.socks5}</label>
      <input id="cfg-socks" type="text" bind:value={cfg.socks5Proxy} placeholder={$t.socks5_placeholder} />
    </div>
    <p class="hint reconnect-hint">{$t.socks5_desc}</p>

    <div class="setting-row">
      <label class="setting-label" for="cfg-stun">{$t.stun_server}</label>
      <input id="cfg-stun" type="text" bind:value={cfg.stunServer} placeholder={$t.stun_placeholder} />
    </div>
    <p class="hint reconnect-hint">{$t.stun_desc}</p>
  </div>

  <div class="section">
    <div class="section-title"><span>{$t.section_system}</span></div>

    <label class="setting-row toggle-row">
      <span class="setting-label">{$t.start_windows}</span>
      <span class="toggle-control">
        <input type="checkbox" bind:checked={cfg.startWithWindows} />
      </span>
    </label>

    <div class="setting-row update-row">
      <span class="setting-label">{$t.logs}</span>
      <button class="btn btn-check" type="button" on:click={openLogFolder}>
        {$t.open_logs}
      </button>
    </div>
    <p class="hint">{$t.logs_desc}</p>

    <div class="setting-row update-row">
      <span class="setting-label">{$t.updates}</span>
      <button class="btn btn-check" type="button" disabled={updateBusy} on:click={checkForUpdate}>
        {$t.check_updates}
      </button>
      {#if updateStatus === 'available'}
        <button class="btn btn-update" type="button" disabled={updateBusy} on:click={applyUpdate}>
          {$t.apply_update}
        </button>
      {/if}
    </div>
    {#if updateStatus === 'checking'}
      <p class="hint">{$t.update_checking}</p>
    {:else if updateStatus === 'latest'}
      <p class="hint">{$t.update_latest}</p>
    {:else if updateStatus === 'available'}
      <p class="hint">{fmt($t.update_available, { v: updateLatest })}</p>
    {:else if updateStatus === 'downloading'}
      <p class="hint">{$t.update_downloading}</p>
    {:else if updateStatus === 'error' && updateError}
      <p class="hint reconnect-hint">{$t.update_failed}: {updateError}</p>
    {/if}
  </div>

  <div class="section">
    <div class="section-title"><span>{$t.section_appearance}</span></div>

    <div class="setting-row scale-row">
      <label class="setting-label" for="cfg-scale">{$t.ui_scale}</label>
      <input
        id="cfg-scale"
        type="range"
        min="75"
        max="150"
        step="5"
        value={cfg.uiScale ?? 100}
        on:input={onScaleInput}
        on:change={onScaleChange}
      />
      <span class="scale-value">{cfg.uiScale ?? 100}%</span>
    </div>
    <p class="hint">{$t.ui_scale_desc}</p>

    <div class="setting-row radio-row">
      <span class="setting-label">{$t.theme}</span>
      <div class="radio-group" role="radiogroup" aria-label={$t.theme}>
        <label class="radio-option">
          <input type="radio" bind:group={cfg.theme} value="dark" on:change={onThemeChange} />
          {$t.theme_dark}
        </label>
        <label class="radio-option">
          <input type="radio" bind:group={cfg.theme} value="light" on:change={onThemeChange} />
          {$t.theme_light}
        </label>
      </div>
    </div>

    <div class="setting-row">
      <label class="setting-label" for="cfg-lang">{$t.language}</label>
      <select id="cfg-lang" value={cfg.lang || $currentLang} on:change={handleLangChange}>
        <option value="en">{$t.language_en}</option>
        <option value="ru">{$t.language_ru}</option>
        <option value="zh">{$t.language_zh}</option>
      </select>
    </div>
  </div>

  <div class="section actions-section">
    <button class="btn btn-save" on:click={save}>{$t.save}</button>
    <button class="btn btn-reset" on:click={resetDefaults}>{$t.reset}</button>
    <div class="ver">v{version}</div>
  </div>
  </div>
</div>
</div>

<style>
  .settings-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  .settings-content {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
    padding: 24px 32px 32px;
  }
  .settings-inner {
    width: min(680px, 100%);
  }
  .reconnect-banner {
    background: var(--bg-raised);
    border: 1px solid var(--border-hover);
    color: var(--text-bright);
    padding: 10px 12px;
    margin-bottom: 16px;
    font-size: var(--font-size-sm);
  }
  .section { margin-bottom: 24px; }
  .section-title {
    display: flex;
    align-items: center;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    letter-spacing: 1px;
    gap: 12px;
    margin-bottom: 14px;
  }
  .section-title::after {
    content: '';
    height: 1px;
    flex: 1;
    background: var(--border);
  }
  .section-title span {
    flex-shrink: 0;
  }
  .hint {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    margin: 6px 0 12px 0;
    line-height: 1.4;
  }
  .reconnect-hint { color: var(--text-secondary); }
  .setting-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
    min-height: 32px;
  }
  .toggle-row {
    align-items: flex-start;
    cursor: pointer;
  }
  .setting-label {
    min-width: calc(148px * var(--ui-scale));
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.3;
    padding-top: 2px;
  }
  .toggle-control {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    flex: 1;
    min-width: 0;
  }
  .toggle-label {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    line-height: 1.35;
    padding-top: 2px;
  }
  input[type="text"], input[type="password"], input[type="number"], select {
    flex: 1;
    background: var(--input-bg);
    border: 1px solid var(--border-light);
    color: var(--text-bright);
    padding: 8px 10px;
    min-height: 36px;
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  input[type="text"]::placeholder,
  input[type="password"]::placeholder,
  input[type="number"]::placeholder {
    color: var(--text-muted);
  }
  input[type="text"]:hover,
  input[type="password"]:hover,
  input[type="number"]:hover,
  select:hover {
    border-color: var(--border-hover);
  }
  input[type="text"]:focus,
  input[type="password"]:focus,
  input[type="number"]:focus,
  select:focus {
    outline: none;
    border-color: var(--text-bright);
    background: var(--input-bg-focus);
  }
  select {
    appearance: none;
    -webkit-appearance: none;
    padding-right: 30px;
    cursor: pointer;
    background-image: linear-gradient(45deg, transparent 50%, var(--text-secondary) 50%),
                      linear-gradient(135deg, var(--text-secondary) 50%, transparent 50%);
    background-position: calc(100% - 14px) 50%, calc(100% - 9px) 50%;
    background-size: 5px 5px, 5px 5px;
    background-repeat: no-repeat;
  }
  input[type="number"] {
    appearance: textfield;
    -moz-appearance: textfield;
  }
  input[type="number"]::-webkit-outer-spin-button,
  input[type="number"]::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  input[type="checkbox"] {
    box-sizing: border-box;
    appearance: none;
    -webkit-appearance: none;
    width: calc(16px * var(--ui-scale));
    height: calc(16px * var(--ui-scale));
    min-width: calc(16px * var(--ui-scale));
    min-height: calc(16px * var(--ui-scale));
    margin: 2px 0 0;
    padding: 0;
    flex: none;
    border: 1px solid var(--border-hover);
    background: var(--input-bg);
    display: inline-grid;
    place-content: center;
    cursor: pointer;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  input[type="checkbox"]:hover {
    border-color: var(--text-bright);
  }
  input[type="checkbox"]:checked {
    background: var(--accent);
    border-color: var(--accent);
  }
  input[type="checkbox"]:checked::after {
    content: '';
    width: calc(4px * var(--ui-scale));
    height: calc(8px * var(--ui-scale));
    border: solid var(--accent-ink);
    border-width: 0 calc(2px * var(--ui-scale)) calc(2px * var(--ui-scale)) 0;
    transform: translateY(calc(-1px * var(--ui-scale))) rotate(45deg);
  }
  input[type="radio"] {
    box-sizing: border-box;
    appearance: none;
    -webkit-appearance: none;
    width: calc(15px * var(--ui-scale));
    height: calc(15px * var(--ui-scale));
    min-width: calc(15px * var(--ui-scale));
    min-height: calc(15px * var(--ui-scale));
    margin: 0;
    border: 1px solid var(--border-hover);
    background: var(--input-bg);
    display: inline-grid;
    place-content: center;
    cursor: pointer;
    transition: border-color 0.12s ease;
  }
  input[type="radio"]:hover {
    border-color: var(--text-bright);
  }
  input[type="radio"]:checked {
    border-color: var(--accent);
  }
  input[type="radio"]:checked::after {
    content: '';
    width: calc(7px * var(--ui-scale));
    height: calc(7px * var(--ui-scale));
    background: var(--accent);
  }
  .radio-group { display: flex; gap: 16px; }
  .radio-option {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-primary);
    font-size: var(--font-size-sm);
    min-height: 32px;
    cursor: pointer;
  }
  .scale-row input[type="range"] {
    flex: 1;
    min-width: 120px;
    appearance: none;
    -webkit-appearance: none;
    height: 20px;
    background: transparent;
    cursor: pointer;
  }
  .scale-row input[type="range"]::-webkit-slider-runnable-track {
    height: 2px;
    background: var(--border-light);
  }
  .scale-row input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    width: 12px;
    height: 12px;
    margin-top: -5px;
    background: var(--accent);
    border: 1px solid var(--accent);
  }
  .scale-row input[type="range"]::-moz-range-track {
    height: 2px;
    background: var(--border-light);
  }
  .scale-row input[type="range"]::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 0;
    background: var(--accent);
    border: 1px solid var(--accent);
  }
  .scale-value {
    min-width: 44px;
    text-align: right;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    font-family: var(--font-mono);
  }
  .actions-section { display: flex; gap: 8px; align-items: center; }
  .actions-section .btn { min-height: 36px; padding: 8px 14px; }
  .update-row { flex-wrap: wrap; }
  .update-row .btn { min-height: 36px; padding: 8px 14px; }
  .btn-check, .btn-update {
    background: var(--bg-raised);
    border: 1px solid var(--border);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    cursor: pointer;
  }
  .btn-check:hover:not(:disabled), .btn-update:hover:not(:disabled) {
    border-color: var(--border-hover);
    color: var(--text-bright);
  }
  .btn-check:disabled, .btn-update:disabled { opacity: 0.5; cursor: default; }
  .ver { margin-left: auto; color: var(--text-dim); font-size: var(--font-size-xs); }
  @media (max-width: 640px) {
    .settings-content { padding: 18px 16px 24px; }
    .setting-row {
      align-items: stretch;
      flex-wrap: wrap;
      gap: 6px 10px;
    }
    .setting-label {
      min-width: 100%;
    }
    .setting-row input[type="text"],
    .setting-row input[type="password"],
    .setting-row input[type="number"],
    .setting-row select {
      min-width: 0;
      width: 100%;
    }
    .toggle-row {
      align-items: center;
      flex-wrap: nowrap;
    }
    .toggle-row .setting-label { min-width: 0; }
    .actions-section { flex-wrap: wrap; }
    .ver { width: 100%; margin-left: 0; }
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
