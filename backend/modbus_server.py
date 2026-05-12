"""
================================================================================
  Huawei Solar Inverter - Modbus TCP Reader with FastAPI WebSocket Broadcast
  ==================================================================================
  
  Developer: Eng. Mohamed Ezz
  Description: 
    This script reads real-time data from Huawei SUN2000 Inverters via Modbus TCP
    and broadcasts it to connected React dashboards using FastAPI WebSockets.
    
  Requirements:
    pip install pymodbus fastapi uvicorn asyncio
    
  Usage:
    python modbus_server.py
    
  Huawei Modbus TCP Default Settings:
    - Port: 502 (Standard Modbus TCP) or 503 (Smart Dongle)
    - Unit ID: Usually 1 (or inverter number for multi-inverter setups)
    - Timeout: 1000ms recommended
    - Delay between reads: 2 seconds minimum (Huawei requirement)
"""

import asyncio
import logging
import time
from datetime import datetime
from typing import Dict, List, Set, Optional
from dataclasses import dataclass, asdict
import json

# Modbus imports
from pymodbus.client import ModbusTcpClient
from pymodbus.exceptions import ModbusException
from pymodbus.constants import Endian
from pymodbus.payload import BinaryPayloadDecoder

# FastAPI imports
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger("HuaweiSolarModbus")


# =================================================================================
# Configuration - Modify these settings for your installation
# =================================================================================

@dataclass
class InverterConfig:
    """Configuration for a single Huawei inverter"""
    name: str
    host: str
    port: int = 502
    unit_id: int = 1  # Modbus slave address
    timeout: int = 3  # seconds

# Configure your inverters here
INVERTERS_CONFIG = [
    InverterConfig(name="Inverter #1", host="192.168.1.100", port=502, unit_id=1),
    InverterConfig(name="Inverter #2", host="192.168.1.101", port=502, unit_id=2),
    # Add more inverters as needed
]

# For testing without real hardware, set to True
SIMULATION_MODE = True


# =================================================================================
# Huawei SUN2000 Modbus Register Map
# =================================================================================

class HuaweiRegisters:
    """
    Huawei SUN2000 Inverter Modbus Register Addresses
    All registers are Holding Registers (function code 0x03)
    """
    
    # ----- Input & Output Power -----
    INPUT_POWER = 32064              # DC Input Power (W) - INT32, Scale: 1
    ACTIVE_POWER = 32080             # AC Active Power (W) - INT32, Scale: 1
    REACTIVE_POWER = 32082           # Reactive Power (var) - INT32, Scale: 1
    POWER_FACTOR = 32084             # Power Factor - INT16, Scale: 0.001
    
    # ----- Grid Voltage (Phase to Phase) -----
    LINE_VOLTAGE_AB = 32066          # Line Voltage A-B (V) - INT16, Scale: 0.1
    LINE_VOLTAGE_BC = 32068          # Line Voltage B-C (V) - INT16, Scale: 0.1
    LINE_VOLTAGE_CA = 32070          # Line Voltage C-A (V) - INT16, Scale: 0.1
    
    # ----- Grid Voltage (Phase to Neutral) -----
    PHASE_VOLTAGE_A = 32069          # Phase A Voltage (V) - INT16, Scale: 0.1
    PHASE_VOLTAGE_B = 32071          # Phase B Voltage (V) - INT16, Scale: 0.1
    PHASE_VOLTAGE_C = 32073          # Phase C Voltage (V) - INT16, Scale: 0.1
    
    # ----- Grid Current -----
    PHASE_CURRENT_A = 32072          # Phase A Current (A) - INT32, Scale: 0.001
    PHASE_CURRENT_B = 32074          # Phase B Current (A) - INT32, Scale: 0.001
    PHASE_CURRENT_C = 32076          # Phase C Current (A) - INT32, Scale: 0.001
    
    # ----- DC Side (PV String) -----
    PV1_VOLTAGE = 32016              # PV1 Voltage (V) - INT16, Scale: 0.1
    PV1_CURRENT = 32017              # PV1 Current (A) - INT16, Scale: 0.01
    PV2_VOLTAGE = 32018              # PV2 Voltage (V) - INT16, Scale: 0.1
    PV2_CURRENT = 32019              # PV2 Current (A) - INT16, Scale: 0.01
    
    # ----- Energy Statistics -----
    TOTAL_YIELD = 32106              # Total Energy Yield (kWh) - UINT32, Scale: 0.01
    DAILY_YIELD = 32114              # Daily Energy Yield (kWh) - UINT32, Scale: 0.01
    
    # ----- Device Status -----
    DEVICE_STATUS = 32000            # Device Status - UINT16
    # 0: Standby, 1: Grid-Connected, 2: Grid-Connected (Normal), 
    # 3: Grid-Connected (Derating), 4: Shutdown, 5: Fault
    
    # ----- Efficiency -----
    EFFICIENCY = 32086               # Internal Efficiency (%) - UINT16, Scale: 0.1
    
    # ----- Temperature -----
    INTERNAL_TEMPERATURE = 32087     # Internal Temperature (°C) - INT16, Scale: 0.1


# =================================================================================
# Data Model for Inverter Readings
# =================================================================================

@dataclass
class InverterData:
    """Real-time data from a single inverter"""
    name: str
    timestamp: str
    status: str
    status_code: int
    
    # Power
    input_power: float           # DC Input Power (kW)
    active_power: float          # AC Active Power (kW)
    reactive_power: float        # Reactive Power (kvar)
    power_factor: float
    
    # Voltage
    voltage_ab: float            # Line Voltage A-B (V)
    voltage_bc: float            # Line Voltage B-C (V)
    voltage_ca: float            # Line Voltage C-A (V)
    phase_voltage_a: float       # Phase A Voltage (V)
    phase_voltage_b: float       # Phase B Voltage (V)
    phase_voltage_c: float       # Phase C Voltage (V)
    
    # Current
    current_a: float             # Phase A Current (A)
    current_b: float             # Phase B Current (A)
    current_c: float             # Phase C Current (A)
    
    # DC Side
    pv1_voltage: float
    pv1_current: float
    pv2_voltage: float
    pv2_current: float
    
    # Energy
    total_yield: float           # Total Energy (kWh)
    daily_yield: float           # Daily Energy (kWh)
    
    # Performance
    efficiency: float            # Efficiency (%)
    temperature: float           # Internal Temperature (°C)
    
    # Error handling
    connected: bool = True
    error: Optional[str] = None


# =================================================================================
# Modbus Client Manager
# =================================================================================

class ModbusClientManager:
    """Manages Modbus TCP connections to Huawei inverters"""
    
    def __init__(self, config: InverterConfig):
        self.config = config
        self.client: Optional[ModbusTcpClient] = None
        self.connected = False
        
    def connect(self) -> bool:
        """Establish connection to the inverter"""
        try:
            self.client = ModbusTcpClient(
                host=self.config.host,
                port=self.config.port,
                timeout=self.config.timeout
            )
            self.connected = self.client.connect()
            if self.connected:
                logger.info(f"Connected to {self.config.name} at {self.config.host}:{self.config.port}")
            else:
                logger.warning(f"Failed to connect to {self.config.name}")
            return self.connected
        except Exception as e:
            logger.error(f"Connection error for {self.config.name}: {e}")
            self.connected = False
            return False
    
    def disconnect(self):
        """Close the connection"""
        if self.client:
            self.client.close()
            self.connected = False
            logger.info(f"Disconnected from {self.config.name}")
    
    def read_register(self, address: int, count: int = 1, slave: int = None) -> Optional[int]:
        """Read a single register or multiple registers"""
        if not self.connected or not self.client:
            return None
        
        try:
            unit = slave or self.config.unit_id
            result = self.client.read_holding_registers(address, count=count, slave=unit)
            
            if result.isError():
                logger.error(f"Modbus error reading address {address}: {result}")
                return None
            
            return result.registers
        except ModbusException as e:
            logger.error(f"Modbus exception reading address {address}: {e}")
            return None
        except Exception as e:
            logger.error(f"Unexpected error reading address {address}: {e}")
            return None
    
    def read_int32(self, address: int, scale: float = 1.0) -> Optional[float]:
        """Read a 32-bit signed integer (2 registers)"""
        registers = self.read_register(address, count=2)
        if registers is None:
            return None
        
        # Combine two 16-bit registers into 32-bit value
        value = (registers[0] << 16) | registers[1]
        
        # Convert to signed if necessary
        if value >= 0x80000000:
            value -= 0x100000000
        
        return value * scale
    
    def read_uint32(self, address: int, scale: float = 1.0) -> Optional[float]:
        """Read a 32-bit unsigned integer (2 registers)"""
        registers = self.read_register(address, count=2)
        if registers is None:
            return None
        
        value = (registers[0] << 16) | registers[1]
        return value * scale
    
    def read_int16(self, address: int, scale: float = 1.0) -> Optional[float]:
        """Read a 16-bit signed integer (1 register)"""
        registers = self.read_register(address, count=1)
        if registers is None:
            return None
        
        value = registers[0]
        if value >= 0x8000:
            value -= 0x10000
        
        return value * scale
    
    def read_uint16(self, address: int, scale: float = 1.0) -> Optional[float]:
        """Read a 16-bit unsigned integer (1 register)"""
        registers = self.read_register(address, count=1)
        if registers is None:
            return None
        
        return registers[0] * scale


# =================================================================================
# Data Reader Service
# =================================================================================

class DataReaderService:
    """Service that reads data from all inverters"""
    
    def __init__(self, inverters_config: List[InverterConfig]):
        self.inverters_config = inverters_config
        self.clients: Dict[str, ModbusClientManager] = {}
        self.latest_data: Dict[str, InverterData] = {}
        
    def initialize(self):
        """Initialize Modbus clients for all inverters"""
        for config in self.inverters_config:
            self.clients[config.name] = ModbusClientManager(config)
    
    def connect_all(self):
        """Connect to all inverters"""
        for name, client in self.clients.items():
            client.connect()
    
    def disconnect_all(self):
        """Disconnect from all inverters"""
        for name, client in self.clients.items():
            client.disconnect()
    
    def get_device_status_name(self, status_code: int) -> str:
        """Convert device status code to readable string"""
        status_map = {
            0: "Standby",
            1: "Grid-Connected",
            2: "Grid-Connected (Normal)",
            3: "Grid-Connected (Derating)",
            4: "Shutdown",
            5: "Fault"
        }
        return status_map.get(status_code, f"Unknown ({status_code})")
    
    def read_inverter_data(self, name: str, client: ModbusClientManager) -> InverterData:
        """Read all data from a single inverter"""
        
        # Check connection
        if not client.connected:
            if not client.connect():
                return InverterData(
                    name=name,
                    timestamp=datetime.now().isoformat(),
                    status="Offline",
                    status_code=-1,
                    input_power=0, active_power=0, reactive_power=0, power_factor=0,
                    voltage_ab=0, voltage_bc=0, voltage_ca=0,
                    phase_voltage_a=0, phase_voltage_b=0, phase_voltage_c=0,
                    current_a=0, current_b=0, current_c=0,
                    pv1_voltage=0, pv1_current=0, pv2_voltage=0, pv2_current=0,
                    total_yield=0, daily_yield=0,
                    efficiency=0, temperature=0,
                    connected=False,
                    error="Connection failed"
                )
        
        # Read all registers with defaults for failed reads
        def safe_read(func, *args, default=0):
            try:
                result = func(*args)
                return result if result is not None else default
            except:
                return default
        
        # Read Device Status
        status_code = int(safe_read(client.read_uint16, HuaweiRegisters.DEVICE_STATUS))
        
        # Read Power values
        input_power = safe_read(client.read_int32, HuaweiRegisters.INPUT_POWER, 0.001)  # W to kW
        active_power = safe_read(client.read_int32, HuaweiRegisters.ACTIVE_POWER, 0.001)
        reactive_power = safe_read(client.read_int32, HuaweiRegisters.REACTIVE_POWER, 0.001)
        power_factor = safe_read(client.read_int16, HuaweiRegisters.POWER_FACTOR, 0.001)
        
        # Read Voltage values
        voltage_ab = safe_read(client.read_int16, HuaweiRegisters.LINE_VOLTAGE_AB, 0.1)
        voltage_bc = safe_read(client.read_int16, HuaweiRegisters.LINE_VOLTAGE_BC, 0.1)
        voltage_ca = safe_read(client.read_int16, HuaweiRegisters.LINE_VOLTAGE_CA, 0.1)
        phase_voltage_a = safe_read(client.read_int16, HuaweiRegisters.PHASE_VOLTAGE_A, 0.1)
        phase_voltage_b = safe_read(client.read_int16, HuaweiRegisters.PHASE_VOLTAGE_B, 0.1)
        phase_voltage_c = safe_read(client.read_int16, HuaweiRegisters.PHASE_VOLTAGE_C, 0.1)
        
        # Read Current values
        current_a = safe_read(client.read_int32, HuaweiRegisters.PHASE_CURRENT_A, 0.001)
        current_b = safe_read(client.read_int32, HuaweiRegisters.PHASE_CURRENT_B, 0.001)
        current_c = safe_read(client.read_int32, HuaweiRegisters.PHASE_CURRENT_C, 0.001)
        
        # Read PV (DC) values
        pv1_voltage = safe_read(client.read_int16, HuaweiRegisters.PV1_VOLTAGE, 0.1)
        pv1_current = safe_read(client.read_int16, HuaweiRegisters.PV1_CURRENT, 0.01)
        pv2_voltage = safe_read(client.read_int16, HuaweiRegisters.PV2_VOLTAGE, 0.1)
        pv2_current = safe_read(client.read_int16, HuaweiRegisters.PV2_CURRENT, 0.01)
        
        # Read Energy values
        total_yield = safe_read(client.read_uint32, HuaweiRegisters.TOTAL_YIELD, 0.01)
        daily_yield = safe_read(client.read_uint32, HuaweiRegisters.DAILY_YIELD, 0.01)
        
        # Read Performance values
        efficiency = safe_read(client.read_uint16, HuaweiRegisters.EFFICIENCY, 0.1)
        temperature = safe_read(client.read_int16, HuaweiRegisters.INTERNAL_TEMPERATURE, 0.1)
        
        return InverterData(
            name=name,
            timestamp=datetime.now().isoformat(),
            status=self.get_device_status_name(status_code),
            status_code=status_code,
            input_power=round(input_power, 3),
            active_power=round(active_power, 3),
            reactive_power=round(reactive_power, 3),
            power_factor=round(power_factor, 3),
            voltage_ab=round(voltage_ab, 1),
            voltage_bc=round(voltage_bc, 1),
            voltage_ca=round(voltage_ca, 1),
            phase_voltage_a=round(phase_voltage_a, 1),
            phase_voltage_b=round(phase_voltage_b, 1),
            phase_voltage_c=round(phase_voltage_c, 1),
            current_a=round(current_a, 3),
            current_b=round(current_b, 3),
            current_c=round(current_c, 3),
            pv1_voltage=round(pv1_voltage, 1),
            pv1_current=round(pv1_current, 2),
            pv2_voltage=round(pv2_voltage, 1),
            pv2_current=round(pv2_current, 2),
            total_yield=round(total_yield, 2),
            daily_yield=round(daily_yield, 2),
            efficiency=round(efficiency, 1),
            temperature=round(temperature, 1),
            connected=True
        )
    
    def read_all_inverters(self) -> Dict[str, InverterData]:
        """Read data from all inverters"""
        results = {}
        for name, client in self.clients.items():
            results[name] = self.read_inverter_data(name, client)
        self.latest_data = results
        return results
    
    def get_plant_summary(self) -> Dict:
        """Calculate plant-wide summary statistics"""
        if not self.latest_data:
            return {}
        
        total_power = sum(d.active_power for d in self.latest_data.values() if d.connected)
        total_daily_yield = sum(d.daily_yield for d in self.latest_data.values() if d.connected)
        total_lifetime_yield = sum(d.total_yield for d in self.latest_data.values() if d.connected)
        online_inverters = sum(1 for d in self.latest_data.values() if d.connected)
        total_inverters = len(self.latest_data)
        avg_efficiency = sum(d.efficiency for d in self.latest_data.values() if d.connected) / max(online_inverters, 1)
        
        # CO2 reduction factor: approximately 0.4-0.5 kg CO2 per kWh (varies by region)
        co2_factor = 0.42  # kg CO2 per kWh
        total_co2_reduction = total_lifetime_yield * co2_factor / 1000  # Convert to tons
        
        return {
            "total_power_kw": round(total_power, 2),
            "total_power_mw": round(total_power / 1000, 3),
            "daily_yield_kwh": round(total_daily_yield, 2),
            "monthly_yield_mwh": round(total_daily_yield * 30 / 1000, 2),  # Estimate
            "total_co2_reduction_tons": round(total_co2_reduction, 2),
            "online_inverters": online_inverters,
            "total_inverters": total_inverters,
            "average_efficiency": round(avg_efficiency, 1),
            "plant_status": "Healthy" if online_inverters == total_inverters else "Warning"
        }


# =================================================================================
# Simulated Data Reader (for testing without real hardware)
# =================================================================================

class SimulatedDataReader(DataReaderService):
    """Simulated data reader for testing without real inverters"""
    
    def initialize(self):
        """Initialize simulated clients"""
        for config in self.inverters_config:
            self.clients[config.name] = None  # No real client needed
    
    def connect_all(self):
        """Simulate connection"""
        logger.info("Running in SIMULATION MODE - No real connections")
    
    def disconnect_all(self):
        """Simulate disconnection"""
        pass
    
    def read_inverter_data(self, name: str, client: ModbusClientManager) -> InverterData:
        """Generate simulated inverter data"""
        import random
        from datetime import datetime
        
        # Simulate realistic values with some variation
        hour = datetime.now().hour
        
        # Solar irradiance simulation based on time of day
        if 6 <= hour <= 18:
            # Bell curve for solar production
            peak_hour = 12
            hour_factor = 1 - abs(hour - peak_hour) / 6
            irradiance = max(0, hour_factor + random.uniform(-0.1, 0.1))
        else:
            irradiance = 0
        
        base_power = 1250  # Base power in kW per inverter
        current_power = base_power * irradiance * random.uniform(0.9, 1.1)
        
        # Determine status
        status_options = ["Grid-Connected (Normal)", "Grid-Connected", "Grid-Connected (Derating)"]
        status = random.choice(status_options) if current_power > 0 else "Standby"
        status_code = 2 if current_power > 100 else (3 if current_power > 0 else 0)
        
        # Random fault simulation (5% chance)
        if random.random() < 0.05:
            status = "Fault"
            status_code = 5
            current_power = 0
        
        return InverterData(
            name=name,
            timestamp=datetime.now().isoformat(),
            status=status,
            status_code=status_code,
            input_power=round(current_power * 1.05, 2),  # DC slightly higher than AC
            active_power=round(current_power, 2),
            reactive_power=round(current_power * 0.1 * random.uniform(-1, 1), 2),
            power_factor=round(random.uniform(0.95, 1.0), 3),
            voltage_ab=round(380 + random.uniform(-5, 5), 1),
            voltage_bc=round(380 + random.uniform(-5, 5), 1),
            voltage_ca=round(380 + random.uniform(-5, 5), 1),
            phase_voltage_a=round(220 + random.uniform(-3, 3), 1),
            phase_voltage_b=round(220 + random.uniform(-3, 3), 1),
            phase_voltage_c=round(220 + random.uniform(-3, 3), 1),
            current_a=round(current_power / 220 / 3 * random.uniform(0.95, 1.05), 3) if current_power > 0 else 0,
            current_b=round(current_power / 220 / 3 * random.uniform(0.95, 1.05), 3) if current_power > 0 else 0,
            current_c=round(current_power / 220 / 3 * random.uniform(0.95, 1.05), 3) if current_power > 0 else 0,
            pv1_voltage=round(600 * irradiance + random.uniform(-20, 20), 1) if irradiance > 0 else 0,
            pv1_current=round(10 * irradiance * random.uniform(0.9, 1.1), 2) if irradiance > 0 else 0,
            pv2_voltage=round(600 * irradiance + random.uniform(-20, 20), 1) if irradiance > 0 else 0,
            pv2_current=round(10 * irradiance * random.uniform(0.9, 1.1), 2) if irradiance > 0 else 0,
            total_yield=round(random.uniform(50000, 150000), 2),
            daily_yield=round(current_power * (hour - 6) / 1000 if 6 <= hour <= 18 else 0, 2),
            efficiency=round(random.uniform(95, 98), 1) if current_power > 0 else 0,
            temperature=round(35 + random.uniform(-5, 15), 1),
            connected=True
        )


# =================================================================================
# WebSocket Connection Manager
# =================================================================================

class ConnectionManager:
    """Manages WebSocket connections"""
    
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")
    
    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")
    
    async def broadcast(self, message: dict):
        """Broadcast message to all connected clients"""
        if not self.active_connections:
            return
        
        message_str = json.dumps(message, default=str)
        disconnected = set()
        
        for connection in self.active_connections:
            try:
                await connection.send_text(message_str)
            except Exception as e:
                logger.warning(f"Error sending to client: {e}")
                disconnected.add(connection)
        
        # Remove disconnected clients
        for conn in disconnected:
            self.active_connections.discard(conn)


# =================================================================================
# FastAPI Application
# =================================================================================

app = FastAPI(
    title="Huawei Solar Inverter API",
    description="Real-time Modbus TCP data from Huawei SUN2000 Inverters",
    version="1.0.0"
)

# Configure CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your React app's URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global instances
connection_manager = ConnectionManager()

# Choose data reader based on configuration
if SIMULATION_MODE:
    data_reader = SimulatedDataReader(INVERTERS_CONFIG)
else:
    data_reader = DataReaderService(INVERTERS_CONFIG)


@app.on_event("startup")
async def startup_event():
    """Initialize connections on startup"""
    logger.info("Starting Huawei Solar Modbus Server...")
    data_reader.initialize()
    data_reader.connect_all()
    
    # Start background task for data broadcasting
    asyncio.create_task(broadcast_data_loop())


@app.on_event("shutdown")
async def shutdown_event():
    """Clean up connections on shutdown"""
    logger.info("Shutting down...")
    data_reader.disconnect_all()


async def broadcast_data_loop():
    """Background task that reads data and broadcasts to all WebSocket clients"""
    while True:
        try:
            # Read data from all inverters
            inverter_data = data_reader.read_all_inverters()
            plant_summary = data_reader.get_plant_summary()
            
            # Prepare broadcast message
            message = {
                "type": "data_update",
                "timestamp": datetime.now().isoformat(),
                "plant_summary": plant_summary,
                "inverters": {name: asdict(data) for name, data in inverter_data.items()}
            }
            
            # Broadcast to all connected clients
            await connection_manager.broadcast(message)
            
            # Huawei requirement: minimum 2 second delay between Modbus reads
            await asyncio.sleep(2)
            
        except Exception as e:
            logger.error(f"Error in broadcast loop: {e}")
            await asyncio.sleep(5)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for real-time data"""
    await connection_manager.connect(websocket)
    try:
        # Send initial data
        if data_reader.latest_data:
            initial_message = {
                "type": "initial_data",
                "timestamp": datetime.now().isoformat(),
                "plant_summary": data_reader.get_plant_summary(),
                "inverters": {name: asdict(data) for name, data in data_reader.latest_data.items()}
            }
            await websocket.send_json(initial_message, default=str)
        
        # Keep connection alive and handle client messages
        while True:
            data = await websocket.receive_text()
            # Handle client commands if needed
            if data == "ping":
                await websocket.send_json({"type": "pong"})
                
    except WebSocketDisconnect:
        connection_manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        connection_manager.disconnect(websocket)


@app.get("/")
async def root():
    """API root endpoint"""
    return {
        "name": "Huawei Solar Inverter API",
        "version": "1.0.0",
        "developer": "Eng. Mohamed Ezz",
        "mode": "simulation" if SIMULATION_MODE else "production",
        "endpoints": {
            "websocket": "/ws",
            "data": "/api/data",
            "summary": "/api/summary",
            "health": "/api/health"
        }
    }


@app.get("/api/data")
async def get_all_data():
    """Get current data from all inverters"""
    inverter_data = data_reader.read_all_inverters()
    return {
        "timestamp": datetime.now().isoformat(),
        "inverters": {name: asdict(data) for name, data in inverter_data.items()}
    }


@app.get("/api/summary")
async def get_summary():
    """Get plant-wide summary"""
    data_reader.read_all_inverters()
    return {
        "timestamp": datetime.now().isoformat(),
        "summary": data_reader.get_plant_summary()
    }


@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    connected_count = sum(1 for c in data_reader.clients.values() 
                         if hasattr(c, 'connected') and c.connected)
    return {
        "status": "healthy",
        "mode": "simulation" if SIMULATION_MODE else "production",
        "connected_inverters": connected_count,
        "total_inverters": len(data_reader.clients),
        "websocket_clients": len(connection_manager.active_connections)
    }


# =================================================================================
# Main Entry Point
# =================================================================================

if __name__ == "__main__":
    print("""
    ╔═══════════════════════════════════════════════════════════════╗
    ║         Huawei Solar Inverter - Modbus TCP Server            ║
    ║                                                               ║
    ║  Developer: Eng. Mohamed Ezz                                  ║
    ║  Mode: {mode}                                           ║
    ║                                                               ║
    ║  WebSocket: ws://localhost:8000/ws                            ║
    ║  API Docs: http://localhost:8000/docs                         ║
    ╚═══════════════════════════════════════════════════════════════╝
    """.format(mode="SIMULATION" if SIMULATION_MODE else "PRODUCTION"))
    
    uvicorn.run(
        "modbus_server:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
