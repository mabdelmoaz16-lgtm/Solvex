import { useState, useEffect, useCallback, useRef } from 'react';

// Types for the data from Python backend
export interface InverterData {
  name: string;
  timestamp: string;
  status: string;
  status_code: number;
  input_power: number;
  active_power: number;
  reactive_power: number;
  power_factor: number;
  voltage_ab: number;
  voltage_bc: number;
  voltage_ca: number;
  phase_voltage_a: number;
  phase_voltage_b: number;
  phase_voltage_c: number;
  current_a: number;
  current_b: number;
  current_c: number;
  pv1_voltage: number;
  pv1_current: number;
  pv2_voltage: number;
  pv2_current: number;
  total_yield: number;
  daily_yield: number;
  efficiency: number;
  temperature: number;
  connected: boolean;
  error?: string;
}

export interface PlantSummary {
  total_power_kw: number;
  total_power_mw: number;
  daily_yield_kwh: number;
  monthly_yield_mwh: number;
  total_co2_reduction_tons: number;
  online_inverters: number;
  total_inverters: number;
  average_efficiency: number;
  plant_status: string;
}

export interface WebSocketMessage {
  type: 'initial_data' | 'data_update' | 'pong';
  timestamp: string;
  plant_summary: PlantSummary;
  inverters: Record<string, InverterData>;
}

interface UseWebSocketReturn {
  isConnected: boolean;
  lastMessage: WebSocketMessage | null;
  plantSummary: PlantSummary | null;
  inverters: Record<string, InverterData> | null;
  error: string | null;
  reconnect: () => void;
}

export function useWebSocket(url: string): UseWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    try {
      // Close existing connection
      if (wsRef.current) {
        wsRef.current.close();
      }

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setIsConnected(true);
        setError(null);

        // Start ping interval to keep connection alive
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 30000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as WebSocketMessage;
          if (data.type === 'initial_data' || data.type === 'data_update') {
            setLastMessage(data);
          }
        } catch (e) {
          console.error('Error parsing WebSocket message:', e);
        }
      };

      ws.onerror = (event) => {
        console.error('WebSocket error:', event);
        setError('WebSocket connection error');
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setIsConnected(false);

        // Clear ping interval
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
        }

        // Attempt to reconnect after 5 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect...');
          connect();
        }, 5000);
      };
    } catch (e) {
      console.error('Error creating WebSocket:', e);
      setError('Failed to create WebSocket connection');
    }
  }, [url]);

  const reconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    connect();
  }, [connect]);

  useEffect(() => {
    connect();

    return () => {
      // Cleanup
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }
    };
  }, [connect]);

  return {
    isConnected,
    lastMessage,
    plantSummary: lastMessage?.plant_summary || null,
    inverters: lastMessage?.inverters || null,
    error,
    reconnect
  };
}
