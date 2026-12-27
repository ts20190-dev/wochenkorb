type Packet = { type: string; id?: string }
type WirePacket = { sequence: number; packet: Packet }
type Snapshot = {
  topic: string
  events?: WirePacket[]
  version?: number
  snapshot?: Packet | null
  privateVersion?: number
  privatePacket?: Packet | null
}
type Link = { send<T extends Packet>(message: T): void; close(): void }

const endpoint = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const multiplayerConfigured = Boolean(endpoint && publicKey)

function inClipRound(packet: Packet): boolean {
  const { state } = packet as Packet & {state?: {phase: string; card?: {game: string}}}
  return !!state?.card?.game.startsWith('clip-') && (state.phase === 'ready' || state.phase === 'play')
}

function nonce(): string {
  const values = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0'))
  return [values.slice(0, 4), values.slice(4, 6), values.slice(6, 8), values.slice(8, 10), values.slice(10)]
    .map(part => part.join(''))
    .join('-')
}

class RoomError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

async function rpc<T>(fn: string, body: object, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { apikey: publicKey, 'Content-Type': 'application/json' }
  if (!publicKey.startsWith('sb_publishable_')) headers.Authorization = `Bearer ${publicKey}`

  const response = await fetch(`${endpoint}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
    cache: 'no-store',
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new RoomError(response.status, error.code, error.message || 'Raumverbindung fehlgeschlagen.')
  }
  return response.json()
}

export async function fetchCatalog<T>(code: string, token: string): Promise<T[]> {
  if (!multiplayerConfigured || code.startsWith('SIM')) return []
  return rpc<T[]>('sixpack_catalog', { p_code: code.toUpperCase(), p_token: token })
}

function localLink(
  code: string,
  onMessage: (message: any) => void,
  onStatus: (up: boolean) => void,
  tv: boolean,
): Link {
  const topic = `sixpack-local-${code}`
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(topic) : undefined
  let id: string | undefined
  let closed = false

  const receive = (msg: Packet) => {
    if (!msg || closed) return
    if (tv && (msg.type === 'hello' || msg.type === 'action')) onMessage(msg)
    if (!tv && (msg.type === 'state' || (msg.type === 'private' && msg.id === id))) onMessage(msg)
  }
  const receiveStorage = (event: StorageEvent) => {
    if (event.key === topic && event.newValue) receive(JSON.parse(event.newValue).message)
  }
  const receiveDocument = (event: Event) => receive((event as CustomEvent<Packet>).detail)

  if (channel) {
    channel.onmessage = event => receive(event.data)
  } else {
    addEventListener('storage', receiveStorage)
    addEventListener(topic, receiveDocument)
  }
  queueMicrotask(() => { if (!closed) onStatus(true) })

  return {
    send(message) {
      if (closed) return
      if (message.type === 'hello') id = message.id
      if (channel) {
        channel.postMessage(message)
      } else {
        localStorage.setItem(topic, JSON.stringify({ message, nonce: nonce() }))
        localStorage.removeItem(topic)
        dispatchEvent(new CustomEvent(topic, { detail: message }))
      }
    },
    close() {
      closed = true
      channel?.close()
      removeEventListener('storage', receiveStorage)
      removeEventListener(topic, receiveDocument)
    },
  }
}

export function connect(
  code: string,
  token: string,
  onMessage: (message: any) => void,
  onStatus: (up: boolean) => void,
  tv = false,
  organizerKey?: string,
): Link {
  code = code.toUpperCase()
  if (!multiplayerConfigured || code.startsWith('SIM')) return localLink(code, onMessage, onStatus, tv)

  const queue: { packet: Packet; nonce: string; at: number }[] = []
  const cursorKey = `sixpack-cursor-${code}-${token}`
  let closed = false
  let organizer = organizerKey || null
  let request: AbortController | undefined
  let timer = 0
  let connected = false
  let failures = 0
  let cursor = tv ? Number(sessionStorage.getItem(cursorKey)) || 0 : 0
  let version = -1
  let privateVersion = -1
  let socket: WebSocket | undefined
  let subscribed = false
  let clipRound = false
  let topic = ''
  let heartbeat = 0
  let socketRetry = 0
  let lastHint = 0
  let ref = 1

  function status(up: boolean) {
    if (up !== connected) {
      connected = up
      onStatus(up)
    }
  }

  function schedule(delay: number) {
    if (closed) return
    window.clearTimeout(timer)
    timer = window.setTimeout(sync, delay)
  }

  function startRealtime(name: string) {
    if (!name || closed || (socket && topic === name) || Date.now() < socketRetry) return
    topic = name
    socket?.close()
    clearInterval(heartbeat)
    try {
      const url = new URL(`${endpoint}/realtime/v1/websocket`)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('apikey', publicKey)
      url.searchParams.set('vsn', '1.0.0')
      const ws = new WebSocket(url)
      socket = ws
      const tag = `realtime:${name}`
      const emit = (destination: string, event: string, payload: object) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ topic: destination, event, payload, ref: String(ref++) }))
        }
      }
      ws.onopen = () => {
        emit(tag, 'phx_join', {
          config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false },
        })
        heartbeat = window.setInterval(() => emit('phoenix', 'heartbeat', {}), 25000)
      }
      ws.onmessage = event => {
        if (ws !== socket || closed) return
        const msg = JSON.parse(String(event.data))
        if (msg.topic !== tag) return
        if (msg.event === 'phx_reply') {
          if (msg.payload.status === 'ok') {
            subscribed = true
            refresh()
          } else {
            ws.close()
          }
        }
        if (msg.event === 'broadcast' && msg.payload?.event === 'dirty' && Date.now() - lastHint >= 120) {
          lastHint = Date.now()
          refresh()
        }
        if (msg.event === 'phx_error' || msg.event === 'phx_close') ws.close()
      }
      ws.onerror = () => ws.close()
      ws.onclose = () => {
        if (ws !== socket) return
        socket = undefined
        subscribed = false
        clearInterval(heartbeat)
        socketRetry = Date.now() + 10000
        refresh()
      }
    } catch {
      socketRetry = Date.now() + 10000
    }
  }

  function refresh() {
    if (!request) schedule(0)
  }

  async function sync() {
    if (closed || request) return
    while (queue[0] && Date.now() - queue[0].at > 120000 && queue[0].packet.type === 'action') queue.shift()
    const pending = queue[0]
    const abort = new AbortController()
    request = abort
    const timeout = window.setTimeout(() => abort.abort(), 8000)
    let delay: number

    try {
      const response = await rpc<Snapshot>('sixpack_sync', {
        p_code: code,
        p_token: token,
        p_tv: tv,
        p_after: cursor,
        p_version: version,
        p_private_version: privateVersion,
        p_nonce: pending?.nonce ?? null,
        p_message: pending?.packet ?? null,
        p_organizer: organizer,
      }, abort.signal)
      if (closed) return
      if (pending) queue.shift()
      failures = 0
      organizer = null
      status(true)
      startRealtime(response.topic)
      for (const event of response.events ?? []) {
        onMessage(event.packet)
        cursor = event.sequence
        sessionStorage.setItem(cursorKey, String(cursor))
      }
      if (response.version !== undefined) version = response.version
      if (response.snapshot) {
        clipRound = inClipRound(response.snapshot)
        onMessage(response.snapshot)
      }
      if (response.privateVersion !== undefined) privateVersion = response.privateVersion
      if (response.privatePacket) onMessage(response.privatePacket)
      delay = queue.length ? 110 : response.events?.length === 80 ? 0 : clipRound ? 700 : subscribed ? 3500 : tv ? 550 : 850
    } catch (error) {
      if (closed) return
      if (error instanceof RoomError && error.code === 'P0001') {
        delay = 200
      } else {
        failures += 1
        status(false)
        if (error instanceof RoomError && ['22023', '42501'].includes(error.code)) {
          if (pending) queue.shift()
          if (pending || failures === 1) onMessage({ type: 'transport-error', message: error.message })
        }
        delay = Math.min(3500, 400 * failures)
      }
    } finally {
      clearTimeout(timeout)
      request = undefined
    }
    schedule(delay)
  }

  addEventListener('online', refresh)
  addEventListener('focus', refresh)
  schedule(0)

  return {
    send(packet) {
      if (closed || queue.length >= 100) return
      if (tv && packet.type === 'state') clipRound = inClipRound(packet)
      queue.push({ packet: JSON.parse(JSON.stringify(packet)), nonce: nonce(), at: Date.now() })
      refresh()
    },
    close() {
      closed = true
      socket?.close()
      clearInterval(heartbeat)
      window.clearTimeout(timer)
      request?.abort()
      removeEventListener('online', refresh)
      removeEventListener('focus', refresh)
    },
  }
}

export function activateTv(code: string, fingerprint: string, organizer: string, signal?: AbortSignal): Promise<boolean> {
  return rpc<boolean>('sixpack_activate_tv', {
    p_code: code,
    p_tv_hash: fingerprint,
    p_organizer: organizer,
  }, signal)
}
