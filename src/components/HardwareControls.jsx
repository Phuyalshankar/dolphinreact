// src/components/HardwareControls.jsx
import React from 'react';
import { useDolphin } from '../hooks/useDolphin';

export function HardwareControls() {
    const { useHardware } = useDolphin();
    const hardware = useHardware();

    const handleCapturePhoto = async () => {
        if (!hardware) {
            alert('Hardware not available');
            return;
        }
        
        try {
            const photo = await hardware.capturePhoto({
                width: 1920,
                height: 1080,
                quality: 90
            });
            console.log('Photo captured:', photo);
            alert('Photo captured successfully!');
        } catch (error) {
            console.error('Capture failed:', error);
            alert('Photo capture failed');
        }
    };

    const handleGetLocation = async () => {
        if (!hardware) {
            alert('Hardware not available');
            return;
        }
        
        try {
            const location = await hardware.getLocation();
            console.log('Location:', location);
            alert(`Location: ${location.latitude}, ${location.longitude}`);
        } catch (error) {
            console.error('GPS failed:', error);
            alert('GPS not available');
        }
    };

    const handleVibrate = async () => {
        if (!hardware) {
            alert('Hardware not available');
            return;
        }
        
        try {
            await hardware.vibrate(200);
            console.log('Vibrated for 200ms');
        } catch (error) {
            console.error('Vibrate failed:', error);
        }
    };

    return (
        <div className="hardware-controls">
            <h3>Hardware Controls</h3>
            
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button 
                    onClick={handleCapturePhoto}
                    style={{
                        background: '#FF4081',
                        color: 'white',
                        padding: '10px 20px',
                        border: 'none',
                        borderRadius: '5px'
                    }}
                >
                    📸 Capture Photo
                </button>
                
                <button 
                    onClick={handleGetLocation}
                    style={{
                        background: '#3F51B5',
                        color: 'white',
                        padding: '10px 20px',
                        border: 'none',
                        borderRadius: '5px'
                    }}
                >
                    📍 Get Location
                </button>
                
                <button 
                    onClick={handleVibrate}
                    style={{
                        background: '#009688',
                        color: 'white',
                        padding: '10px 20px',
                        border: 'none',
                        borderRadius: '5px'
                    }}
                >
                    📳 Vibrate
                </button>
            </div>
        </div>
    );
}