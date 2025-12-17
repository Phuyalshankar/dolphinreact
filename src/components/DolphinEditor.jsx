// src/components/DolphinEditor.jsx
import React, { useState } from 'react';
import { useDolphin } from '../hooks/useDolphin';

export function DolphinEditor() {
    const [html, setHtml] = useState(`
<!DOCTYPE html>
<html>
<head>
    <title>नेपाली एप</title>
    <style>
        body { font-family: Arial; padding: 20px; }
        .btn { background: #4CAF50; color: white; padding: 10px; border: none; }
    </style>
</head>
<body>
    <h1>नमस्ते डोल्फिनCSS</h1>
    <button class="btn" onclick="alert('नमस्ते!')">क्लिक गर्नुहोस्</button>
</body>
</html>
    `);
    
    const { compile, preview, loading } = useDolphin();
    const [compileResult, setCompileResult] = useState(null);

    const handleCompile = async () => {
        try {
            const result = await compile(html, {
                preview: true,
                platform: 'web'
            });
            setCompileResult(result);
            console.log('Compiled successfully:', result);
        } catch (error) {
            console.error('Compilation failed:', error);
        }
    };

    return (
        <div className="dolphin-editor">
            <div className="editor-section">
                <h3>HTML Editor</h3>
                <textarea
                    value={html}
                    onChange={(e) => setHtml(e.target.value)}
                    rows="15"
                    style={{ width: '100%', fontFamily: 'monospace' }}
                />
                
                <button 
                    onClick={handleCompile}
                    disabled={loading}
                    style={{
                        background: '#2196F3',
                        color: 'white',
                        padding: '10px 20px',
                        border: 'none',
                        marginTop: '10px'
                    }}
                >
                    {loading ? 'Compiling...' : '📦 Compile HTML'}
                </button>
            </div>
            
            <div className="preview-section">
                <h3>Preview</h3>
                {preview && (
                    <img 
                        src={preview} 
                        alt="Preview" 
                        style={{ 
                            border: '1px solid #ccc',
                            maxWidth: '100%'
                        }}
                    />
                )}
                
                {compileResult && (
                    <div className="compile-stats">
                        <p><strong>Compilation Stats:</strong></p>
                        <p>Original Size: {html.length} bytes</p>
                        <p>Compressed Size: {compileResult.buffer?.length || 0} bytes</p>
                        <p>Compression Ratio: {
                            compileResult.metrics?.ratio ? 
                            `${compileResult.metrics.ratio}x` : 'N/A'
                        }</p>
                    </div>
                )}
            </div>
        </div>
    );
}