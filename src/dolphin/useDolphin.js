// src/dolphin/useDolphin.js
import { useState, useCallback } from 'react';
import { useDolphin as useDolphinContext } from './DolphinContext';

export function useDolphin() {
    const { dolphin, loading, error } = useDolphinContext();
    const [compiling, setCompiling] = useState(false);
    const [compileResult, setCompileResult] = useState(null);
    const [preview, setPreview] = useState(null);

    // HTML Compile गर्ने
    const compile = useCallback(async (html, options = {}) => {
        if (!dolphin || loading) {
            throw new Error('DolphinCSS not ready');
        }

        setCompiling(true);
        try {
            const result = await dolphin.compile(html, {
                preview: true,
                minify: true,
                ...options
            });

            setCompileResult(result);

            // Generate preview
            if (result.success && options.generatePreview !== false) {
                const previewData = await generatePreview(result);
                setPreview(previewData);
            }

            return result;
        } catch (err) {
            throw err;
        } finally {
            setCompiling(false);
        }
    }, [dolphin, loading]);

    // Hardware access
    const useHardware = useCallback(() => {
        if (!dolphin || !dolphin.hardware) {
            return null;
        }

        return {
            capturePhoto: async (options) => {
                if (dolphin.hardware.capturePhoto) {
                    return dolphin.hardware.capturePhoto(options);
                }
            },
            getLocation: async () => {
                if (dolphin.hardware.getLocation) {
                    return dolphin.hardware.getLocation();
                }
            },
            vibrate: async (duration = 200) => {
                if (dolphin.hardware.vibrate) {
                    return dolphin.hardware.vibrate(duration);
                }
            }
        };
    }, [dolphin]);

    return {
        dolphin,
        loading,
        error,
        compiling,
        compileResult,
        preview,
        compile,
        useHardware
    };
}

// Simple preview generator
async function generatePreview(compileResult) {
    // Create canvas preview
    const canvas = document.createElement('canvas');
    canvas.width = 375;
    canvas.height = 667;
    
    const ctx = canvas.getContext('2d');
    
    // Device frame
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // App content
    ctx.fillStyle = '#2196F3';
    ctx.fillRect(20, 20, canvas.width - 40, canvas.height - 40);
    
    // Text
    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('DolphinCSS Preview', canvas.width / 2, 100);
    
    ctx.font = '14px Arial';
    ctx.fillText(`Size: ${compileResult.buffer?.length || 0} bytes`, canvas.width / 2, 130);
    ctx.fillText(`Original: ${compileResult.originalSize || 0} bytes`, canvas.width / 2, 150);
    
    return canvas.toDataURL();
}