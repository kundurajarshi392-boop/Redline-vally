import { MultiplayerRoomState, RoomPlayerInfo } from '../types/game';
import { useGameStore } from '../store/useGameStore';

export type PlayerSyncPacket = Pick<
  RoomPlayerInfo,
  | 'clientId'
  | 'x'
  | 'y'
  | 'z'
  | 'heading'
  | 'speedKmh'
  | 'gear'
  | 'isDrifting'
  | 'isNitroActive'
  | 'lap'
  | 'totalProgress'
  | 'bestLapMs'
  | 'raceFinished'
  | 'finishTimeMs'
>;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private remoteSnapshots = new Map<string, PlayerSyncPacket>();
  private onRoomTransition: ((room: MultiplayerRoomState | null) => void) | null = null;

  public setRoomListener(cb: ((room: MultiplayerRoomState | null) => void) | null) {
    this.onRoomTransition = cb;
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.shouldStayConnected = true;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      useGameStore.getState().setMultiplayerState({
        mpConnected: true,
        mpError: null,
      });
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const store = useGameStore.getState();

      if (msg.type === 'welcome') {
        store.setMultiplayerState({ mpClientId: String(msg.clientId || '') });
      } else if (msg.type === 'room_state') {
        const room = (msg.room || null) as MultiplayerRoomState | null;
        store.setMultiplayerState({ mpRoom: room, mpError: null });
        if (!room) {
          this.remoteSnapshots.clear();
        }
        this.onRoomTransition?.(room);
      } else if (msg.type === 'players_sync' && Array.isArray(msg.players)) {
        for (const p of msg.players as PlayerSyncPacket[]) {
          this.remoteSnapshots.set(p.clientId, p);
        }
      } else if (msg.type === 'error') {
        store.setMultiplayerState({ mpError: String(msg.message || 'Multiplayer error') });
      }
    };

    ws.onclose = () => {
      useGameStore.getState().setMultiplayerState({ mpConnected: false });
      this.ws = null;
      if (this.shouldStayConnected && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 2000);
      }
    };

    ws.onerror = () => {
      useGameStore.getState().setMultiplayerState({
        mpError: 'Connecting to multiplayer server...',
      });
    };
  }

  public disconnect() {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.remoteSnapshots.clear();
  }

  public send(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public getRemoteSnapshot(clientId: string): PlayerSyncPacket | undefined {
    return this.remoteSnapshots.get(clientId);
  }
}

export const multiplayerClient = new MultiplayerClient();
