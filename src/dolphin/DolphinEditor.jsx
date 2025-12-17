// src/dolphin/DolphinEditor.jsx
import React, { useState } from 'react';
import { useDolphin } from './useDolphin';

const DEFAULT_HTML = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>नेपाली एप</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
            font-family: 'Arial', sans-serif;
            background: linear-gradient(135deg, #667eea, #764ba2);
            min-height: 100vh;
            padding: 20px;
        }
        .app {
            max-width: 800px;
            margin: 0 auto;
            background: white;
            border-radius: 15px;
            padding: 30px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.1);
        }
        h1 { 
            color: #333;
            margin-bottom: 20px;
            text-align: center;
        }
        .btn {
            background: #4CAF50;
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-size: 16px;
            cursor: pointer;
            margin: 10px;
            transition: all 0.3s;
        }
        .btn:hover {
            background: #45a049;
            transform: translateY(-2px);
        }
        .btn-danger {
            background: #f44336;
        }
        .btn-danger:hover {
            background: #d32f2f;
        }
    </style>
</head>
<body>
    <div class="app">
        <h1>नमस्ते डोल्फिनCSS 🐬</h1>
        <p style="text-align: center; margin-bottom: 20px; color: #666;">
            यो तपाईंको मोबाइल एप हो
        </p>
        
        <div style="text-align: center;">
            <button class="btn" onclick="handleClick()">
                📱 एप सुरु गर्नुहोस्
            </button>
            <button class="btn" onclick="showInfo()">
                ℹ️ जानकारी
            </button>
            <button class="btn btn-danger" onclick="logout()">
                🚪 लगआउट
            </button>
        </div>
    </div>

    <script>
        function handleClick() {
            alert('नमस्ते! एप सुरु भयो।');
        }
        
        function showInfo() {
            alert('डोल्फिनCSS: HTML → Native App Compiler');
        }
        
        function logout() {
            if (confirm('के तपाईं लगआउट गर्न चाहनुहुन्छ?')) {
                window.location.href = '/logout';
            }
        }
    </script>
</body>
</html>
`;

export function DolphinEditor() {
    const { compile, compiling, preview, compileResult } = useDolphin();
    const [html, setHtml] = useState(DEFAULT_HTML);
    const [platform, setPlatform] = useState('web');

    const handleCompile = async () => {
        try {
            await compile(html, { 
                platform,
                minify: true,
                compress: true 
            });
        } catch (error) {
            alert(`Compilation failed: ${error.message}`);
        }
    };

    const handleExport = () => {
        if (!compileResult?.buffer) {
            alert('पहिले compile गर्नुहोस्');
            return;
        }

        // Download binary
        const blob = new Blob([compileResult.buffer], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `app-${platform}.dolphin`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="dolphin-editor">
            <div className="editor-header">
                <h2>📝 HTML Editor</h2>
                <div className="platform-selector">
                    <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                        <option value="web">🌐 Web</option>
                        <option value="android">🤖 Android</option>
                        <option value="ios">🍎 iOS</option>
                        <option value="canvas">🎨 Canvas</option>
                    </select>
                </div>
            </div>

            <div className="editor-container">
                <div className="code-panel">
                    <textarea
                        value={html}
                        onChange={(e) => setHtml(e.target.value)}
                        placeholder="Type HTML here..."
                        rows={15}
                        spellCheck={false}
                    />
                    
                    <div className="editor-actions">
                        <button 
                            onClick={handleCompile}
                            disabled={compiling}
                            className="compile-btn"
                        >
                            {compiling ? '⏳ Compiling...' : '🚀 Compile HTML'}
                        </button>
                        
                        <button 
                            onClick={handleExport}
                            disabled={!compileResult}
                            className="export-btn"
                        >
                            💾 Export Binary
                        </button>
                        
                        <button 
                            onClick={() => setHtml(DEFAULT_HTML)}
                            className="reset-btn"
                        >
                            🔄 Reset
                        </button>
                    </div>
                </div>

                <div className="preview-panel">
                    <h3>📱 {platform.toUpperCase()} Preview</h3>
                    
                    {preview ? (
                        <img 
                            src={preview} 
                            alt="Preview" 
                            className="preview-image"
                        />
                    ) : (
                        <div className="preview-placeholder">
                            <p>Compile गर्दा preview देखिनेछ</p>
                        </div>
                    )}
                    
                    {compileResult && (
                        <div className="compile-stats">
                            <h4>📊 Compilation Stats</h4>
                            <div className="stats-grid">
                                <div className="stat-item">
                                    <span className="stat-label">Original Size:</span>
                                    <span className="stat-value">{compileResult.originalSize || html.length} bytes</span>
                                </div>
                                <div className="stat-item">
                                    <span className="stat-label">Compiled Size:</span>
                                    <span className="stat-value">{compileResult.buffer?.length || 0} bytes</span>
                                </div>
                                <div className="stat-item">
                                    <span className="stat-label">Compression:</span>
                                    <span className="stat-value">
                                        {compileResult.originalSize && compileResult.buffer?.length 
                                            ? `${((compileResult.buffer.length / compileResult.originalSize) * 100).toFixed(1)}%`
                                            : 'N/A'}
                                    </span>
                                </div>
                                <div className="stat-item">
                                    <span className="stat-label">Status:</span>
                                    <span className={`stat-value ${compileResult.success ? 'success' : 'error'}`}>
                                        {compileResult.success ? '✅ Success' : '❌ Failed'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}