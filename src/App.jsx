import { useState, useEffect, useRef } from 'react';
import './App.css';

// ------------------------------------------------------------------
// 👇 PASTE YOUR FIREBASE LINK HERE (Make sure it ends with /ip.json)
const FIREBASE_URL = "https://smart-light-baab0-default-rtdb.firebaseio.com/ip.json";
// ------------------------------------------------------------------

function hhmmss(totalSec) {
  totalSec = Number(totalSec) || 0;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function App() {
  const [ip, setIp] = useState('');
  const [data, setData] = useState(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState('Initializing...');
  const [lastUpdated, setLastUpdated] = useState(null);
  const mountedRef = useRef(true);

  // 1. get the IP from Firebase
  useEffect(() => {
    const getCloudIp = async () => {
      setStatus('☁ Fetching device IP from cloud...');
      try {
        const response = await fetch(FIREBASE_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const cloudIp = await response.json();
        if (cloudIp) {
          setIp(cloudIp);
          setStatus('✅ IP found: ' + cloudIp + '. Connecting...');
        } else {
          setStatus('⚠ No IP found in cloud DB');
        }
      } catch (err) {
        setStatus('❌ Cloud error: ' + err.message);
      }
    };
    getCloudIp();
    return () => { mountedRef.current = false; };
  }, []);

  // 2. connect & poll the device when IP exists
  useEffect(() => {
    if (!ip) return;
    let mounted = true;
    mountedRef.current = true;

    const connectToDevice = async () => {
      try {
        const base = `http://${ip.replace(/(^\w+:|^)\/\//, '').replace(/\/$/, '')}`;
        const resp = await fetch(`${base}/status`, { cache: 'no-store' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const json = await resp.json();
        if (!mounted) return;
        setData(json);
        setConnected(true);
        setStatus('Online');
        setLastUpdated(new Date());
      } catch (err) {
        if (!mounted) return;
        setConnected(false);
        setStatus('⏳ Connecting to ' + ip + '...');
      }
    };

    connectToDevice(); // first attempt
    const id = setInterval(connectToDevice, 2000); // poll
    return () => { mounted = false; clearInterval(id); };
  }, [ip]);

  // toggle maintenance (/toggle)
  const toggleOverride = async () => {
    if (!ip) return alert('No device IP available');
    try {
      const base = `http://${ip.replace(/(^\w+:|^)\/\//, '').replace(/\/$/, '')}`;
      await fetch(`${base}/toggle`);
      // refresh immediately
      const resp = await fetch(`${base}/status`, { cache: 'no-store' });
      if (resp.ok) {
        const json = await resp.json();
        setData(json);
        setConnected(true);
        setLastUpdated(new Date());
        setStatus('Online');
      }
    } catch (err) {
      alert('Failed to toggle: ' + err.message);
    }
  };

  // energy calc (same logic)
  const calcEnergy = (d) => {
    const onSec = Number(d?.on_seconds ?? d?.onSeconds ?? 0) || 0;
    const powerW = Number(d?.power_watts ?? d?.power ?? 9) || 9;
    const kwh = (onSec / 3600) * (powerW / 1000);
    return kwh;
  };

  // UI helpers
  const energyKwh = calcEnergy(data || {});
  const onSec = Number(data?.on_seconds ?? data?.onSeconds ?? 0) || 0;
  const powerW = Number(data?.power_watts ?? data?.power ?? 9) || 9;

  // visual gauge percent (for display only) - assume 1 kWh as friendly full scale
  const gaugePercent = Math.min(1, energyKwh / 1) * 100;

  return (
    <div className="container">
      <header className="topbar">
        <div className="brand">
          <div className="logo">💡</div>
          <div>
            <h1>Smart Light • Dashboard</h1>
            <div className="small">ESP32 + PIR • Live monitoring</div>
          </div>
        </div>

        <div className="right">
          <div className={`chip ${connected ? 'chip-online' : 'chip-offline'}`}>
            {connected ? 'ONLINE' : 'SEARCHING'}
          </div>
          <div className="ipbox">
            <div className="muted">Device IP</div>
            <div className="ipval">{ip || '—'}</div>
          </div>
        </div>
      </header>

      <main>
        <section className="status-row card">
          <div className="status-left">
            <div className={`light-card ${data?.relay ? 'on' : 'off'}`}>
              <div className="bulb">
                <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden>
                  <path d="M9 21h6v-1.5H9V21z" fill="currentColor" />
                  <path d="M12 2a6 6 0 00-4 10.8V16a2 2 0 002 2h4a2 2 0 002-2v-3.2A6 6 0 0012 2z" fill="currentColor" />
                </svg>
              </div>
              <div className="light-meta">
                <div className="stat-title">Streetlight</div>
                <div className="stat-value">{data?.relay ? 'ON' : 'OFF'}</div>
                <div className="stat-sub">{data?.relay ? 'Illuminating' : 'Standby'}</div>
              </div>
            </div>

            <div className="motion-row">
              <div className={`motion-pill ${data?.pir ? 'motion-active' : ''}`}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                  <path d="M12 2a10 10 0 100 20 10 10 0 000-20z" fill="currentColor"/>
                </svg>
                <div className="motion-text">{data?.pir ? 'Motion Detected' : 'No Motion'}</div>
              </div>

              <div className="power-pill">
                <div className="muted">Lamp Power</div>
                <div className="bold">{powerW} W</div>
              </div>
            </div>
          </div>

          <div className="status-right">
            <div className="gauge-card">
              <div className="gauge-head">
                <div className="muted">Energy Used</div>
                <div className="bold">{energyKwh.toFixed(4)} kWh</div>
              </div>
              <div className="gauge">
                <div className="gauge-fill" style={{ width: `${gaugePercent}%` }} />
              </div>
              <div className="gauge-foot">
                <div className="muted">Total On Time</div>
                <div className="mono">{hhmmss(onSec)}</div>
              </div>
            </div>

            <div className="meta-card">
              <div className="muted">Last Update</div>
              <div className="mono">{lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}</div>
              <div className="muted small" style={{ marginTop: 8 }}>{status}</div>
              <button className="toggle-btn" onClick={toggleOverride}>
                {data?.override ? 'Resume Auto Mode' : 'Enable Maintenance'}
              </button>
            </div>
          </div>
        </section>

        <section className="grid card">
          <div className="mini stat">
            <div className="muted">Raw PIR</div>
            <div className="big">{String(data?.pir ?? '—')}</div>
            <div className="tiny muted">Digital Sensor Output</div>
          </div>

          <div className="mini stat">
            <div className="muted">Relay State</div>
            <div className="big">{String(data?.relay ?? '—')}</div>
            <div className="tiny muted">Hardware relay</div>
          </div>

          <div className="mini stat">
            <div className="muted">Wattage</div>
            <div className="big">{powerW} W</div>
            <div className="tiny muted">Used for energy calc</div>
          </div>

          <div className="mini stat">
            <div className="muted">Energy % (1kWh scale)</div>
            <div className="big">{gaugePercent.toFixed(0)}%</div>
            <div className="tiny muted">Visual scale</div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="muted">Tip: This UI is visual only — it does not change any device logic.</div>
        <div className="muted">Made with care • Keep device on same LAN as browser</div>
      </footer>
    </div>
  );
}

export default App;
