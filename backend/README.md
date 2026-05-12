# Huawei Solar Inverter - Python Backend with WebSockets

**Developer:** Eng. Mohamed Ezz

## Overview

This Python backend connects to Huawei SUN2000 inverters via Modbus TCP and broadcasts real-time data to the React dashboard using FastAPI WebSockets.

## Architecture

```
┌─────────────────────┐     Modbus TCP      ┌──────────────────────┐
│  Huawei SUN2000     │◄───────────────────►│  Python Backend      │
│  Inverter           │    Port 502/503     │  (FastAPI + WebSocket)│
└─────────────────────┘                     └──────────┬───────────┘
                                                       │
                                                       │ WebSocket
                                                       │ ws://localhost:8000/ws
                                                       │
                                              ┌────────▼───────────┐
                                              │  React Dashboard   │
                                              │  (Real-time UI)    │
                                              └────────────────────┘
```

## Features

- ✅ **Modbus TCP Communication** - Direct connection to Huawei inverters
- ✅ **Real-time Data Broadcasting** - WebSocket push updates every 2 seconds
- ✅ **Multi-Inverter Support** - Connect to multiple inverters simultaneously
- ✅ **Simulation Mode** - Test without real hardware
- ✅ **REST API Endpoints** - HTTP access to current data
- ✅ **Auto-Reconnection** - Handles connection failures gracefully
- ✅ **Complete Register Map** - All essential Huawei SUN2000 registers

## Huawei Modbus TCP Setup

### 1. Enable Modbus TCP on Your Inverter

For Huawei Smart Dongle (SDongleA-05):
- Open the **FusionSolar App**
- Go to **Communication Configuration**
- Enable **Modbus-TCP** (select "Enabled (Unrestricted)")
- Default port: **502**

### 2. Network Requirements

- Inverter and server must be on the same network
- Port **502** must be accessible (check firewall rules)
- Huawei devices support only **one simultaneous connection**

## Installation

### 1. Install Python Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 2. Configure Inverters

Edit `modbus_server.py` and update the `INVERTERS_CONFIG`:

```python
INVERTERS_CONFIG = [
    InverterConfig(
        name="Inverter #1", 
        host="192.168.1.100",  # Your inverter's IP address
        port=502,              # Modbus TCP port
        unit_id=1              # Modbus slave address
    ),
    # Add more inverters as needed
]
```

### 3. Enable Production Mode

Set `SIMULATION_MODE = False` in `modbus_server.py` when connecting to real hardware.

## Running the Server

### Start the Backend

```bash
cd backend
python modbus_server.py
```

The server will start on:
- **WebSocket:** `ws://localhost:8000/ws`
- **API Docs:** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/api/health`

### Output Example

```
╔═══════════════════════════════════════════════════════════════╗
║         Huawei Solar Inverter - Modbus TCP Server            ║
║                                                               ║
║  Developer: Eng. Mohamed Ezz                                  ║
║  Mode: SIMULATION                                             ║
║                                                               ║
║  WebSocket: ws://localhost:8000/ws                            ║
║  API Docs: http://localhost:8000/docs                         ║
╚═══════════════════════════════════════════════════════════════╝
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | API information |
| `/ws` | WebSocket | Real-time data stream |
| `/api/data` | GET | Current data from all inverters |
| `/api/summary` | GET | Plant-wide summary statistics |
| `/api/health` | GET | System health check |

## WebSocket Message Format

### Data Update Message

```json
{
  "type": "data_update",
  "timestamp": "2024-01-15T14:30:00.000Z",
  "plant_summary": {
    "total_power_kw": 4823.45,
    "total_power_mw": 4.823,
    "daily_yield_kwh": 38450.2,
    "monthly_yield_mwh": 1245.6,
    "total_co2_reduction_tons": 892.4,
    "online_inverters": 7,
    "total_inverters": 8,
    "average_efficiency": 96.2,
    "plant_status": "Healthy"
  },
  "inverters": {
    "Inverter #1": {
      "name": "Inverter #1",
      "timestamp": "2024-01-15T14:30:00.000Z",
      "status": "Grid-Connected (Normal)",
      "status_code": 2,
      "input_power": 623.45,
      "active_power": 602.78,
      "reactive_power": 12.3,
      "power_factor": 0.998,
      "voltage_ab": 380.5,
      "voltage_bc": 380.2,
      "voltage_ca": 380.8,
      "phase_voltage_a": 220.1,
      "phase_voltage_b": 220.3,
      "phase_voltage_c": 219.9,
      "current_a": 912.5,
      "current_b": 915.2,
      "current_c": 910.8,
      "pv1_voltage": 650.2,
      "pv1_current": 10.5,
      "pv2_voltage": 648.8,
      "pv2_current": 10.3,
      "total_yield": 125000.5,
      "daily_yield": 156.8,
      "efficiency": 96.7,
      "temperature": 45.2,
      "connected": true
    }
  }
}
```

## Modbus Register Map

| Register | Data Type | Scale | Description |
|----------|-----------|-------|-------------|
| 32000 | UINT16 | - | Device Status |
| 32016-32019 | INT16 | 0.1/0.01 | PV String 1-2 Voltage/Current |
| 32064 | INT32 | 0.001 | DC Input Power (W→kW) |
| 32066-32070 | INT16 | 0.1 | Line Voltages A-B, B-C, C-A |
| 32072-32076 | INT32 | 0.001 | Phase Currents A, B, C |
| 32080 | INT32 | 0.001 | AC Active Power (W→kW) |
| 32082 | INT32 | 0.001 | Reactive Power |
| 32084 | INT16 | 0.001 | Power Factor |
| 32086 | UINT16 | 0.1 | Efficiency (%) |
| 32087 | INT16 | 0.1 | Internal Temperature (°C) |
| 32106 | UINT32 | 0.01 | Total Energy Yield (kWh) |
| 32114 | UINT32 | 0.01 | Daily Energy Yield (kWh) |

## Connecting React Dashboard

Update the WebSocket URL in `src/App.tsx`:

```typescript
const WEBSOCKET_URL = 'ws://localhost:8000/ws';
```

Or for production:

```typescript
const WEBSOCKET_URL = 'wss://your-domain.com/ws';
```

## Troubleshooting

### Connection Timeout

```
ERROR: Connection timeout to inverter
```

**Solution:**
- Verify inverter IP address is correct
- Check network connectivity: `ping 192.168.1.100`
- Ensure Modbus TCP is enabled on the inverter
- Check firewall rules for port 502

### Read Errors

```
ERROR: Modbus error reading address 32064
```

**Solution:**
- Increase timeout value in configuration
- Ensure no other device is connected to the inverter
- Check firmware version (SPC120+ required)

### Connection Interrupted

```
WARNING: Connection interrupted
```

**Solution:**
- Huawei inverters support only ONE connection at a time
- Disconnect any other Modbus clients
- The script will auto-reconnect

## Production Deployment

### Using Docker

```dockerfile
FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY modbus_server.py .

EXPOSE 8000
CMD ["python", "modbus_server.py"]
```

### Using Systemd (Linux)

Create `/etc/systemd/system/solar-modbus.service`:

```ini
[Unit]
Description=Huawei Solar Modbus Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/solar-backend
ExecStart=/usr/bin/python3 modbus_server.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl enable solar-modbus
sudo systemctl start solar-modbus
sudo systemctl status solar-modbus
```

## Security Notes

- ⚠️ In production, use HTTPS/WSS (TLS encryption)
- ⚠️ Implement authentication for WebSocket connections
- ⚠️ Restrict CORS origins to your domain only
- ⚠️ Use environment variables for sensitive configuration

## License

Developed by **Eng. Mohamed Ezz**

## Support

For issues or questions, please contact the developer.
