import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Cpu,
  Activity,
  Bell,
  FileText,
  Sun,
  Zap,
  Leaf,
  TrendingUp,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Settings,
  RefreshCw,
  Wifi,
  WifiOff,
  ArrowRight,
  Battery,
  Grid3X3,
  Gauge,
  Link,
  Unlink
} from 'lucide-react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart
} from 'recharts';
import { useWebSocket } from './hooks/useWebSocket';
import type { InverterData, PlantSummary } from './hooks/useWebSocket';

// Configuration - Change this to your Python backend URL
const WEBSOCKET_URL = 'ws://localhost:8000/ws';

// Mock data for the power curve (used when not connected)
const fallbackPowerData = [
  { time: '06:00', power: 0, irradiance: 50 },
  { time: '07:00', power: 120, irradiance: 180 },
  { time: '08:00', power: 450, irradiance: 350 },
  { time: '09:00', power: 1200, irradiance: 520 },
  { time: '10:00', power: 2100, irradiance: 680 },
  { time: '11:00', power: 3200, irradiance: 820 },
  { time: '12:00', power: 4500, irradiance: 950 },
  { time: '13:00', power: 4800, irradiance: 980 },
  { time: '14:00', power: 4200, irradiance: 920 },
  { time: '15:00', power: 3100, irradiance: 780 },
  { time: '16:00', power: 1800, irradiance: 580 },
  { time: '17:00', power: 800, irradiance: 380 },
  { time: '18:00', power: 150, irradiance: 150 },
  { time: '19:00', power: 0, irradiance: 30 },
];

// Navigation items
const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'devices', label: 'Device Management', icon: Cpu },
  { id: 'monitoring', label: 'Real-time Monitoring', icon: Activity },
  { id: 'alarms', label: 'Alarm Center', icon: Bell },
  { id: 'reports', label: 'Reports', icon: FileText },
];

// Energy Flow Component
const EnergyFlow = ({ plantSummary }: { plantSummary: PlantSummary | null }) => {
  const [flowingEnergy, setFlowingEnergy] = useState(0);
  
  useEffect(() => {
    const interval = setInterval(() => {
      setFlowingEnergy((prev) => (prev + 1) % 100);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  const onlineCount = plantSummary?.online_inverters || 8;
  const totalPower = plantSummary?.total_power_mw || 4.82;

  const stages = [
    { icon: Sun, label: 'Solar Panels', value: '10 MWp', color: 'from-yellow-500 to-orange-500' },
    { icon: Cpu, label: 'Inverters', value: `${onlineCount} Active`, color: 'from-blue-500 to-cyan-500' },
    { icon: Zap, label: 'Transformer', value: '10/35 kV', color: 'from-purple-500 to-pink-500' },
    { icon: Grid3X3, label: 'Grid', value: `${totalPower.toFixed(2)} MW`, color: 'from-green-500 to-emerald-500' },
  ];

  return (
    <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-2xl p-6 border border-slate-700/50 backdrop-blur-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-cyan-400" />
          Energy Flow Diagram
        </h3>
        <div className="flex items-center gap-2 text-sm text-green-400">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
          Live
        </div>
      </div>
      
      <div className="relative">
        {/* Flow visualization */}
        <div className="flex items-center justify-between gap-2">
          {stages.map((stage, index) => (
            <div key={stage.label} className="flex-1 flex items-center">
              <div className={`relative flex flex-col items-center p-4 rounded-xl bg-gradient-to-br ${stage.color} bg-opacity-20 border border-slate-600/50 w-full`}>
                <div className={`absolute inset-0 rounded-xl bg-gradient-to-br ${stage.color} opacity-10`}></div>
                <div className={`p-3 rounded-lg bg-gradient-to-br ${stage.color} mb-3 shadow-lg`}>
                  <stage.icon className="w-8 h-8 text-white" />
                </div>
                <span className="text-white font-medium text-sm">{stage.label}</span>
                <span className="text-slate-300 text-xs mt-1">{stage.value}</span>
              </div>
              
              {index < stages.length - 1 && (
                <div className="flex flex-col items-center mx-1">
                  <div className="relative w-12 h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div 
                      className="absolute inset-0 bg-gradient-to-r from-cyan-400 to-blue-500"
                      style={{
                        transform: `translateX(${-100 + flowingEnergy}%)`,
                        transition: 'transform 0.1s linear'
                      }}
                    ></div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-cyan-400 mt-1" />
                </div>
              )}
            </div>
          ))}
        </div>
        
        {/* Power flow indicators */}
        <div className="mt-6 grid grid-cols-4 gap-4">
          <div className="text-center p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
            <div className="text-yellow-400 text-xs mb-1">DC Generation</div>
            <div className="text-white font-bold">{((totalPower * 1000) * 1.05).toFixed(0)} kW</div>
          </div>
          <div className="text-center p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
            <div className="text-blue-400 text-xs mb-1">AC Conversion</div>
            <div className="text-white font-bold">{(totalPower * 1000).toFixed(0)} kW</div>
          </div>
          <div className="text-center p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
            <div className="text-purple-400 text-xs mb-1">Step-up Voltage</div>
            <div className="text-white font-bold">35 kV</div>
          </div>
          <div className="text-center p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
            <div className="text-green-400 text-xs mb-1">Grid Export</div>
            <div className="text-white font-bold">{(totalPower * 0.95).toFixed(2)} MW</div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Statistics Card Component
const StatCard = ({ 
  icon: Icon, 
  label, 
  value, 
  unit, 
  trend, 
  color,
  animate 
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  unit: string;
  trend?: string;
  color: string;
  animate?: boolean;
}) => {
  return (
    <div className="relative bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-2xl p-5 border border-slate-700/50 backdrop-blur-sm overflow-hidden group hover:border-slate-600/50 transition-all duration-300">
      {/* Animated background for power card */}
      {animate && (
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl animate-pulse"></div>
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }}></div>
          {/* Wave animation */}
          <svg className="absolute bottom-0 left-0 w-full h-16 opacity-20" viewBox="0 0 400 100">
            <path 
              className="animate-wave"
              d="M0,50 Q100,20 200,50 T400,50 V100 H0 Z" 
              fill="url(#waveGradient)"
            >
              <animate 
                attributeName="d" 
                dur="3s" 
                repeatCount="indefinite"
                values="M0,50 Q100,20 200,50 T400,50 V100 H0 Z;M0,50 Q100,80 200,50 T400,50 V100 H0 Z;M0,50 Q100,20 200,50 T400,50 V100 H0 Z"
              />
            </path>
            <defs>
              <linearGradient id="waveGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#3b82f6" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      )}
      
      <div className="relative z-10">
        <div className="flex items-start justify-between mb-4">
          <div className={`p-3 rounded-xl ${color}`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
          {trend && (
            <span className="flex items-center gap-1 text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded-full">
              <TrendingUp className="w-3 h-3" />
              {trend}
            </span>
          )}
        </div>
        <div className="text-slate-400 text-sm mb-1">{label}</div>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-white">{value}</span>
          <span className="text-slate-400 text-sm">{unit}</span>
        </div>
        {animate && (
          <div className="mt-3 flex items-center gap-2">
            <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse"></div>
            <span className="text-xs text-cyan-400">Real-time</span>
          </div>
        )}
      </div>
    </div>
  );
};

// Inverter Table Component
const InverterTable = ({ inverters }: { inverters: Record<string, InverterData> | null }) => {
  const getStatusBadge = (status: string, connected: boolean) => {
    if (!connected) {
      return (
        <span className="flex items-center gap-1.5 text-gray-400 bg-gray-400/10 px-2.5 py-1 rounded-full text-xs font-medium">
          <Unlink className="w-3.5 h-3.5" />
          Disconnected
        </span>
      );
    }
    
    if (status.includes('Normal') || status === 'Grid-Connected (Normal)') {
      return (
        <span className="flex items-center gap-1.5 text-green-400 bg-green-400/10 px-2.5 py-1 rounded-full text-xs font-medium">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Online
        </span>
      );
    }
    
    if (status.includes('Derating') || status === 'Warning') {
      return (
        <span className="flex items-center gap-1.5 text-yellow-400 bg-yellow-400/10 px-2.5 py-1 rounded-full text-xs font-medium">
          <AlertTriangle className="w-3.5 h-3.5" />
          Warning
        </span>
      );
    }
    
    if (status === 'Fault' || status === 'Shutdown' || status === 'Offline') {
      return (
        <span className="flex items-center gap-1.5 text-red-400 bg-red-400/10 px-2.5 py-1 rounded-full text-xs font-medium">
          <XCircle className="w-3.5 h-3.5" />
          {status}
        </span>
      );
    }
    
    return (
      <span className="flex items-center gap-1.5 text-blue-400 bg-blue-400/10 px-2.5 py-1 rounded-full text-xs font-medium">
        <Link className="w-3.5 h-3.5" />
        {status}
      </span>
    );
  };

  // Convert inverters object to array for rendering
  const inverterList = inverters 
    ? Object.entries(inverters).map(([_key, inv], index) => ({
        sn: `INV-${String(index + 1).padStart(3, '0')}`,
        name: inv.name,
        status: inv.status,
        connected: inv.connected,
        dcInput: inv.input_power.toFixed(1),
        acOutput: inv.active_power.toFixed(1),
        efficiency: inv.efficiency,
        voltage: inv.phase_voltage_a.toFixed(1),
        temperature: inv.temperature.toFixed(1)
      }))
    : [
        { sn: 'INV-001', name: 'Inverter #1', status: 'online', connected: true, dcInput: '850.0', acOutput: '820.0', efficiency: 96.5, voltage: '220.0', temperature: '45.0' },
        { sn: 'INV-002', name: 'Inverter #2', status: 'online', connected: true, dcInput: '845.0', acOutput: '815.0', efficiency: 96.4, voltage: '220.5', temperature: '44.5' },
        { sn: 'INV-003', name: 'Inverter #3', status: 'online', connected: true, dcInput: '860.0', acOutput: '830.0', efficiency: 96.5, voltage: '221.0', temperature: '46.0' },
        { sn: 'INV-004', name: 'Inverter #4', status: 'warning', connected: true, dcInput: '720.0', acOutput: '680.0', efficiency: 94.4, voltage: '219.0', temperature: '52.0' },
        { sn: 'INV-005', name: 'Inverter #5', status: 'online', connected: true, dcInput: '855.0', acOutput: '825.0', efficiency: 96.5, voltage: '220.5', temperature: '45.5' },
        { sn: 'INV-006', name: 'Inverter #6', status: 'offline', connected: false, dcInput: '0.0', acOutput: '0.0', efficiency: 0, voltage: '0.0', temperature: '0.0' },
        { sn: 'INV-007', name: 'Inverter #7', status: 'online', connected: true, dcInput: '848.0', acOutput: '818.0', efficiency: 96.5, voltage: '220.0', temperature: '44.0' },
        { sn: 'INV-008', name: 'Inverter #8', status: 'online', connected: true, dcInput: '852.0', acOutput: '822.0', efficiency: 96.5, voltage: '220.5', temperature: '45.0' },
      ];

  return (
    <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-2xl border border-slate-700/50 backdrop-blur-sm overflow-hidden">
      <div className="p-5 border-b border-slate-700/50">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-blue-400" />
            Inverter Performance
          </h3>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-400">
              {inverters ? `${Object.keys(inverters).length} devices` : '8 devices'}
            </span>
            <button className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-slate-800/50">
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Serial No.</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Device Name</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Status</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">DC Input (kW)</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">AC Output (kW)</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Voltage (V)</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Temp (°C)</th>
              <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-5 py-3">Efficiency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700/50">
            {inverterList.map((inverter) => (
              <tr key={inverter.sn} className="hover:bg-slate-700/30 transition-colors">
                <td className="px-5 py-4 text-sm font-mono text-slate-300">{inverter.sn}</td>
                <td className="px-5 py-4 text-sm text-white font-medium">{inverter.name}</td>
                <td className="px-5 py-4">{getStatusBadge(inverter.status, inverter.connected)}</td>
                <td className="px-5 py-4 text-sm text-slate-300">{inverter.dcInput}</td>
                <td className="px-5 py-4 text-sm text-slate-300">{inverter.acOutput}</td>
                <td className="px-5 py-4 text-sm text-slate-300">{inverter.voltage}</td>
                <td className="px-5 py-4 text-sm text-slate-300">{inverter.temperature}</td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden max-w-[100px]">
                      <div 
                        className={`h-full rounded-full ${
                          inverter.efficiency >= 95 ? 'bg-green-500' : 
                          inverter.efficiency >= 90 ? 'bg-yellow-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${inverter.efficiency}%` }}
                      ></div>
                    </div>
                    <span className="text-sm text-slate-300">{inverter.efficiency}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Power Curve Chart Component
const PowerCurveChart = () => {
  // In a real application, you would collect historical data
  // For now, we use the fallback data
  return (
    <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-2xl p-6 border border-slate-700/50 backdrop-blur-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-green-400" />
          Power Output vs Solar Irradiance
        </h3>
        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-2">
            <span className="w-3 h-3 bg-cyan-400 rounded-full"></span>
            Power (kW)
          </span>
          <span className="flex items-center gap-2">
            <span className="w-3 h-3 bg-yellow-400 rounded-full"></span>
            Irradiance (W/m²)
          </span>
        </div>
      </div>
      
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={fallbackPowerData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="powerGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="irradianceGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#facc15" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#facc15" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis 
              dataKey="time" 
              stroke="#94a3b8" 
              tick={{ fill: '#94a3b8', fontSize: 12 }}
              axisLine={{ stroke: '#475569' }}
            />
            <YAxis 
              yAxisId="left"
              stroke="#94a3b8" 
              tick={{ fill: '#94a3b8', fontSize: 12 }}
              axisLine={{ stroke: '#475569' }}
              label={{ value: 'Power (kW)', angle: -90, position: 'insideLeft', fill: '#94a3b8' }}
            />
            <YAxis 
              yAxisId="right"
              orientation="right"
              stroke="#94a3b8" 
              tick={{ fill: '#94a3b8', fontSize: 12 }}
              axisLine={{ stroke: '#475569' }}
              label={{ value: 'Irradiance (W/m²)', angle: 90, position: 'insideRight', fill: '#94a3b8' }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1e293b', 
                border: '1px solid #475569',
                borderRadius: '8px',
                color: '#fff'
              }}
              labelStyle={{ color: '#94a3b8' }}
            />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="power"
              stroke="#06b6d4"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#powerGradient)"
            />
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="irradiance"
              stroke="#facc15"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#irradianceGradient)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      
      {/* Chart summary */}
      <div className="mt-4 grid grid-cols-4 gap-4">
        <div className="text-center p-3 bg-slate-800/50 rounded-lg">
          <div className="text-slate-400 text-xs mb-1">Peak Power</div>
          <div className="text-cyan-400 font-bold">4,800 kW</div>
        </div>
        <div className="text-center p-3 bg-slate-800/50 rounded-lg">
          <div className="text-slate-400 text-xs mb-1">Peak Time</div>
          <div className="text-white font-bold">13:00</div>
        </div>
        <div className="text-center p-3 bg-slate-800/50 rounded-lg">
          <div className="text-slate-400 text-xs mb-1">Max Irradiance</div>
          <div className="text-yellow-400 font-bold">980 W/m²</div>
        </div>
        <div className="text-center p-3 bg-slate-800/50 rounded-lg">
          <div className="text-slate-400 text-xs mb-1">Performance Ratio</div>
          <div className="text-green-400 font-bold">84.2%</div>
        </div>
      </div>
    </div>
  );
};

// Connection Status Banner
const ConnectionStatus = ({ 
  isConnected, 
  reconnect 
}: { 
  isConnected: boolean; 
  reconnect: () => void;
}) => {
  if (isConnected) {
    return (
      <div className="flex items-center gap-2 text-green-400 bg-green-400/10 px-3 py-1.5 rounded-lg border border-green-400/30">
        <Wifi className="w-4 h-4" />
        <span className="text-sm font-medium">Connected to Backend</span>
      </div>
    );
  }
  
  return (
    <div className="flex items-center gap-3 text-yellow-400 bg-yellow-400/10 px-3 py-1.5 rounded-lg border border-yellow-400/30">
      <WifiOff className="w-4 h-4" />
      <span className="text-sm">Backend Disconnected</span>
      <button 
        onClick={reconnect}
        className="ml-2 px-2 py-1 text-xs bg-yellow-500/20 hover:bg-yellow-500/30 rounded transition-colors"
      >
        Reconnect
      </button>
    </div>
  );
};

// Main App Component
export default function App() {
  const [activeNav, setActiveNav] = useState('dashboard');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [lastSync, setLastSync] = useState(new Date());

  // WebSocket connection
  const { 
    isConnected, 
    plantSummary, 
    inverters, 
    reconnect 
  } = useWebSocket(WEBSOCKET_URL);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Update last sync time when we receive new data
  useEffect(() => {
    if (isConnected) {
      setLastSync(new Date());
    }
  }, [plantSummary, isConnected]);

  // Calculate stats from WebSocket data or use fallback
  const currentPower = plantSummary?.total_power_mw?.toFixed(2) || '4.82';
  const dailyYield = plantSummary?.daily_yield_kwh?.toLocaleString() || '38,450';
  const monthlyYield = plantSummary?.monthly_yield_mwh?.toFixed(0) || '1,245';
  const co2Reduction = plantSummary?.total_co2_reduction_tons?.toFixed(0) || '892';
  const plantStatus = plantSummary?.plant_status || 'Healthy';
  const onlineInverters = plantSummary?.online_inverters || 6;
  const totalInverters = plantSummary?.total_inverters || 8;
  const avgEfficiency = plantSummary?.average_efficiency?.toFixed(1) || '95.4';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900/80 border-r border-slate-700/50 flex flex-col backdrop-blur-xl">
        {/* Logo */}
        <div className="p-5 border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl shadow-lg shadow-cyan-500/20">
              <Sun className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold text-lg">SOLVEX</h1>
              <p className="text-slate-400 text-xs">Solar Intelligence</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4">
          <ul className="space-y-2">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                    activeNav === item.id
                      ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-400 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <span className="font-medium">{item.label}</span>
                  {activeNav === item.id && (
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Connection & System Status */}
        <div className="p-4 border-t border-slate-700/50">
          <div className="bg-slate-800/50 rounded-xl p-4 space-y-3">
            {/* Backend Connection Status */}
            <div className="flex items-center gap-2">
              {isConnected ? (
                <>
                  <Wifi className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-400">Backend Connected</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-yellow-400" />
                  <span className="text-sm text-yellow-400">Backend Offline</span>
                </>
              )}
            </div>
            
            {/* System Status */}
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-400">Version 2.4.1</span>
            </div>

            {/* Mode Indicator */}
            <div className="text-xs text-slate-500 pt-2 border-t border-slate-700/50">
              Mode: {isConnected ? 'Live Data' : 'Demo Mode'}
            </div>
          </div>
          
          {/* Developer Credit */}
          <div className="mt-3 text-center">
            <p className="text-xs text-slate-500">Developed by</p>
            <p className="text-sm text-cyan-400 font-medium">Eng. Mohamed Ezz</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-slate-900/50 border-b border-slate-700/50 px-6 py-4 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">Solvex Utility Scale 10MW</h2>
              <p className="text-slate-400 text-sm mt-1">Solar Power Plant Monitoring System</p>
            </div>
            
            <div className="flex items-center gap-4">
              {/* Connection Status */}
              <ConnectionStatus 
                isConnected={isConnected} 
                reconnect={reconnect} 
              />

              {/* System Status */}
              <div className="flex items-center gap-3 bg-slate-800/50 px-4 py-2 rounded-xl border border-slate-700/50">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    plantStatus === 'Healthy' ? 'bg-green-400' : 'bg-yellow-400'
                  }`}></div>
                  <span className={`font-medium ${
                    plantStatus === 'Healthy' ? 'text-green-400' : 'text-yellow-400'
                  }`}>{plantStatus}</span>
                </div>
                <span className="text-slate-600">|</span>
                <div className="flex items-center gap-2 text-slate-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{onlineInverters}/{totalInverters} Online</span>
                </div>
              </div>

              {/* Last Sync */}
              <div className="flex items-center gap-2 text-slate-400 bg-slate-800/50 px-4 py-2 rounded-xl border border-slate-700/50">
                <RefreshCw className={`w-4 h-4 ${isConnected ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
                <span className="text-sm">
                  Last Sync: {lastSync.toLocaleTimeString()}
                </span>
              </div>

              {/* Current Time */}
              <div className="text-right bg-gradient-to-r from-cyan-500/10 to-blue-500/10 px-4 py-2 rounded-xl border border-cyan-500/20">
                <div className="text-2xl font-bold text-white font-mono">
                  {currentTime.toLocaleTimeString()}
                </div>
                <div className="text-xs text-slate-400">
                  {currentTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
              </div>

              {/* Settings */}
              <button className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-white hover:border-slate-600 transition-all">
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="flex-1 overflow-auto p-6">
          {/* Statistics Cards */}
          <div className="grid grid-cols-4 gap-6 mb-6">
            <StatCard
              icon={Zap}
              label="Current Power"
              value={currentPower}
              unit="MW"
              trend={isConnected ? 'LIVE' : '+12.5%'}
              color="bg-gradient-to-br from-cyan-500 to-blue-600"
              animate={true}
            />
            <StatCard
              icon={Sun}
              label="Daily Yield"
              value={dailyYield}
              unit="kWh"
              trend="+8.3%"
              color="bg-gradient-to-br from-yellow-500 to-orange-500"
            />
            <StatCard
              icon={Battery}
              label="Monthly Yield"
              value={monthlyYield}
              unit="MWh"
              trend="+15.2%"
              color="bg-gradient-to-br from-green-500 to-emerald-600"
            />
            <StatCard
              icon={Leaf}
              label="CO₂ Reduction"
              value={co2Reduction}
              unit="Tons"
              trend="+22.1%"
              color="bg-gradient-to-br from-purple-500 to-pink-500"
            />
          </div>

          {/* Energy Flow Diagram */}
          <div className="mb-6">
            <EnergyFlow plantSummary={plantSummary} />
          </div>

          {/* Charts and Tables Grid */}
          <div className="grid grid-cols-1 gap-6">
            {/* Power Curve Chart */}
            <PowerCurveChart />
            
            {/* Inverter Table */}
            <InverterTable inverters={inverters} />
          </div>

          {/* Footer Stats */}
          <div className="mt-6 grid grid-cols-5 gap-4">
            <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-4 border border-slate-700/50 text-center">
              <div className="text-slate-400 text-xs mb-1">Total Inverters</div>
              <div className="text-white font-bold text-xl">{totalInverters}</div>
            </div>
            <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-4 border border-slate-700/50 text-center">
              <div className="text-slate-400 text-xs mb-1">Online</div>
              <div className="text-green-400 font-bold text-xl">{onlineInverters}</div>
            </div>
            <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-4 border border-slate-700/50 text-center">
              <div className="text-slate-400 text-xs mb-1">Warning</div>
              <div className="text-yellow-400 font-bold text-xl">
                {inverters ? Object.values(inverters).filter(i => i.status.includes('Derating')).length : 1}
              </div>
            </div>
            <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-4 border border-slate-700/50 text-center">
              <div className="text-slate-400 text-xs mb-1">Offline</div>
              <div className="text-red-400 font-bold text-xl">
                {inverters ? Object.values(inverters).filter(i => !i.connected || i.status === 'Fault').length : 1}
              </div>
            </div>
            <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-4 border border-slate-700/50 text-center">
              <div className="text-slate-400 text-xs mb-1">Avg Efficiency</div>
              <div className="text-cyan-400 font-bold text-xl">{avgEfficiency}%</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
