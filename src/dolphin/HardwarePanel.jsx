// src/dolphin/HardwarePanel.jsx
import React, { useState } from 'react';
import { useDolphin } from './useDolphin';

export function HardwarePanel() {
    const { useHardware } = useDolphin();
    const hardware = useHardware();
    const [photo, setPhoto] = useState(null);
    const [location, setLocation] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleCapturePhoto = async () => {
        if (!hardware) {
            alert('Hardware access not available');
            return;
        }

        setLoading(true);
        try {
            const result = await hardware.capturePhoto({
                width: 800,
                height: 600,
                quality: 90
            });
            setPhoto(result);
            alert('📸 Photo captured successfully!');
        } catch (error) {
            alert(`Photo capture failed: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleGetLocation = async () => {
        if (!hardware) {
            alert('GPS not available');
            return;
        }

        setLoading(true);
        try {
            const loc = await hardware.getLocation();
            setLocation(loc);
            alert(`📍 Location: ${loc.latitude}, ${loc.longitude}`);
        } catch (error) {
            alert(`GPS failed: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleVibrate = async () => {
        if (!hardware) {
            alert('Vibration not available');
            return;
        }

        try {
            await hardware.vibrate(300);
            alert('📳 Device vibrated!');
        } catch (error) {
            alert(`Vibration failed: ${error.message}`);
        }
    };

    return (
        <div className="hardware-panel">
            <h2>🔧 Hardware Controls</h2>
            
            <div className="hardware-grid">
                <div className="hardware-card">
                    <h3>📸 Camera</h3>
                    <p>Capture photos from device camera</p>
                    <button 
                        onClick={handleCapturePhoto}
                        disabled={loading || !hardware}
                        className="hardware-btn camera-btn"
                    >
                        {loading ? 'Capturing...' : 'Capture Photo'}
                    </button>
                    
                    {photo && (
                        <div className="photo-preview">
                            <p>📷 Photo captured ({photo.size || 0} bytes)</p>
                        </div>
                    )}
                </div>

                <div className="hardware-card">
                    <h3>📍 GPS</h3>
                    <p>Get current location</p>
                    <button 
                        onClick={handleGetLocation}
                        disabled={loading || !hardware}
                        className="hardware-btn gps-btn"
                    >
                        {loading ? 'Getting location...' : 'Get Location'}
                    </button>
                    
                    {location && (
                        <div className="location-info">
                            <p>Lat: {location.latitude}</p>
                            <p>Lng: {location.longitude}</p>
                        </div>
                    )}
                </div>

                <div className="hardware-card">
                    <h3>📳 Vibration</h3>
                    <p>Vibrate device</p>
                    <button 
                        onClick={handleVibrate}
                        disabled={!hardware}
                        className="hardware-btn vibrate-btn"
                    >
                        Vibrate Device
                    </button>
                </div>

                <div className="hardware-card">
                    <h3>⚡ Sensors</h3>
                    <p>Access device sensors</p>
                    <button 
                        onClick={async () => {
                            if (hardware && hardware.readSensors) {
                                const sensors = await hardware.readSensors();
                                alert(`Sensors: ${JSON.stringify(sensors, null, 2)}`);
                            }
                        }}
                        disabled={!hardware}
                        className="hardware-btn sensor-btn"
                    >
                        Read Sensors
                    </button>
                </div>
            </div>
        </div>
    );
}