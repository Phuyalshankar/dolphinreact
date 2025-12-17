'use strict';

// ==============================================
// 🎯 LVGL/LCD RENDER ENGINE CORE
// ==============================================

class DolphinRenderer {
    constructor(config = {}) {
        this.config = {
            engine: 'auto', // lvgl, qt, flutter, react_native, html5
            display: {
                width: 320,
                height: 240,
                colorDepth: 16, // 1, 8, 16, 24, 32
                rotation: 0,
                pixelFormat: 'RGB565'
            },
            memory: {
                bufferCount: 2,
                useDMA: false,
                doubleBuffer: true
            },
            performance: {
                fps: 60,
                vsync: true,
                hardwareAccel: true
            },
            theme: {
                primary: '#2196F3',
                secondary: '#4CAF50',
                dark: false
            },
            debug: false,
            ...config
        };
        
        this.engine = this.detectEngine();
        this.canvas = null;
        this.context = null;
        this.buffers = [];
        this.currentBuffer = 0;
        this.elements = new Map();
        this.animations = [];
        this.lastFrameTime = 0;
        this.frameCount = 0;
        this.fps = 0;
        
        this.initEngine();
    }
    
    detectEngine() {
        // Auto-detect available rendering engine
        const engines = [
            'lvgl',
            'qt',
            'flutter',
            'react_native',
            'html5',
            'canvas',
            'terminal',
            'epaper'
        ];
        
        // Check environment
        if (typeof LVGL !== 'undefined') return 'lvgl';
        if (typeof Qt !== 'undefined') return 'qt';
        if (typeof Flutter !== 'undefined') return 'flutter';
        if (typeof ReactNative !== 'undefined') return 'react_native';
        if (typeof document !== 'undefined') return 'html5';
        if (typeof process !== 'undefined') {
            // Check for embedded platforms
            if (process.env.LVGL_PATH) return 'lvgl';
            if (process.env.QT_PATH) return 'qt';
        }
        
        return this.config.engine !== 'auto' ? this.config.engine : 'html5';
    }
    
    initEngine() {
        this.log('info', `Initializing ${this.engine.toUpperCase()} render engine`);
        
        switch(this.engine) {
            case 'lvgl':
                this.initLVGL();
                break;
            case 'qt':
                this.initQT();
                break;
            case 'flutter':
                this.initFlutter();
                break;
            case 'react_native':
                this.initReactNative();
                break;
            case 'html5':
                this.initHTML5();
                break;
            case 'canvas':
                this.initCanvas();
                break;
            case 'terminal':
                this.initTerminal();
                break;
            case 'epaper':
                this.initEPaper();
                break;
            default:
                this.log('error', `Unsupported engine: ${this.engine}`);
                this.initHTML5(); // Fallback
        }
        
        this.createBuffers();
        this.startRenderLoop();
    }
    
    // ==============================================
    // 🎨 LVGL ENGINE (Embedded Devices)
    // ==============================================
    
    initLVGL() {
        this.log('info', 'Initializing LVGL engine for embedded devices');
        
        // LVGL configuration
        this.lvglConfig = {
            tickPeriod: 5, // ms
            colorDepth: this.config.display.colorDepth,
            displayWidth: this.config.display.width,
            displayHeight: this.config.display.height,
            bufferSize: this.config.display.width * this.config.display.height * (this.config.display.colorDepth / 8),
            flushCallback: this.flushLVGL.bind(this),
            inputCallback: this.handleLVGLInput.bind(this)
        };
        
        // Initialize LVGL
        if (typeof lv_init !== 'function') {
            this.log('error', 'LVGL library not loaded');
            return;
        }
        
        lv_init();
        
        // Create display buffer
        this.lvglBuffer1 = new Uint8Array(this.lvglConfig.bufferSize);
        this.lvglBuffer2 = this.config.memory.doubleBuffer ? 
            new Uint8Array(this.lvglConfig.bufferSize) : null;
        
        // Initialize display
        this.lvglDisplay = lv_disp_drv_init();
        this.lvglDisplay.hor_res = this.lvglConfig.displayWidth;
        this.lvglDisplay.ver_res = this.lvglConfig.displayHeight;
        this.lvglDisplay.flush_cb = this.lvglConfig.flushCallback;
        this.lvglDisplay.buffer = {
            buf1: this.lvglBuffer1,
            buf2: this.lvglBuffer2,
            size: this.lvglConfig.bufferSize
        };
        
        lv_disp_drv_register(this.lvglDisplay);
        
        // Initialize input device
        this.lvglInput = lv_indev_drv_init();
        this.lvglInput.type = LV_INDEV_TYPE_POINTER;
        this.lvglInput.read_cb = this.lvglConfig.inputCallback;
        lv_indev_drv_register(this.lvglInput);
        
        // Set theme
        lv_theme_set_current(lv_theme_material_init(
            lv_color_hex(parseInt(this.config.theme.primary.substring(1), 16)),
            lv_color_hex(parseInt(this.config.theme.secondary.substring(1), 16)),
            this.config.theme.dark ? 1 : 0,
            LV_FONT_DEFAULT
        ));
        
        this.log('success', 'LVGL engine initialized');
    }
    
    flushLVGL(disp, area, color) {
        // Called by LVGL when screen needs update
        // This should send buffer to actual display hardware
        
        const buffer = disp.buffer.buf1 || disp.buffer.buf2;
        const bufferSize = (area.x2 - area.x1 + 1) * (area.y2 - area.y1 + 1) * (this.lvglConfig.colorDepth / 8);
        
        // In real implementation, this would send to SPI/I2C/Parallel display
        this.sendToDisplay(buffer, area, bufferSize);
        
        // Notify LVGL that flushing is complete
        lv_disp_flush_ready(disp);
    }
    
    handleLVGLInput(data) {
        // Handle touch screen input
        if (this.inputQueue && this.inputQueue.length > 0) {
            const input = this.inputQueue.shift();
            data.point.x = input.x;
            data.point.y = input.y;
            data.state = input.pressed ? LV_INDEV_STATE_PR : LV_INDEV_STATE_REL;
            return true;
        }
        return false;
    }
    
    // ==============================================
    // 🖥️ HTML5/CANVAS ENGINE (Browser)
    // ==============================================
    
    initHTML5() {
        this.log('info', 'Initializing HTML5 Canvas engine');
        
        // Create canvas element
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.config.display.width;
        this.canvas.height = this.config.display.height;
        this.canvas.style.border = '1px solid #ccc';
        this.canvas.style.imageRendering = 'pixelated';
        
        // Get context
        this.context = this.canvas.getContext('2d', {
            alpha: false,
            desynchronized: true
        });
        
        // Clear canvas
        this.clearCanvas();
        
        // Append to body if in browser
        if (typeof document !== 'undefined' && document.body) {
            document.body.appendChild(this.canvas);
        }
        
        // Setup input handling
        this.setupCanvasInput();
        
        this.log('success', 'HTML5 Canvas engine initialized');
    }
    
    clearCanvas() {
        if (this.context) {
            this.context.fillStyle = this.config.theme.dark ? '#000' : '#FFF';
            this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }
    
    setupCanvasInput() {
        if (!this.canvas) return;
        
        this.inputQueue = [];
        
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.inputQueue.push({
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
                pressed: true,
                type: 'touch'
            });
        });
        
        this.canvas.addEventListener('mouseup', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.inputQueue.push({
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
                pressed: false,
                type: 'touch'
            });
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            if (e.buttons === 1) {
                const rect = this.canvas.getBoundingClientRect();
                this.inputQueue.push({
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top,
                    pressed: true,
                    type: 'touch'
                });
            }
        });
        
        // Touch events
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            this.inputQueue.push({
                x: touch.clientX - rect.left,
                y: touch.clientY - rect.top,
                pressed: true,
                type: 'touch'
            });
        });
        
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            const touch = e.changedTouches[0];
            const rect = this.canvas.getBoundingClientRect();
            this.inputQueue.push({
                x: touch.clientX - rect.left,
                y: touch.clientY - rect.top,
                pressed: false,
                type: 'touch'
            });
        });
        
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            this.inputQueue.push({
                x: touch.clientX - rect.left,
                y: touch.clientY - rect.top,
                pressed: true,
                type: 'touch'
            });
        });
    }
    
    // ==============================================
    // 🎭 TERMINAL ENGINE (CLI/SSH)
    // ==============================================
    
    initTerminal() {
        this.log('info', 'Initializing Terminal render engine');
        
        // Terminal character-based rendering
        this.terminal = {
            width: Math.floor(this.config.display.width / 8),
            height: Math.floor(this.config.display.height / 16),
            buffer: [],
            chars: ' .,:;irsXA253hMHGS#9B&@'.split('')
        };
        
        // Initialize buffer
        for (let y = 0; y < this.terminal.height; y++) {
            this.terminal.buffer[y] = [];
            for (let x = 0; x < this.terminal.width; x++) {
                this.terminal.buffer[y][x] = ' ';
            }
        }
        
        this.log('success', `Terminal engine: ${this.terminal.width}x${this.terminal.height} chars`);
    }
    
    renderToTerminal(pixels) {
        // Convert pixel buffer to ASCII art
        let output = '\x1b[H'; // Move cursor to home
        
        for (let y = 0; y < this.terminal.height; y++) {
            for (let x = 0; x < this.terminal.width; x++) {
                // Sample pixel block
                let brightness = 0;
                const samples = 4;
                
                for (let sy = 0; sy < samples; sy++) {
                    for (let sx = 0; sx < samples; sx++) {
                        const px = x * 8 + sx * 2;
                        const py = y * 16 + sy * 4;
                        const idx = (py * this.config.display.width + px) * 3;
                        
                        if (pixels && idx < pixels.length - 2) {
                            const r = pixels[idx];
                            const g = pixels[idx + 1];
                            const b = pixels[idx + 2];
                            brightness += (r + g + b) / 3;
                        }
                    }
                }
                
                brightness /= samples * samples;
                const charIdx = Math.floor((brightness / 255) * (this.terminal.chars.length - 1));
                output += this.terminal.chars[charIdx];
            }
            output += '\n';
        }
        
        process.stdout.write(output);
    }
    
    // ==============================================
    // 📺 E-PAPER DISPLAY ENGINE (E-Ink)
    // ==============================================
    
    initEPaper() {
        this.log('info', 'Initializing E-Paper display engine');
        
        // E-Paper specific settings
        this.epaper = {
            type: this.config.epaperType || 'waveshare_2_9',
            colors: 2, // Black and white
            partialUpdate: true,
            refreshTime: 2000, // ms
            lastRefresh: 0,
            buffer: null
        };
        
        // Initialize buffer (1 bit per pixel for monochrome)
        const bufferSize = Math.ceil((this.config.display.width * this.config.display.height) / 8);
        this.epaper.buffer = new Uint8Array(bufferSize);
        
        // Clear buffer
        this.epaper.buffer.fill(0xFF); // White
        
        this.log('success', `E-Paper: ${this.config.display.width}x${this.config.display.height}, ${bufferSize} bytes buffer`);
    }
    
    renderToEPaper(pixels) {
        // Convert RGB pixels to 1-bit monochrome
        const buffer = this.epaper.buffer;
        
        for (let y = 0; y < this.config.display.height; y++) {
            for (let x = 0; x < this.config.display.width; x++) {
                const pixelIdx = (y * this.config.display.width + x) * 3;
                const bufferIdx = Math.floor((y * this.config.display.width + x) / 8);
                const bitPos = 7 - ((y * this.config.display.width + x) % 8);
                
                if (pixelIdx < pixels.length - 2) {
                    const r = pixels[pixelIdx];
                    const g = pixels[pixelIdx + 1];
                    const b = pixels[pixelIdx + 2];
                    
                    // Convert to grayscale and threshold
                    const gray = (r * 0.299 + g * 0.587 + b * 0.114);
                    const black = gray < 128;
                    
                    if (black) {
                        buffer[bufferIdx] &= ~(1 << bitPos);
                    } else {
                        buffer[bufferIdx] |= (1 << bitPos);
                    }
                }
            }
        }
        
        // Send to e-paper display (simulated)
        this.sendEPaperBuffer(buffer);
    }
    
    sendEPaperBuffer(buffer) {
        // In real implementation, this would send via SPI
        this.log('debug', `E-Paper buffer updated (${buffer.length} bytes)`);
        
        // Simulate refresh delay
        if (Date.now() - this.epaper.lastRefresh > this.epaper.refreshTime) {
            this.log('info', 'E-Paper full refresh');
            this.epaper.lastRefresh = Date.now();
        }
    }
    
    // ==============================================
    // 🎯 UNIVERSAL RENDER PIPELINE
    // ==============================================
    
    createBuffers() {
        const pixelSize = this.config.display.colorDepth / 8;
        const bufferSize = this.config.display.width * this.config.display.height * pixelSize;
        
        this.buffers = [];
        for (let i = 0; i < this.config.memory.bufferCount; i++) {
            this.buffers.push({
                id: i,
                data: new ArrayBuffer(bufferSize),
                dirty: true,
                locked: false
            });
        }
        
        this.log('debug', `Created ${this.buffers.length} buffers of ${bufferSize} bytes each`);
    }
    
    getCurrentBuffer() {
        return this.buffers[this.currentBuffer];
    }
    
    swapBuffers() {
        if (this.config.memory.doubleBuffer) {
            this.currentBuffer = (this.currentBuffer + 1) % this.buffers.length;
            
            // Mark previous buffer as dirty
            const prevBuffer = this.buffers[(this.currentBuffer + 1) % this.buffers.length];
            prevBuffer.dirty = true;
            
            return this.getCurrentBuffer();
        }
        return this.buffers[0];
    }
    
    startRenderLoop() {
        const targetFrameTime = 1000 / this.config.performance.fps;
        
        const renderFrame = (timestamp) => {
            // Calculate FPS
            if (this.lastFrameTime > 0) {
                const delta = timestamp - this.lastFrameTime;
                this.fps = 1000 / delta;
            }
            this.lastFrameTime = timestamp;
            this.frameCount++;
            
            // Process animations
            this.updateAnimations(timestamp);
            
            // Render frame
            this.render();
            
            // Schedule next frame
            if (this.config.performance.vsync) {
                requestAnimationFrame(renderFrame);
            } else {
                setTimeout(() => {
                    requestAnimationFrame(renderFrame);
                }, targetFrameTime);
            }
        };
        
        // Start render loop
        if (typeof requestAnimationFrame !== 'undefined') {
            requestAnimationFrame(renderFrame);
        } else {
            // Fallback for environments without requestAnimationFrame
            setInterval(() => {
                this.render();
            }, targetFrameTime);
        }
        
        this.log('info', `Render loop started at ${this.config.performance.fps} FPS`);
    }
    
    updateAnimations(timestamp) {
        for (let i = this.animations.length - 1; i >= 0; i--) {
            const anim = this.animations[i];
            
            if (anim.startTime === 0) {
                anim.startTime = timestamp;
            }
            
            const elapsed = timestamp - anim.startTime;
            const progress = Math.min(elapsed / anim.duration, 1);
            
            // Update value based on easing function
            const value = this.easingFunctions[anim.easing](progress);
            const currentValue = anim.from + (anim.to - anim.from) * value;
            
            // Update element property
            if (anim.element && anim.property) {
                anim.element[anim.property] = currentValue;
                anim.element.dirty = true;
            }
            
            // Check if animation is complete
            if (progress >= 1) {
                if (anim.onComplete) {
                    anim.onComplete();
                }
                this.animations.splice(i, 1);
            }
        }
    }
    
    easingFunctions = {
        linear: (t) => t,
        easeIn: (t) => t * t,
        easeOut: (t) => t * (2 - t),
        easeInOut: (t) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
        bounce: (t) => {
            if (t < 1 / 2.75) {
                return 7.5625 * t * t;
            } else if (t < 2 / 2.75) {
                t -= 1.5 / 2.75;
                return 7.5625 * t * t + 0.75;
            } else if (t < 2.5 / 2.75) {
                t -= 2.25 / 2.75;
                return 7.5625 * t * t + 0.9375;
            } else {
                t -= 2.625 / 2.75;
                return 7.5625 * t * t + 0.984375;
            }
        }
    };
    
    // ==============================================
    // 🎨 DRAWING PRIMITIVES (Universal)
    // ==============================================
    
    drawPixel(x, y, color) {
        if (x < 0 || x >= this.config.display.width || 
            y < 0 || y >= this.config.display.height) {
            return;
        }
        
        const buffer = this.getCurrentBuffer();
        const pixelSize = this.config.display.colorDepth / 8;
        const offset = (y * this.config.display.width + x) * pixelSize;
        
        if (offset + pixelSize <= buffer.data.byteLength) {
            const view = new DataView(buffer.data);
            
            switch(this.config.display.colorDepth) {
                case 1: // Monochrome
                    // Handle 1-bit packing
                    break;
                case 8: // 256 colors
                    view.setUint8(offset, this.colorTo8Bit(color));
                    break;
                case 16: // RGB565
                    view.setUint16(offset, this.colorToRGB565(color), true);
                    break;
                case 24: // RGB888
                    const rgb = this.colorToRGB(color);
                    view.setUint8(offset, rgb.r);
                    view.setUint8(offset + 1, rgb.g);
                    view.setUint8(offset + 2, rgb.b);
                    break;
                case 32: // ARGB8888
                    const argb = this.colorToARGB(color);
                    view.setUint8(offset, argb.a);
                    view.setUint8(offset + 1, argb.r);
                    view.setUint8(offset + 2, argb.g);
                    view.setUint8(offset + 3, argb.b);
                    break;
            }
            
            buffer.dirty = true;
        }
    }
    
    drawLine(x1, y1, x2, y2, color, thickness = 1) {
        // Bresenham's line algorithm
        const dx = Math.abs(x2 - x1);
        const dy = Math.abs(y2 - y1);
        const sx = (x1 < x2) ? 1 : -1;
        const sy = (y1 < y2) ? 1 : -1;
        let err = dx - dy;
        
        while(true) {
            // Draw pixel with thickness
            for (let t = 0; t < thickness; t++) {
                for (let s = 0; s < thickness; s++) {
                    this.drawPixel(x1 + t, y1 + s, color);
                }
            }
            
            if (x1 === x2 && y1 === y2) break;
            
            const e2 = 2 * err;
            if (e2 > -dy) {
                err -= dy;
                x1 += sx;
            }
            if (e2 < dx) {
                err += dx;
                y1 += sy;
            }
        }
    }
    
    drawRect(x, y, width, height, color, fill = false, thickness = 1) {
        if (fill) {
            for (let dy = 0; dy < height; dy++) {
                for (let dx = 0; dx < width; dx++) {
                    this.drawPixel(x + dx, y + dy, color);
                }
            }
        } else {
            // Top
            this.drawLine(x, y, x + width - 1, y, color, thickness);
            // Bottom
            this.drawLine(x, y + height - 1, x + width - 1, y + height - 1, color, thickness);
            // Left
            this.drawLine(x, y, x, y + height - 1, color, thickness);
            // Right
            this.drawLine(x + width - 1, y, x + width - 1, y + height - 1, color, thickness);
        }
    }
    
    drawCircle(cx, cy, radius, color, fill = false, thickness = 1) {
        if (fill) {
            // Filled circle using midpoint algorithm
            let x = radius;
            let y = 0;
            let err = 0;
            
            while (x >= y) {
                // Draw horizontal lines
                this.drawLine(cx - x, cy + y, cx + x, cy + y, color);
                this.drawLine(cx - x, cy - y, cx + x, cy - y, color);
                this.drawLine(cx - y, cy + x, cx + y, cy + x, color);
                this.drawLine(cx - y, cy - x, cx + y, cy - x, color);
                
                y++;
                err += 1 + 2 * y;
                if (2 * (err - x) + 1 > 0) {
                    x--;
                    err += 1 - 2 * x;
                }
            }
        } else {
            // Outline circle using midpoint algorithm
            let x = radius;
            let y = 0;
            let err = 0;
            
            while (x >= y) {
                // Draw 8 symmetric points
                for (let t = 0; t < thickness; t++) {
                    this.drawPixel(cx + x + t, cy + y, color);
                    this.drawPixel(cx + y, cy + x + t, color);
                    this.drawPixel(cx - y, cy + x + t, color);
                    this.drawPixel(cx - x - t, cy + y, color);
                    this.drawPixel(cx - x - t, cy - y, color);
                    this.drawPixel(cx - y, cy - x - t, color);
                    this.drawPixel(cx + y, cy - x - t, color);
                    this.drawPixel(cx + x + t, cy - y, color);
                }
                
                y++;
                err += 1 + 2 * y;
                if (2 * (err - x) + 1 > 0) {
                    x--;
                    err += 1 - 2 * x;
                }
            }
        }
    }
    
    drawText(x, y, text, color, fontSize = 12, fontFamily = 'sans-serif') {
        // Simple bitmap font rendering
        // In production, use proper font rendering
        
        const font = this.getFont(fontSize);
        
        for (let i = 0; i < text.length; i++) {
            const char = text.charAt(i);
            const charData = font[char] || font['?'];
            
            if (charData) {
                for (let dy = 0; dy < charData.height; dy++) {
                    for (let dx = 0; dx < charData.width; dx++) {
                        if (charData.data[dy * charData.width + dx]) {
                            this.drawPixel(x + dx + (i * (charData.width + 1)), y + dy, color);
                        }
                    }
                }
            }
            
            x += charData ? charData.width + 1 : 8;
        }
    }
    
    drawImage(x, y, imageData) {
        if (!imageData || !imageData.data) return;
        
        const width = imageData.width || this.config.display.width;
        const height = imageData.height || this.config.display.height;
        
        for (let dy = 0; dy < height; dy++) {
            for (let dx = 0; dx < width; dx++) {
                const pixelIdx = (dy * width + dx) * 4;
                
                if (pixelIdx + 3 < imageData.data.length) {
                    const r = imageData.data[pixelIdx];
                    const g = imageData.data[pixelIdx + 1];
                    const b = imageData.data[pixelIdx + 2];
                    const a = imageData.data[pixelIdx + 3];
                    
                    if (a > 0) {
                        const color = `rgba(${r}, ${g}, ${b}, ${a/255})`;
                        this.drawPixel(x + dx, y + dy, color);
                    }
                }
            }
        }
    }
    
    // ==============================================
    // 🎭 UI COMPONENTS (Cross-Platform)
    // ==============================================
    
    createElement(type, props = {}) {
        const element = {
            id: `element_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            type: type,
            x: props.x || 0,
            y: props.y || 0,
            width: props.width || 100,
            height: props.height || 40,
            visible: props.visible !== false,
            enabled: props.enabled !== false,
            parent: props.parent || null,
            children: [],
            style: {
                backgroundColor: props.backgroundColor || (this.config.theme.dark ? '#333' : '#FFF'),
                color: props.color || (this.config.theme.dark ? '#FFF' : '#000'),
                borderColor: props.borderColor || this.config.theme.primary,
                borderWidth: props.borderWidth || 1,
                borderRadius: props.borderRadius || 0,
                padding: props.padding || 4,
                fontSize: props.fontSize || 12,
                ...props.style
            },
            data: props.data || {},
            events: {},
            dirty: true,
            render: null // Platform-specific render function
        };
        
        // Add platform-specific render function
        switch(this.engine) {
            case 'lvgl':
                element.render = this.renderLVGLElement.bind(this, element);
                break;
            case 'html5':
                element.render = this.renderHTMLElement.bind(this, element);
                break;
            default:
                element.render = this.renderGenericElement.bind(this, element);
        }
        
        // Store in elements map
        this.elements.set(element.id, element);
        
        // Add to parent if specified
        if (element.parent) {
            const parent = this.elements.get(element.parent);
            if (parent) {
                parent.children.push(element.id);
                parent.dirty = true;
            }
        }
        
        return element.id;
    }
    
    // UI Components
    createButton(props) {
        return this.createElement('button', {
            ...props,
            style: {
                backgroundColor: this.config.theme.primary,
                color: '#FFF',
                borderRadius: 4,
                padding: 8,
                fontSize: 14,
                textAlign: 'center',
                ...props.style
            }
        });
    }
    
    createLabel(props) {
        return this.createElement('label', {
            ...props,
            style: {
                color: props.color || (this.config.theme.dark ? '#FFF' : '#000'),
                fontSize: props.fontSize || 14,
                ...props.style
            }
        });
    }
    
    createPanel(props) {
        return this.createElement('panel', {
            ...props,
            style: {
                backgroundColor: props.backgroundColor || (this.config.theme.dark ? '#222' : '#EEE'),
                borderColor: props.borderColor || (this.config.theme.dark ? '#444' : '#CCC'),
                borderWidth: props.borderWidth || 1,
                borderRadius: props.borderRadius || 4,
                ...props.style
            }
        });
    }
    
    createProgressBar(props) {
        return this.createElement('progress', {
            ...props,
            value: props.value || 0,
            max: props.max || 100,
            style: {
                backgroundColor: props.backgroundColor || (this.config.theme.dark ? '#444' : '#DDD'),
                color: this.config.theme.primary,
                borderRadius: 3,
                ...props.style
            }
        });
    }
    
    createSlider(props) {
        return this.createElement('slider', {
            ...props,
            value: props.value || 50,
            min: props.min || 0,
            max: props.max || 100,
            style: {
                backgroundColor: props.backgroundColor || (this.config.theme.dark ? '#444' : '#DDD'),
                color: this.config.theme.primary,
                borderRadius: 10,
                ...props.style
            }
        });
    }
    
    // ==============================================
    // 🎨 RENDER FUNCTIONS
    // ==============================================
    
    render() {
        const startTime = performance.now();
        
        // Clear buffer if needed
        if (this.config.engine === 'html5') {
            this.clearCanvas();
        }
        
        // Render all dirty elements
        let renderedCount = 0;
        this.elements.forEach(element => {
            if (element.visible && element.dirty) {
                element.render();
                element.dirty = false;
                renderedCount++;
            }
        });
        
        // Swap buffers if using double buffering
        if (this.config.memory.doubleBuffer && this.config.engine !== 'html5') {
            this.swapBuffers();
        }
        
        // Update display
        this.updateDisplay();
        
        const renderTime = performance.now() - startTime;
        
        // Log performance every 60 frames
        if (this.frameCount % 60 === 0 && this.config.debug) {
            this.log('debug', `Render: ${renderedCount} elements, ${renderTime.toFixed(2)}ms, ${this.fps.toFixed(1)} FPS`);
        }
    }
    
    renderGenericElement(element) {
        // Generic rendering for any platform
        const { x, y, width, height, style, data } = element;
        
        // Draw background
        if (style.backgroundColor) {
            this.drawRect(x, y, width, height, style.backgroundColor, true);
        }
        
        // Draw border
        if (style.borderWidth > 0 && style.borderColor) {
            this.drawRect(x, y, width, height, style.borderColor, false, style.borderWidth);
        }
        
        // Draw rounded corners
        if (style.borderRadius > 0) {
            // Simplified rounded corners
            const radius = Math.min(style.borderRadius, Math.min(width, height) / 2);
            // Draw rounded corners (simplified)
        }
        
        // Draw text if present
        if (data.text && style.color) {
            const textX = x + (style.padding || 0);
            const textY = y + (style.padding || 0) + (style.fontSize || 12);
            this.drawText(textX, textY, data.text, style.color, style.fontSize);
        }
        
        // Draw children
        element.children.forEach(childId => {
            const child = this.elements.get(childId);
            if (child && child.visible) {
                child.render();
            }
        });
    }
    
    renderHTMLElement(element) {
        if (!this.context) return;
        
        const { x, y, width, height, style, data } = element;
        
        // Save context state
        this.context.save();
        
        // Apply transformations
        this.context.translate(x, y);
        
        // Draw background
        if (style.backgroundColor) {
            this.context.fillStyle = style.backgroundColor;
            
            if (style.borderRadius > 0) {
                this.context.beginPath();
                this.context.roundRect(0, 0, width, height, style.borderRadius);
                this.context.fill();
            } else {
                this.context.fillRect(0, 0, width, height);
            }
        }
        
        // Draw border
        if (style.borderWidth > 0 && style.borderColor) {
            this.context.strokeStyle = style.borderColor;
            this.context.lineWidth = style.borderWidth;
            
            if (style.borderRadius > 0) {
                this.context.beginPath();
                this.context.roundRect(
                    style.borderWidth / 2,
                    style.borderWidth / 2,
                    width - style.borderWidth,
                    height - style.borderWidth,
                    style.borderRadius
                );
                this.context.stroke();
            } else {
                this.context.strokeRect(
                    style.borderWidth / 2,
                    style.borderWidth / 2,
                    width - style.borderWidth,
                    height - style.borderWidth
                );
            }
        }
        
        // Draw text
        if (data.text && style.color) {
            this.context.fillStyle = style.color;
            this.context.font = `${style.fontSize || 12}px ${style.fontFamily || 'sans-serif'}`;
            this.context.textAlign = style.textAlign || 'left';
            this.context.textBaseline = 'top';
            
            const textX = style.padding || 4;
            const textY = style.padding || 4;
            
            this.context.fillText(data.text, textX, textY, width - (style.padding || 4) * 2);
        }
        
        // Draw image
        if (data.image) {
            this.context.drawImage(
                data.image,
                style.padding || 4,
                style.padding || 4,
                width - (style.padding || 4) * 2,
                height - (style.padding || 4) * 2
            );
        }
        
        // Restore context
        this.context.restore();
    }
    
    renderLVGLElement(element) {
        if (typeof lv_obj_create !== 'function') return;
        
        // Create LVGL object if not exists
        if (!element.lvglObj) {
            let lvglObj;
            
            switch(element.type) {
                case 'button':
                    lvglObj = lv_btn_create(lv_scr_act());
                    break;
                case 'label':
                    lvglObj = lv_label_create(lv_scr_act());
                    break;
                case 'panel':
                    lvglObj = lv_obj_create(lv_scr_act());
                    break;
                default:
                    lvglObj = lv_obj_create(lv_scr_act());
            }
            
            element.lvglObj = lvglObj;
        }
        
        const obj = element.lvglObj;
        
        // Set position and size
        lv_obj_set_pos(obj, element.x, element.y);
        lv_obj_set_size(obj, element.width, element.height);
        
        // Set style
        const style = element.style;
        
        if (style.backgroundColor) {
            lv_obj_set_style_bg_color(obj, lv_color_hex(parseInt(style.backgroundColor.substring(1), 16)), 0);
        }
        
        if (style.color && element.type === 'label') {
            lv_obj_set_style_text_color(obj, lv_color_hex(parseInt(style.color.substring(1), 16)), 0);
        }
        
        if (style.borderWidth > 0) {
            lv_obj_set_style_border_width(obj, style.borderWidth, 0);
            if (style.borderColor) {
                lv_obj_set_style_border_color(obj, lv_color_hex(parseInt(style.borderColor.substring(1), 16)), 0);
            }
        }
        
        if (style.borderRadius > 0) {
            lv_obj_set_style_radius(obj, style.borderRadius, 0);
        }
        
        // Set text
        if (element.data.text && element.type === 'label') {
            lv_label_set_text(obj, element.data.text);
        }
        
        // Set font size
        if (style.fontSize) {
            lv_obj_set_style_text_font(obj, &lv_font_montserrat_${style.fontSize}, 0);
        }
    }
    
    updateDisplay() {
        // Platform-specific display update
        switch(this.engine) {
            case 'html5':
                // Canvas is automatically displayed
                break;
                
            case 'lvgl':
                // LVGL handles its own refresh
                lv_task_handler();
                break;
                
            case 'terminal':
                // Convert buffer to terminal output
                const buffer = this.getCurrentBuffer();
                if (buffer && buffer.data) {
                    this.renderToTerminal(new Uint8Array(buffer.data));
                }
                break;
                
            case 'epaper':
                // Send to e-paper display
                const epaperBuffer = this.getCurrentBuffer();
                if (epaperBuffer && epaperBuffer.data) {
                    this.renderToEPaper(new Uint8Array(epaperBuffer.data));
                }
                break;
        }
    }
    
    // ==============================================
    // 🔧 UTILITY FUNCTIONS
    // ==============================================
    
    colorToRGB(color) {
        if (typeof color === 'string') {
            if (color.startsWith('#')) {
                const hex = color.substring(1);
                if (hex.length === 3) {
                    const r = parseInt(hex[0] + hex[0], 16);
                    const g = parseInt(hex[1] + hex[1], 16);
                    const b = parseInt(hex[2] + hex[2], 16);
                    return { r, g, b, a: 255 };
                } else if (hex.length === 6) {
                    const r = parseInt(hex.substring(0, 2), 16);
                    const g = parseInt(hex.substring(2, 4), 16);
                    const b = parseInt(hex.substring(4, 6), 16);
                    return { r, g, b, a: 255 };
                }
            } else if (color.startsWith('rgb')) {
                const match = color.match(/\d+/g);
                if (match) {
                    const r = parseInt(match[0]);
                    const g = parseInt(match[1]);
                    const b = parseInt(match[2]);
                    const a = match[3] ? parseInt(match[3]) : 255;
                    return { r, g, b, a };
                }
            }
        }
        
        // Default to white
        return { r: 255, g: 255, b: 255, a: 255 };
    }
    
    colorToRGB565(color) {
        const rgb = this.colorToRGB(color);
        const r5 = (rgb.r >> 3) & 0x1F;
        const g6 = (rgb.g >> 2) & 0x3F;
        const b5 = (rgb.b >> 3) & 0x1F;
        return (r5 << 11) | (g6 << 5) | b5;
    }
    
    colorTo8Bit(color) {
        const rgb = this.colorToRGB(color);
        // Convert to 3-3-2 format
        const r3 = (rgb.r >> 5) & 0x07;
        const g3 = (rgb.g >> 5) & 0x07;
        const b2 = (rgb.b >> 6) & 0x03;
        return (r3 << 5) | (g3 << 2) | b2;
    }
    
    colorToARGB(color) {
        const rgb = this.colorToRGB(color);
        return {
            a: rgb.a,
            r: rgb.r,
            g: rgb.g,
            b: rgb.b
        };
    }
    
    getFont(size) {
        // Simple bitmap font for demonstration
        // In production, use proper font files
        const font = {
            width: 8,
            height: 16,
            data: {}
        };
        
        // Generate simple font data
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?';
        
        for (const char of chars) {
            font.data[char] = {
                width: 8,
                height: 16,
                data: new Array(8 * 16).fill(0)
            };
            
            // Create simple pattern for each character
            for (let y = 0; y < 16; y++) {
                for (let x = 0; x < 8; x++) {
                    const idx = y * 8 + x;
                    // Simple pattern based on character code
                    font.data[char].data[idx] = Math.random() > 0.7 ? 1 : 0;
                }
            }
        }
        
        return font;
    }
    
    animate(elementId, property, toValue, duration = 300, easing = 'easeInOut', onComplete = null) {
        const element = this.elements.get(elementId);
        if (!element) return;
        
        const fromValue = element[property] || 0;
        
        this.animations.push({
            element,
            property,
            from: fromValue,
            to: toValue,
            duration,
            easing,
            startTime: 0,
            onComplete
        });
    }
    
    // ==============================================
    // 📊 PERFORMANCE MONITORING
    // ==============================================
    
    getPerformanceStats() {
        return {
            fps: this.fps,
            frameCount: this.frameCount,
            elementCount: this.elements.size,
            bufferCount: this.buffers.length,
            memoryUsage: this.getMemoryUsage(),
            engine: this.engine,
            display: {
                ...this.config.display,
                pixels: this.config.display.width * this.config.display.height,
                bufferSize: this.config.display.width * this.config.display.height * (this.config.display.colorDepth / 8)
            }
        };
    }
    
    getMemoryUsage() {
        let total = 0;
        this.buffers.forEach(buffer => {
            total += buffer.data.byteLength;
        });
        
        return {
            buffers: total,
            elements: this.elements.size * 100, // Approximate
            animations: this.animations.length * 50,
            total: total + (this.elements.size * 100) + (this.animations.length * 50)
        };
    }
    
    // ==============================================
    // 📝 LOGGING
    // ==============================================
    
    log(level, ...args) {
        const levels = ['error', 'warn', 'info', 'debug', 'success'];
        const colors = {
            error: '\x1b[31m',
            warn: '\x1b[33m',
            info: '\x1b[36m',
            debug: '\x1b[90m',
            success: '\x1b[32m'
        };
        
        const reset = '\x1b[0m';
        const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
        
        if (this.config.debug || level !== 'debug') {
            const prefix = `[${timestamp}] [Renderer ${level.toUpperCase()}]`;
            const color = colors[level] || '';
            
            if (typeof console !== 'undefined') {
                console.log(color + prefix, ...args, reset);
            }
        }
    }
}

// ==============================================
// 🎯 DOLPHINCSS INTEGRATION PLUGIN
// ==============================================

class DolphinRenderPlugin {
    constructor(dolphin, config = {}) {
        this.dolphin = dolphin;
        this.config = config;
        this.renderer = null;
        this.uiComponents = new Map();
        this.screens = new Map();
        this.currentScreen = null;
        
        this.init();
    }
    
    init() {
        this.log('info', 'Initializing DolphinCSS Render Plugin');
        
        // Create renderer instance
        this.renderer = new DolphinRenderer(this.config.render || {});
        
        // Override DolphinCSS compile to add rendering
        this.patchDolphinCompile();
        
        // Register render commands
        this.registerCommands();
        
        // Setup event handlers
        this.setupEventHandlers();
        
        this.log('success', 'Render plugin initialized');
    }
    
    patchDolphinCompile() {
        const originalCompile = this.dolphin.compile;
        
        this.dolphin.compile = (html, options = {}) => {
            const result = originalCompile.call(this.dolphin, html, options);
            
            // If render option is specified, create UI from HTML
            if (options.render && result.success && result.ast) {
                this.createUIFromAST(result.ast, options);
            }
            
            return result;
        };
    }
    
    registerCommands() {
        // Register render-related commands
        this.dolphin.on('command:render', (data) => {
            return this.handleRenderCommand(data);
        });
        
        this.dolphin.on('command:create_screen', (data) => {
            return this.createScreen(data);
        });
        
        this.dolphin.on('command:update_element', (data) => {
            return this.updateElement(data);
        });
        
        this.dolphin.on('command:animate', (data) => {
            return this.animateElement(data);
        });
    }
    
    setupEventHandlers() {
        // Handle input events
        this.renderer.on('input', (event) => {
            this.handleInput(event);
        });
        
        // Handle render events
        this.renderer.on('render', (stats) => {
            this.dolphin.emit('render:stats', stats);
        });
    }
    
    // ==============================================
    // 🎨 HTML TO UI CONVERSION
    // ==============================================
    
    createUIFromAST(ast, options = {}) {
        this.log('info', 'Creating UI from HTML AST');
        
        // Clear existing UI
        this.clearUI();
        
        // Create screen
        const screenId = this.createScreen({
            name: options.screenName || 'main',
            width: options.width || this.renderer.config.display.width,
            height: options.height || this.renderer.config.display.height
        });
        
        // Convert AST to UI elements
        this.convertNodeToUI(ast, screenId);
        
        // Set as current screen
        this.setCurrentScreen(screenId);
        
        return screenId;
    }
    
    convertNodeToUI(node, parentId = null) {
        if (!node) return null;
        
        let elementId = null;
        
        switch(node.type) {
            case 'element':
                elementId = this.createElementFromTag(node.tag, node.attributes, parentId);
                break;
                
            case 'text':
                if (node.value.trim()) {
                    elementId = this.createTextElement(node.value, parentId);
                }
                break;
        }
        
        // Process children
        if (node.children && elementId) {
            node.children.forEach(child => {
                this.convertNodeToUI(child, elementId);
            });
        }
        
        return elementId;
    }
    
    createElementFromTag(tag, attributes = {}, parentId = null) {
        const props = {
            parent: parentId,
            x: parseInt(attributes.X) || 0,
            y: parseInt(attributes.Y) || 0,
            width: parseInt(attributes.WIDTH) || 100,
            height: parseInt(attributes.HEIGHT) || 40,
            style: {}
        };
        
        // Map HTML attributes to style properties
        if (attributes.CLASS) {
            const classes = attributes.CLASS.split(' ');
            classes.forEach(className => {
                this.applyStyleClass(className, props);
            });
        }
        
        if (attributes.STYLE) {
            this.parseInlineStyle(attributes.STYLE, props);
        }
        
        if (attributes.ID) {
            props.id = attributes.ID;
        }
        
        // Create appropriate element based on tag
        let elementId;
        
        switch(tag.toLowerCase()) {
            case 'div':
            case 'section':
            case 'article':
                elementId = this.renderer.createPanel(props);
                break;
                
            case 'button':
                props.data = { text: attributes.VALUE || attributes['DATA-TEXT'] || 'Button' };
                elementId = this.renderer.createButton(props);
                break;
                
            case 'span':
            case 'p':
            case 'h1':
            case 'h2':
            case 'h3':
            case 'h4':
            case 'h5':
            case 'h6':
                props.data = { text: attributes['DATA-TEXT'] || tag.toUpperCase() };
                elementId = this.renderer.createLabel(props);
                
                // Adjust font size based on heading level
                if (tag.startsWith('h')) {
                    const level = parseInt(tag.substring(1));
                    props.style.fontSize = 24 - (level * 2);
                }
                break;
                
            case 'input':
                if (attributes.TYPE === 'range') {
                    elementId = this.renderer.createSlider(props);
                } else if (attributes.TYPE === 'progress') {
                    elementId = this.renderer.createProgressBar(props);
                } else {
                    // Default to text input (simplified)
                    elementId = this.renderer.createPanel(props);
                }
                break;
                
            default:
                elementId = this.renderer.createElement('div', props);
        }
        
        // Store mapping
        if (attributes.ID) {
            this.uiComponents.set(attributes.ID, elementId);
        }
        
        return elementId;
    }
    
    createTextElement(text, parentId = null) {
        return this.renderer.createLabel({
            parent: parentId,
            data: { text: text.trim() },
            style: {
                color: this.renderer.config.theme.dark ? '#FFF' : '#000',
                fontSize: 12
            }
        });
    }
    
    applyStyleClass(className, props) {
        // Simple CSS class to style mapping
        const styles = {
            'btn-primary': {
                backgroundColor: this.renderer.config.theme.primary,
                color: '#FFF'
            },
            'btn-secondary': {
                backgroundColor: this.renderer.config.theme.secondary,
                color: '#FFF'
            },
            'card': {
                backgroundColor: this.renderer.config.theme.dark ? '#222' : '#FFF',
                borderColor: this.renderer.config.theme.dark ? '#444' : '#DDD',
                borderRadius: 8,
                padding: 16
            },
            'text-center': {
                textAlign: 'center'
            },
            'text-large': {
                fontSize: 18
            },
            'container': {
                width: this.renderer.config.display.width - 40,
                padding: 20
            }
        };
        
        if (styles[className]) {
            Object.assign(props.style, styles[className]);
        }
    }
    
    parseInlineStyle(styleString, props) {
        const styles = styleString.split(';');
        
        styles.forEach(style => {
            const [property, value] = style.split(':').map(s => s.trim());
            if (property && value) {
                // Map CSS properties to renderer properties
                const mapping = {
                    'background-color': 'backgroundColor',
                    'color': 'color',
                    'width': 'width',
                    'height': 'height',
                    'font-size': 'fontSize',
                    'border-radius': 'borderRadius',
                    'padding': 'padding',
                    'margin': 'margin'
                };
                
                const mappedProp = mapping[property];
                if (mappedProp) {
                    props.style[mappedProp] = value;
                }
            }
        });
    }
    
    // ==============================================
    // 🖥️ SCREEN MANAGEMENT
    // ==============================================
    
    createScreen(data) {
        const screenId = `screen_${Date.now()}`;
        
        this.screens.set(screenId, {
            id: screenId,
            name: data.name || 'screen',
            width: data.width || this.renderer.config.display.width,
            height: data.height || this.renderer.config.display.height,
            elements: new Set(),
            background: data.background || (this.renderer.config.theme.dark ? '#000' : '#FFF'),
            createdAt: Date.now()
        });
        
        this.log('info', `Created screen: ${screenId}`);
        return screenId;
    }
    
    setCurrentScreen(screenId) {
        if (this.screens.has(screenId)) {
            this.currentScreen = screenId;
            
            // Clear renderer elements
            this.renderer.elements.clear();
            
            // Add screen elements to renderer
            const screen = this.screens.get(screenId);
            screen.elements.forEach(elementId => {
                const element = this.uiComponents.get(elementId);
                if (element) {
                    this.renderer.elements.set(elementId, element);
                }
            });
            
            // Set background
            this.renderer.config.display.backgroundColor = screen.background;
            
            this.log('info', `Set current screen: ${screenId}`);
            return true;
        }
        
        return false;
    }
    
    clearUI() {
        this.renderer.elements.clear();
        this.uiComponents.clear();
        this.screens.clear();
        this.currentScreen = null;
        
        this.log('info', 'Cleared all UI elements');
    }
    
    // ==============================================
    // 🎮 INPUT HANDLING
    // ==============================================
    
    handleInput(event) {
        const { x, y, type, pressed } = event;
        
        // Find element at coordinates
        const element = this.getElementAt(x, y);
        
        if (element) {
            // Trigger click event
            if (type === 'touch' && !pressed) {
                this.dolphin.emit('ui:click', {
                    element: element.id,
                    x,
                    y,
                    screen: this.currentScreen
                });
                
                // Execute click handler if exists
                if (element.events && element.events.onClick) {
                    element.events.onClick({ x, y });
                }
            }
            
            // Trigger touch events
            if (type === 'touch') {
                this.dolphin.emit(pressed ? 'ui:touchstart' : 'ui:touchend', {
                    element: element.id,
                    x,
                    y
                });
            }
        }
    }
    
    getElementAt(x, y) {
        let found = null;
        
        this.renderer.elements.forEach(element => {
            if (element.visible && 
                x >= element.x && x <= element.x + element.width &&
                y >= element.y && y <= element.y + element.height) {
                
                // Check if this element is on top of previously found element
                if (!found || element.zIndex > (found.zIndex || 0)) {
                    found = element;
                }
            }
        });
        
        return found;
    }
    
    // ==============================================
    // 🛠️ COMMAND HANDLERS
    // ==============================================
    
    handleRenderCommand(data) {
        const { command, ...params } = data;
        
        switch(command) {
            case 'clear':
                this.clearUI();
                return { success: true };
                
            case 'screenshot':
                return this.takeScreenshot();
                
            case 'stats':
                return this.renderer.getPerformanceStats();
                
            case 'set_theme':
                this.setTheme(params);
                return { success: true };
                
            default:
                return { success: false, error: `Unknown render command: ${command}` };
        }
    }
    
    updateElement(data) {
        const { id, updates } = data;
        const element = this.uiComponents.get(id);
        
        if (!element) {
            return { success: false, error: `Element not found: ${id}` };
        }
        
        // Update element properties
        Object.assign(element, updates);
        element.dirty = true;
        
        return { success: true, element: id };
    }
    
    animateElement(data) {
        const { id, property, to, duration, easing } = data;
        
        this.renderer.animate(id, property, to, duration, easing);
        
        return { success: true, animation: { id, property, to, duration } };
    }
    
    takeScreenshot() {
        // Get current buffer data
        const buffer = this.renderer.getCurrentBuffer();
        
        if (!buffer || !buffer.data) {
            return { success: false, error: 'No buffer data' };
        }
        
        // Convert to image data
        const width = this.renderer.config.display.width;
        const height = this.renderer.config.display.height;
        const pixelSize = this.renderer.config.display.colorDepth / 8;
        
        // Create image data based on color depth
        let imageData;
        
        switch(this.renderer.config.display.colorDepth) {
            case 16:
                // RGB565 to RGBA
                imageData = this.convertRGB565toRGBA(new Uint8Array(buffer.data), width, height);
                break;
            case 24:
                // RGB888 to RGBA
                imageData = this.convertRGB888toRGBA(new Uint8Array(buffer.data), width, height);
                break;
            case 32:
                // ARGB8888 to RGBA
                imageData = this.convertARGB8888toRGBA(new Uint8Array(buffer.data), width, height);
                break;
            default:
                // Default to grayscale
                imageData = new Uint8ClampedArray(width * height * 4);
                for (let i = 0; i < buffer.data.byteLength; i++) {
                    const idx = i * 4;
                    const value = new Uint8Array(buffer.data)[i] || 0;
                    imageData[idx] = value;
                    imageData[idx + 1] = value;
                    imageData[idx + 2] = value;
                    imageData[idx + 3] = 255;
                }
        }
        
        return {
            success: true,
            screenshot: {
                width,
                height,
                data: imageData,
                format: 'rgba',
                timestamp: Date.now()
            }
        };
    }
    
    setTheme(theme) {
        this.renderer.config.theme = {
            ...this.renderer.config.theme,
            ...theme
        };
        
        // Update all elements
        this.renderer.elements.forEach(element => {
            element.dirty = true;
        });
        
        this.log('info', `Theme updated: ${JSON.stringify(theme)}`);
    }
    
    // ==============================================
    // 🔧 COLOR CONVERSION HELPERS
    // ==============================================
    
    convertRGB565toRGBA(data, width, height) {
        const rgba = new Uint8ClampedArray(width * height * 4);
        
        for (let i = 0; i < data.length; i += 2) {
            const pixel = (data[i] << 8) | data[i + 1];
            const r5 = (pixel >> 11) & 0x1F;
            const g6 = (pixel >> 5) & 0x3F;
            const b5 = pixel & 0x1F;
            
            const rgbaIdx = (i / 2) * 4;
            rgba[rgbaIdx] = (r5 * 527 + 23) >> 6; // Expand 5-bit to 8-bit
            rgba[rgbaIdx + 1] = (g6 * 259 + 33) >> 6; // Expand 6-bit to 8-bit
            rgba[rgbaIdx + 2] = (b5 * 527 + 23) >> 6; // Expand 5-bit to 8-bit
            rgba[rgbaIdx + 3] = 255;
        }
        
        return rgba;
    }
    
    convertRGB888toRGBA(data, width, height) {
        const rgba = new Uint8ClampedArray(width * height * 4);
        
        for (let i = 0; i < data.length; i += 3) {
            const rgbaIdx = (i / 3) * 4;
            rgba[rgbaIdx] = data[i];
            rgba[rgbaIdx + 1] = data[i + 1];
            rgba[rgbaIdx + 2] = data[i + 2];
            rgba[rgbaIdx + 3] = 255;
        }
        
        return rgba;
    }
    
    convertARGB8888toRGBA(data, width, height) {
        const rgba = new Uint8ClampedArray(width * height * 4);
        
        for (let i = 0; i < data.length; i += 4) {
            rgba[i] = data[i + 1]; // R
            rgba[i + 1] = data[i + 2]; // G
            rgba[i + 2] = data[i + 3]; // B
            rgba[i + 3] = data[i]; // A
        }
        
        return rgba;
    }
    
    // ==============================================
    // 📝 LOGGING
    // ==============================================
    
    log(level, ...args) {
        const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
        const prefix = `[${timestamp}] [RenderPlugin ${level.toUpperCase()}]`;
        
        if (this.config.debug || level !== 'debug') {
            console.log(prefix, ...args);
        }
    }
}

// ==============================================
// 📦 MODULE EXPORTS
// ==============================================

module.exports = {
    // Main classes
    DolphinRenderer,
    DolphinRenderPlugin,
    
    // Factory functions
    createRenderer: (config) => new DolphinRenderer(config),
    createPlugin: (dolphin, config) => new DolphinRenderPlugin(dolphin, config),
    
    // Engine detection
    detectEngines: () => {
        const engines = [];
        
        // Check for LVGL
        try {
            if (typeof lv_init === 'function') engines.push('lvgl');
        } catch (e) {}
        
        // Check for browser capabilities
        if (typeof document !== 'undefined') {
            engines.push('html5', 'canvas', 'webgl');
        }
        
        // Check for terminal
        if (typeof process !== 'undefined' && process.stdout) {
            engines.push('terminal');
        }
        
        // Check for Qt
        try {
            if (typeof Qt !== 'undefined') engines.push('qt');
        } catch (e) {}
        
        // Always available
        engines.push('generic');
        
        return engines;
    },
    
    // Display types
    DisplayTypes: {
        LCD: {
            colorDepth: [16, 24, 32],
            interfaces: ['SPI', 'I2C', 'Parallel', 'RGB'],
            typicalSizes: [
                { width: 320, height: 240 },
                { width: 480, height: 320 },
                { width: 800, height: 480 },
                { width: 1024, height: 600 }
            ]
        },
        OLED: {
            colorDepth: [1, 16],
            interfaces: ['SPI', 'I2C'],
            typicalSizes: [
                { width: 128, height: 64 },
                { width: 128, height: 32 },
                { width: 96, height: 16 }
            ]
        },
        E_PAPER: {
            colorDepth: [1, 2, 4],
            interfaces: ['SPI'],
            typicalSizes: [
                { width: 250, height: 122 },
                { width: 296, height: 128 },
                { width: 400, height: 300 }
            ]
        },
        TERMINAL: {
            colorDepth: [8],
            interfaces: ['text'],
            typicalSizes: [
                { width: 80, height: 24 },
                { width: 120, height: 40 }
            ]
        }
    },
    
    // Examples
    examples: {
        basic: `
// Create renderer
const renderer = new DolphinRenderer({
    engine: 'html5',
    display: { width: 800, height: 480 }
});

// Create UI elements
const panel = renderer.createPanel({
    x: 50, y: 50,
    width: 300, height: 200,
    style: { backgroundColor: '#2196F3', borderRadius: 8 }
});

const button = renderer.createButton({
    parent: panel,
    x: 20, y: 20,
    width: 100, height: 40,
    data: { text: 'Click Me' }
});

// Animate
renderer.animate(panel, 'x', 200, 500, 'easeInOut');
        `,
        
        lvgl: `
// LVGL on embedded device
const renderer = new DolphinRenderer({
    engine: 'lvgl',
    display: {
        width: 320,
        height: 240,
        colorDepth: 16,
        pixelFormat: 'RGB565'
    }
});

// Create LVGL UI
const btn = lv_btn_create(lv_scr_act());
lv_obj_set_size(btn, 100, 50);
lv_obj_align(btn, LV_ALIGN_CENTER, 0, 0);

const label = lv_label_create(btn);
lv_label_set_text(label, "Hello LVGL");
lv_obj_center(label);
        `,
        
        terminal: `
// Terminal-based UI
const renderer = new DolphinRenderer({
    engine: 'terminal',
    display: { width: 640, height: 384 } // 80x24 chars * 8x16 pixels
});

// Create text-based UI
renderer.drawText(10, 10, "Terminal UI", "#FFF", 16);
renderer.drawRect(5, 5, 70, 19, "#FFF", false);
        `
    },
    
    // Version info
    version: '3.1.0',
    description: 'Universal rendering plugin for LVGL, LCD, and other displays',
    platforms: [
        'arduino',
        'esp32', 
        'raspberry_pi',
        'linux',
        'windows',
        'macos',
        'browser',
        'terminal'
    ]
};