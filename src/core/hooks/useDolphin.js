// src/hooks/useDolphin.js
import { useState, useEffect, useCallback } from 'react';

// तपाईंको dolphin.js import गर्ने
import dolphin from '../../dolphin-core/dolphin.js';

export function useDolphin(config = {}) {
    const [instance, setInstance] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [preview, setPreview] = useState(null);

    // Initialize DolphinCSS
    useEffect(() => {
        try {
            // तपाईंको dolphin.js use गर्दै
            const dolphinInstance = dolphin.create(config);
            setInstance(dolphinInstance);
            setLoading(false);
            
            // Cleanup
            return () => {
                if (dolphinInstance && dolphinInstance.destroy) {
                    dolphinInstance.destroy();
                }
            };
        } catch (err) {
            setError(err.message);
            setLoading(false);
        }
    }, [config]);

    // HTML Compile गर्ने function
    const compile = useCallback(async (html, options = {}) => {
        if (!instance) throw new Error('DolphinCSS not initialized');
        
        try {
            const result = await instance.compile(html, options);
            
            // Preview generate गर्ने
            if (options.preview !== false) {
                const previewData = await generatePreview(result, options);
                setPreview(previewData);
            }
            
            return result;
        } catch (err) {
            setError(err.message);
            throw err;
        }
    }, [instance]);

    // Hardware access गर्ने function
    const useHardware = useCallback(() => {
        if (!instance) return null;
        
        return {
            capturePhoto: async (options) => {
                if (instance.hardware && instance.hardware.capturePhoto) {
                    return await instance.hardware.capturePhoto(options);
                }
            },
            getLocation: async () => {
                if (instance.hardware && instance.hardware.getLocation) {
                    return await instance.hardware.getLocation();
                }
            },
            vibrate: async (duration) => {
                if (instance.hardware && instance.hardware.vibrate) {
                    return await instance.hardware.vibrate(duration);
                }
            }
        };
    }, [instance]);

    return {
        instance,
        loading,
        error,
        preview,
        compile,
        useHardware
    };
}

// Preview generate गर्ने helper
async function generatePreview(compileResult, options) {
    // Simple preview generation
    const canvas = document.createElement('canvas');
    canvas.width = options.width || 375;
    canvas.height = options.height || 667;
    
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#2196F3';
    ctx.fillRect(20, 20, canvas.width - 40, canvas.height - 40);
    
    ctx.fillStyle = '#fff';
    ctx.font = '16px Arial';
    ctx.fillText('DolphinCSS Preview', 50, 100);
    ctx.fillText(`Size: ${compileResult.buffer?.length || 0} bytes`, 50, 130);
    
    return canvas.toDataURL();
}