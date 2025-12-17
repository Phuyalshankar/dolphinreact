// src/App.jsx
import React, { useState } from 'react';
import { DolphinProvider } from './dolphin/DolphinContext';
import { DolphinEditor } from './dolphin/DolphinEditor';
import { HardwarePanel } from './dolphin/HardwarePanel';
import './styles/App.css';

function App() {
    const [activeTab, setActiveTab] = useState('editor');

    return (
        <DolphinProvider>
            <div className="app">
                <header className="app-header">
                    <h1>🐬 DolphinCSS Studio</h1>
                    <p className="subtitle">HTML → Native App Compiler</p>
                </header>

                <nav className="app-nav">
                    <button 
                        className={`nav-btn ${activeTab === 'editor' ? 'active' : ''}`}
                        onClick={() => setActiveTab('editor')}
                    >
                        📝 HTML Editor
                    </button>
                    <button 
                        className={`nav-btn ${activeTab === 'hardware' ? 'active' : ''}`}
                        onClick={() => setActiveTab('hardware')}
                    >
                        🔧 Hardware
                    </button>
                    <button 
                        className={`nav-btn ${activeTab === 'export' ? 'active' : ''}`}
                        onClick={() => setActiveTab('export')}
                    >
                        📦 Export
                    </button>
                </nav>

                <main className="app-main">
                    {activeTab === 'editor' && <DolphinEditor />}
                    {activeTab === 'hardware' && <HardwarePanel />}
                    {activeTab === 'export' && (
                        <div className="export-panel">
                            <h2>📦 Export Options</h2>
                            <div className="export-grid">
                                <div className="export-card">
                                    <h3>🤖 Android APK</h3>
                                    <p>Export as Android App</p>
                                    <button className="export-option-btn">
                                        Build APK
                                    </button>
                                </div>
                                <div className="export-card">
                                    <h3>🍎 iOS App</h3>
                                    <p>Export as iOS App</p>
                                    <button className="export-option-btn">
                                        Build IPA
                                    </button>
                                </div>
                                <div className="export-card">
                                    <h3>🌐 Web App</h3>
                                    <p>Export as Web App</p>
                                    <button className="export-option-btn">
                                        Build Web
                                    </button>
                                </div>
                                <div className="export-card">
                                    <h3>🔧 Embedded</h3>
                                    <p>Export for Arduino/ESP32</p>
                                    <button className="export-option-btn">
                                        Build Firmware
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>

                <footer className="app-footer">
                    <p>🚀 DolphinCSS v1.0.0 | Made with ❤️ for Nepal</p>
                    <p className="footer-links">
                        <a href="#">Documentation</a> • 
                        <a href="#">Examples</a> • 
                        <a href="#">GitHub</a>
                    </p>
                </footer>
            </div>
        </DolphinProvider>
    );
}

export default App;