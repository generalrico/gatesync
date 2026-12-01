import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { DeviceConfig, LegacyEvent as Event } from '../types';
import { getDeviceConfig } from '../repositories/deviceConfigRepo';
import { initEventData, getEvent } from '../repositories/eventRepo';
import { countDistinctTickets } from '../repositories/checkInRepo';

// ── State ────────────────────────────────────────────────────────────────────

export interface AppState {
  deviceConfig: DeviceConfig | null;
  event: Event | null;
  attendanceCount: number;
}

const initialState: AppState = {
  deviceConfig: null,
  event: null,
  attendanceCount: 0,
};

// ── Actions ──────────────────────────────────────────────────────────────────

type AppAction =
  | { type: 'SET_DEVICE_CONFIG'; payload: DeviceConfig }
  | { type: 'SET_EVENT'; payload: Event }
  | { type: 'INCREMENT_ATTENDANCE' }
  | { type: 'SET_ATTENDANCE_COUNT'; payload: number };

// ── Reducer ──────────────────────────────────────────────────────────────────

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_DEVICE_CONFIG':
      return { ...state, deviceConfig: action.payload };
    case 'SET_EVENT':
      return { ...state, event: action.payload };
    case 'INCREMENT_ATTENDANCE':
      return { ...state, attendanceCount: state.attendanceCount + 1 };
    case 'SET_ATTENDANCE_COUNT':
      return { ...state, attendanceCount: action.payload };
    default:
      return state;
  }
}

// ── Context ──────────────────────────────────────────────────────────────────

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

// ── Provider ─────────────────────────────────────────────────────────────────

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadInitialData(): Promise<void> {
      // Load device config
      const deviceConfig = await getDeviceConfig();
      if (deviceConfig !== undefined) {
        dispatch({ type: 'SET_DEVICE_CONFIG', payload: deviceConfig });
      }

      // Seed event data from bundled fixture, then read it back
      await initEventData();
      const event = await getEvent();
      dispatch({ type: 'SET_EVENT', payload: event });

      // Load current attendance count
      const count = await countDistinctTickets();
      dispatch({ type: 'SET_ATTENDANCE_COUNT', payload: count });
    }

    void loadInitialData().then(() => setReady(true)).catch(() => setError('Local storage could not open. Allow browser storage, then reload GateSync.'));
  }, []);

  if (error) return <main className="screen"><h1>Storage unavailable</h1><p role="alert">{error}</p><button className="btn btn-primary" onClick={() => location.reload()}>Retry</button></main>;
  if (!ready) return <main className="screen">Opening GateSync…</main>;
  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (ctx === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return ctx;
}
