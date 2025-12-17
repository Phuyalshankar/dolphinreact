// src/dolphin/DolphinContext.jsx
import React, { createContext, useContext, useState, useEffect } from 'react';

// DolphinJS global load गर्ने
const loadDolphin = () => {
    if (window.DolphinCSS) {
        return Promise.resolve(window.DolphinCSS);
    }
    
    // Load from public folder
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/dolphin.js';
        script.onload = () => {
            if (window.DolphinCSS) {
                resolve(window.DolphinCSS);
            } else {
                reject(new Error('DolphinCSS not loaded'));
            }
        };
        script.onerror = (err) => {
            console.error('Failed to load dolphin.js:', err);
            reject(new Error('Failed to load DolphinCSS script'));
        };
        document.head.appendChild(script);
    });
};

const DolphinContext = createContext(null);

export function DolphinProvider({ children }) {
    const [dolphin, setDolphin] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true;
        
        const initDolphin = async () => {
            try {
                console.log('Loading DolphinCSS...');
                const dolphinLib = await loadDolphin();
                
                if (!isMounted) return;
                
                if (!dolphinLib || !dolphinLib.create) {
                    throw new Error('DolphinCSS.create not found');
                }
                
                const instance = dolphinLib.create({
                    debug: process.env.NODE_ENV === 'development'
                });
                
                if (!isMounted) return;
                
                setDolphin(instance);
                console.log('DolphinCSS loaded successfully');
            } catch (err) {
                console.error('DolphinCSS initialization error:', err);
                if (isMounted) {
                    setError(err.message || 'Failed to initialize DolphinCSS');
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        initDolphin();

        return () => {
            isMounted = false;
            if (dolphin && dolphin.destroy) {
                dolphin.destroy();
            }
        };
    }, []);

    return (
        <DolphinContext.Provider value={{ dolphin, loading, error }}>
            {children}
        </DolphinContext.Provider>
    );
}

export function useDolphin() {
    const context = useContext(DolphinContext);
    if (!context) {
        throw new Error('useDolphin must be used within DolphinProvider');
    }
    return context;
}