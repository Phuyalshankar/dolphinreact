'use strict';

// ==============================================
// 🎯 EMBEDDED PLUGIN CORE
// ==============================================

class DolphinEmbedded {
    constructor(config = {}) {
        this.config = {
            platform: 'auto',
            baudRate: 115200,
            maxPacketSize: 1024,
            timeout: 5000,
            debug: false,
            ...config
        };
        
        this.platform = this.detectPlatform();
        this.buffer = Buffer.alloc(0);
        this.callbacks = new Map();
        this.connected = false;
        this.queue = [];
        this.serial = null;
        
        this.init();
    }
    
    detectPlatform() {
        // Detect embedded platform
        if (typeof process !== 'undefined') {
            if (process.platform === 'linux') {
                return this.config.platform === 'auto' ? 'arduino' : this.config.platform;
            }
        }
        
        // Browser/Node detection
        if (typeof navigator !== 'undefined' && navigator.serial) {
            return 'webSerial';
        }
        
        return this.config.platform;
    }
    
    init() {
        this.log('info', `Initializing for ${this.platform} platform`);
        
        // Register default command handlers
        this.registerCommand('PING', this.handlePing.bind(this));
        this.registerCommand('INFO', this.handleInfo.bind(this));
        this.registerCommand('COMPILE', this.handleCompile.bind(this));
        this.registerCommand('PARSE', this.handleParse.bind(this));
        this.registerCommand('EXECUTE', this.handleExecute.bind(this));
        
        // Platform-specific initialization
        switch(this.platform) {
            case 'arduino':
            case 'esp32':
            case 'nodemcu':
                this.initArduino();
                break;
            case 'webSerial':
                this.initWebSerial();
                break;
            default:
                this.log('warn', `Platform ${this.platform} not fully supported, using simulator`);
                this.initSimulator();
        }
    }
    
    // ==============================================
    // 🔌 ARDUINO/ESP32/NODEMCU SUPPORT
    // ==============================================
    
    initArduino() {
        // Arduino-specific initialization
        this.log('info', 'Arduino/ESP32 mode activated');
        
        // Try to load serial port library
        try {
            const { SerialPort } = require('serialport');
            this.SerialPort = SerialPort;
            this.log('debug', 'SerialPort library loaded');
        } catch (error) {
            this.log('error', 'SerialPort library not found. Install: npm install serialport');
            this.log('info', 'Falling back to TCP simulation');
            this.initTCPSimulator();
        }
    }
    
    async connectArduino(port = null) {
        if (!this.SerialPort) {
            throw new Error('SerialPort library not available');
        }
        
        try {
            // Auto-detect Arduino port if not specified
            if (!port) {
                const ports = await this.SerialPort.list();
                const arduinoPorts = ports.filter(p => 
                    p.manufacturer?.includes('Arduino') ||
                    p.vendorId === '2341' || // Arduino
                    p.vendorId === '2a03' || // Arduino LLC
                    p.productId?.includes('0043') || // Uno
                    p.productId?.includes('0042') || // Mega
                    p.productId?.includes('7523') || // Leonardo
                    p.productId?.includes('7523')    // Micro
                );
                
                if (arduinoPorts.length === 0) {
                    throw new Error('No Arduino devices found');
                }
                
                port = arduinoPorts[0].path;
                this.log('info', `Auto-detected Arduino at ${port}`);
            }
            
            // Create serial connection
            this.serial = new this.SerialPort({
                path: port,
                baudRate: this.config.baudRate,
                dataBits: 8,
                parity: 'none',
                stopBits: 1,
                autoOpen: false
            });
            
            // Setup event handlers
            this.serial.on('open', () => {
                this.log('success', `Connected to Arduino on ${port}`);
                this.connected = true;
                this.emit('connected', { platform: 'arduino', port });
                this.processQueue();
            });
            
            this.serial.on('data', (data) => {
                this.handleIncomingData(data);
            });
            
            this.serial.on('error', (error) => {
                this.log('error', `Serial error: ${error.message}`);
                this.connected = false;
                this.emit('error', error);
            });
            
            this.serial.on('close', () => {
                this.log('info', 'Serial connection closed');
                this.connected = false;
                this.emit('disconnected');
            });
            
            // Open connection
            this.serial.open();
            
        } catch (error) {
            this.log('error', `Failed to connect: ${error.message}`);
            throw error;
        }
    }
    
    // ==============================================
    // 🌐 WEB SERIAL API SUPPORT (Browser)
    // ==============================================
    
    initWebSerial() {
        this.log('info', 'Web Serial API mode activated');
        
        if (typeof navigator === 'undefined' || !navigator.serial) {
            this.log('error', 'Web Serial API not available in this browser');
            this.log('info', 'Enable: chrome://flags/#enable-experimental-web-platform-features');
            return;
        }
        
        // Web Serial API is available
        this.webSerial = navigator.serial;
    }
    
    async connectWebSerial() {
        if (!this.webSerial) {
            throw new Error('Web Serial API not available');
        }
        
        try {
            // Request port from user
            const port = await this.webSerial.requestPort();
            
            // Open port
            await port.open({ baudRate: this.config.baudRate });
            
            this.serial = port;
            this.connected = true;
            
            // Setup reader
            this.readSerialData();
            
            this.log('success', 'Connected via Web Serial API');
            this.emit('connected', { platform: 'webSerial' });
            this.processQueue();
            
        } catch (error) {
            this.log('error', `Web Serial connection failed: ${error.message}`);
            throw error;
        }
    }
    
    async readSerialData() {
        const reader = this.serial.readable.getReader();
        
        try {
            while (this.connected) {
                const { value, done } = await reader.read();
                
                if (done) {
                    reader.releaseLock();
                    break;
                }
                
                if (value) {
                    this.handleIncomingData(Buffer.from(value));
                }
            }
        } catch (error) {
            this.log('error', `Serial read error: ${error.message}`);
        }
    }
    
    // ==============================================
    // 💻 SIMULATOR FOR DEVELOPMENT
    // ==============================================
    
    initSimulator() {
        this.log('info', 'Running in simulator mode');
        this.connected = true; // Simulator is always "connected"
        
        // Simulate Arduino responses
        setInterval(() => {
            if (this.queue.length > 0) {
                const task = this.queue.shift();
                this.simulateResponse(task);
            }
        }, 100);
    }
    
    simulateResponse(task) {
        const { command, data, callback } = task;
        
        // Simulate processing delay
        setTimeout(() => {
            let response;
            
            switch(command) {
                case 'PING':
                    response = { success: true, data: 'PONG', timestamp: Date.now() };
                    break;
                    
                case 'INFO':
                    response = {
                        success: true,
                        data: {
                            platform: 'arduino_simulator',
                            model: 'Arduino UNO R3',
                            memory: { free: 2048, total: 2048 },
                            version: '1.0.0'
                        }
                    };
                    break;
                    
                case 'COMPILE':
                    // Simple HTML to binary simulation
                    const buffer = Buffer.from(data.html || '');
                    response = {
                        success: true,
                        data: {
                            binary: buffer.toString('hex'),
                            size: buffer.length,
                            originalSize: (data.html || '').length
                        }
                    };
                    break;
                    
                default:
                    response = { success: true, data: `Command ${command} executed` };
            }
            
            if (callback) {
                callback(response);
            }
            
            this.emit('response', { command, response });
            
        }, Math.random() * 100 + 50); // Random delay 50-150ms
    }
    
    initTCPSimulator() {
        // TCP-based simulator for network communication
        this.log('info', 'TCP Simulator mode activated');
        
        // Create a simple TCP server simulation
        this.tcp = {
            write: (data, callback) => {
                setTimeout(() => {
                    const response = `ACK:${data.toString().substring(0, 20)}...`;
                    callback(null, Buffer.from(response));
                }, 100);
            }
        };
        
        this.connected = true;
    }
    
    // ==============================================
    // 📡 COMMUNICATION PROTOCOL
    // ==============================================
    
    createPacket(command, data = {}) {
        const packet = {
            header: {
                magic: 'DOLP',
                version: '3.1',
                timestamp: Date.now(),
                command: command,
                seq: Math.floor(Math.random() * 65536)
            },
            data: data
        };
        
        const json = JSON.stringify(packet);
        const buffer = Buffer.from(json);
        
        // Add frame: [LENGTH:4][DATA][CHECKSUM:1]
        const length = Buffer.alloc(4);
        length.writeUInt32LE(buffer.length);
        
        const checksum = this.calculateChecksum(buffer);
        
        return Buffer.concat([length, buffer, Buffer.from([checksum])]);
    }
    
    parsePacket(buffer) {
        try {
            // Extract JSON part (skip length header)
            const jsonBuffer = buffer.slice(4, buffer.length - 1);
            const packet = JSON.parse(jsonBuffer.toString());
            
            // Verify checksum
            const receivedChecksum = buffer[buffer.length - 1];
            const calculatedChecksum = this.calculateChecksum(jsonBuffer);
            
            if (receivedChecksum !== calculatedChecksum) {
                throw new Error('Checksum mismatch');
            }
            
            return packet;
        } catch (error) {
            this.log('error', `Packet parse error: ${error.message}`);
            return null;
        }
    }
    
    calculateChecksum(buffer) {
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
            sum = (sum + buffer[i]) & 0xFF;
        }
        return sum;
    }
    
    // ==============================================
    // 📨 COMMAND HANDLING
    // ==============================================
    
    registerCommand(command, handler) {
        this.callbacks.set(command.toUpperCase(), handler);
        this.log('debug', `Registered command: ${command}`);
    }
    
    async sendCommand(command, data = {}, timeout = this.config.timeout) {
        return new Promise((resolve, reject) => {
            const packet = this.createPacket(command, data);
            const seq = packet.header.seq;
            
            // Create timeout
            const timer = setTimeout(() => {
                this.callbacks.delete(`RESPONSE_${seq}`);
                reject(new Error(`Command ${command} timeout after ${timeout}ms`));
            }, timeout);
            
            // Register response callback
            this.callbacks.set(`RESPONSE_${seq}`, (response) => {
                clearTimeout(timer);
                this.callbacks.delete(`RESPONSE_${seq}`);
                resolve(response);
            });
            
            // Send the packet
            this.sendRaw(packet, (error) => {
                if (error) {
                    clearTimeout(timer);
                    this.callbacks.delete(`RESPONSE_${seq}`);
                    reject(error);
                }
            });
        });
    }
    
    sendRaw(data, callback) {
        if (!this.connected) {
            this.queue.push({ data, callback });
            this.log('warn', 'Not connected, queuing data');
            return;
        }
        
        let buffer;
        if (Buffer.isBuffer(data)) {
            buffer = data;
        } else {
            buffer = Buffer.from(JSON.stringify(data));
        }
        
        // Platform-specific send
        switch(this.platform) {
            case 'arduino':
            case 'esp32':
            case 'nodemcu':
                if (this.serial && this.serial.write) {
                    this.serial.write(buffer, callback);
                } else {
                    callback(new Error('Serial port not available'));
                }
                break;
                
            case 'webSerial':
                if (this.serial && this.serial.writable) {
                    const writer = this.serial.writable.getWriter();
                    writer.write(buffer).then(() => {
                        writer.releaseLock();
                        if (callback) callback(null);
                    }).catch(callback);
                }
                break;
                
            default:
                // Simulator
                if (this.tcp) {
                    this.tcp.write(buffer, callback);
                } else {
                    callback(null);
                }
        }
    }
    
    handleIncomingData(data) {
        // Append to buffer
        this.buffer = Buffer.concat([this.buffer, data]);
        
        // Process complete packets
        while (this.buffer.length >= 6) { // Minimum: 4 bytes length + 1 byte checksum + 1 byte data
            const length = this.buffer.readUInt32LE(0);
            const totalLength = length + 5; // +4 for length header, +1 for checksum
            
            if (this.buffer.length >= totalLength) {
                const packetBuffer = this.buffer.slice(0, totalLength);
                this.buffer = this.buffer.slice(totalLength);
                
                this.processPacket(packetBuffer);
            } else {
                // Incomplete packet, wait for more data
                break;
            }
        }
    }
    
    processPacket(packetBuffer) {
        const packet = this.parsePacket(packetBuffer);
        
        if (!packet) {
            this.log('error', 'Invalid packet received');
            return;
        }
        
        const { header, data } = packet;
        
        this.log('debug', `Received: ${header.command} (seq: ${header.seq})`);
        
        // Check if it's a response to a sent command
        if (header.command.startsWith('RESPONSE_')) {
            const callback = this.callbacks.get(header.command);
            if (callback) {
                callback(data);
            }
            return;
        }
        
        // Handle incoming command
        const handler = this.callbacks.get(header.command);
        if (handler) {
            try {
                const response = handler(data);
                
                // Send response back
                const responsePacket = this.createPacket(`RESPONSE_${header.seq}`, response);
                this.sendRaw(responsePacket);
                
            } catch (error) {
                this.log('error', `Command handler error for ${header.command}:`, error);
                
                // Send error response
                const errorResponse = {
                    success: false,
                    error: error.message,
                    timestamp: Date.now()
                };
                
                const errorPacket = this.createPacket(`RESPONSE_${header.seq}`, errorResponse);
                this.sendRaw(errorPacket);
            }
        } else {
            this.log('warn', `No handler for command: ${header.command}`);
        }
    }
    
    // ==============================================
    // 🛠️ COMMAND HANDLERS
    // ==============================================
    
    handlePing(data) {
        this.log('debug', 'PING received');
        return {
            success: true,
            data: 'PONG',
            timestamp: Date.now(),
            uptime: process.uptime ? process.uptime() : 0
        };
    }
    
    handleInfo(data) {
        return {
            success: true,
            data: {
                platform: this.platform,
                firmware: 'DolphinCSS Embedded 3.1',
                memory: this.getMemoryInfo(),
                config: {
                    baudRate: this.config.baudRate,
                    maxPacketSize: this.config.maxPacketSize,
                    timeout: this.config.timeout
                },
                capabilities: [
                    'HTML_COMPILATION',
                    'BINARY_PARSING',
                    'GPIO_CONTROL',
                    'SENSOR_READING',
                    'NETWORK_COMM'
                ]
            }
        };
    }
    
    handleCompile(data) {
        this.log('info', `Compiling HTML (${data.html?.length || 0} bytes)`);
        
        try {
            // Simple HTML to binary compilation
            const html = data.html || '';
            const binary = Buffer.from(html);
            
            // Apply basic compression
            let compressed = binary;
            if (data.compress && html.length > 100) {
                // Simple RLE compression for embedded
                compressed = this.simpleCompress(binary);
            }
            
            return {
                success: true,
                data: {
                    binary: compressed.toString('base64'),
                    size: compressed.length,
                    originalSize: html.length,
                    ratio: (compressed.length / html.length).toFixed(2)
                }
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
    
    handleParse(data) {
        try {
            const binary = Buffer.from(data.binary, 'base64');
            
            // Simple binary to text conversion
            let text;
            if (data.compressed) {
                text = this.simpleDecompress(binary).toString('utf8');
            } else {
                text = binary.toString('utf8');
            }
            
            return {
                success: true,
                data: {
                    html: text,
                    length: text.length,
                    binarySize: binary.length
                }
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
    
    handleExecute(data) {
        this.log('info', `Executing: ${data.command}`);
        
        // Execute platform-specific commands
        switch(data.command) {
            case 'LED_ON':
                return this.controlLED(1);
                
            case 'LED_OFF':
                return this.controlLED(0);
                
            case 'READ_SENSOR':
                return this.readSensor();
                
            case 'GET_TEMP':
                return this.readTemperature();
                
            case 'GET_HUMIDITY':
                return this.readHumidity();
                
            default:
                return {
                    success: false,
                    error: `Unknown command: ${data.command}`
                };
        }
    }
    
    // ==============================================
    // 🔧 HARDWARE CONTROL FUNCTIONS
    // ==============================================
    
    async controlLED(state) {
        // Simulate LED control
        this.log('info', `Setting LED to ${state ? 'ON' : 'OFF'}`);
        
        // In real hardware, this would control GPIO
        return {
            success: true,
            data: {
                led: state,
                timestamp: Date.now(),
                power: state ? '5V' : '0V'
            }
        };
    }
    
    async readSensor() {
        // Simulate sensor reading
        const values = {
            temperature: 25 + Math.random() * 5 - 2.5,
            humidity: 50 + Math.random() * 20 - 10,
            pressure: 1013 + Math.random() * 10 - 5,
            light: Math.random() * 1000
        };
        
        return {
            success: true,
            data: values,
            timestamp: Date.now(),
            unit: {
                temperature: '°C',
                humidity: '%',
                pressure: 'hPa',
                light: 'lux'
            }
        };
    }
    
    async readTemperature() {
        const temp = 25 + Math.random() * 10 - 5;
        return {
            success: true,
            data: { temperature: temp },
            timestamp: Date.now(),
            unit: '°C'
        };
    }
    
    async readHumidity() {
        const humidity = 50 + Math.random() * 30 - 15;
        return {
            success: true,
            data: { humidity },
            timestamp: Date.now(),
            unit: '%'
        };
    }
    
    // ==============================================
    // 🗜️ COMPRESSION FOR EMBEDDED
    // ==============================================
    
    simpleCompress(buffer) {
        // Simple Run-Length Encoding for embedded systems
        const result = [];
        let count = 1;
        let current = buffer[0];
        
        for (let i = 1; i < buffer.length; i++) {
            if (buffer[i] === current && count < 255) {
                count++;
            } else {
                result.push(count, current);
                current = buffer[i];
                count = 1;
            }
        }
        
        result.push(count, current);
        return Buffer.from(result);
    }
    
    simpleDecompress(buffer) {
        const result = [];
        
        for (let i = 0; i < buffer.length; i += 2) {
            const count = buffer[i];
            const value = buffer[i + 1];
            
            for (let j = 0; j < count; j++) {
                result.push(value);
            }
        }
        
        return Buffer.from(result);
    }
    
    // ==============================================
    // 📊 SYSTEM FUNCTIONS
    // ==============================================
    
    getMemoryInfo() {
        if (typeof process !== 'undefined') {
            const memory = process.memoryUsage();
            return {
                free: Math.floor(memory.heapTotal - memory.heapUsed),
                total: memory.heapTotal,
                used: memory.heapUsed,
                external: memory.external
            };
        }
        
        // Simulated memory for embedded
        return {
            free: 20480, // 20KB free
            total: 32768, // 32KB total
            used: 12288, // 12KB used
            external: 0
        };
    }
    
    processQueue() {
        while (this.queue.length > 0 && this.connected) {
            const task = this.queue.shift();
            this.sendRaw(task.data, task.callback);
        }
    }
    
    disconnect() {
        this.connected = false;
        
        if (this.serial) {
            if (this.serial.close) {
                this.serial.close();
            }
            
            if (this.serial.writable && this.serial.writable.locked) {
                const writer = this.serial.writable.getWriter();
                writer.releaseLock();
            }
        }
        
        this.serial = null;
        this.emit('disconnected');
        this.log('info', 'Disconnected');
    }
    
    // ==============================================
    // 📝 LOGGING & EVENTS
    // ==============================================
    
    log(level, ...args) {
        const levels = ['error', 'warn', 'info', 'debug', 'success'];
        const colors = {
            error: '\x1b[31m',   // Red
            warn: '\x1b[33m',    // Yellow
            info: '\x1b[36m',    // Cyan
            debug: '\x1b[90m',   // Gray
            success: '\x1b[32m'  // Green
        };
        
        const reset = '\x1b[0m';
        const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
        
        if (this.config.debug || level !== 'debug') {
            const prefix = `[${timestamp}] [Embedded ${level.toUpperCase()}]`;
            const color = colors[level] || '';
            
            if (typeof console !== 'undefined') {
                if (level === 'error') {
                    console.error(color + prefix, ...args, reset);
                } else if (level === 'warn') {
                    console.warn(color + prefix, ...args, reset);
                } else {
                    console.log(color + prefix, ...args, reset);
                }
            }
        }
    }
    
    on(event, callback) {
        if (!this.events) this.events = {};
        if (!this.events[event]) this.events[event] = [];
        this.events[event].push(callback);
    }
    
    emit(event, data) {
        if (this.events && this.events[event]) {
            this.events[event].forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    this.log('error', `Event handler error for ${event}:`, error);
                }
            });
        }
    }
}

// ==============================================
// 🎯 ARDUINO FIRMWARE CODE GENERATOR
// ==============================================

class ArduinoCodeGenerator {
    static generateFirmware(config = {}) {
        const code = `/*
 * DolphinCSS Embedded Firmware
 * Platform: Arduino/ESP32/NodeMCU
 * Version: 3.1.0
 * Auto-generated: ${new Date().toISOString()}
 */

#include <Arduino.h>
${config.wifi ? '#include <WiFi.h>' : ''}
${config.ethernet ? '#include <Ethernet.h>' : ''}

// Configuration
#define FIRMWARE_VERSION "3.1.0"
#define BAUD_RATE ${config.baudRate || 115200}
#define MAX_PACKET_SIZE ${config.maxPacketSize || 1024}
#define BUFFER_SIZE 2048

// Pin Definitions
#define LED_PIN 13
#define SENSOR_PIN A0

// Global Variables
char buffer[BUFFER_SIZE];
int bufferIndex = 0;
unsigned long lastPing = 0;

// Command Handlers
void handlePing();
void handleInfo();
void handleCompile();
void handleParse();
void handleExecute();
void handleGPIO();
void handleSensor();

// JSON Processing
bool parseJSON(const char* json);
void sendResponse(const char* command, bool success, const char* data);

void setup() {
    // Initialize Serial
    Serial.begin(BAUD_RATE);
    while (!Serial) {
        delay(10);
    }
    
    // Initialize Pins
    pinMode(LED_PIN, OUTPUT);
    pinMode(SENSOR_PIN, INPUT);
    
    // Initialize WiFi if enabled
    #ifdef USE_WIFI
    WiFi.begin("${config.wifiSSID || 'SSID'}", "${config.wifiPassword || 'PASSWORD'}");
    while (WiFi.status() != WL_CONNECTED) {
        delay(500);
        Serial.print(".");
    }
    Serial.println("\\nWiFi connected");
    Serial.print("IP address: ");
    Serial.println(WiFi.localIP());
    #endif
    
    // Send startup message
    Serial.println("\\n🚀 DolphinCSS Embedded Ready");
    Serial.print("Firmware: ");
    Serial.println(FIRMWARE_VERSION);
    Serial.print("Buffer: ");
    Serial.print(BUFFER_SIZE);
    Serial.println(" bytes");
}

void loop() {
    // Read incoming data
    while (Serial.available() > 0) {
        char c = Serial.read();
        
        if (c == '\\n' || bufferIndex >= BUFFER_SIZE - 1) {
            buffer[bufferIndex] = '\\0';
            
            // Process complete message
            if (bufferIndex > 0) {
                processMessage(buffer);
            }
            
            bufferIndex = 0;
        } else {
            buffer[bufferIndex++] = c;
        }
    }
    
    // Send periodic ping
    if (millis() - lastPing > 10000) {
        sendResponse("PING", true, "ALIVE");
        lastPing = millis();
    }
    
    delay(10);
}

void processMessage(const char* message) {
    // Parse JSON message
    if (!parseJSON(message)) {
        sendResponse("ERROR", false, "INVALID_JSON");
        return;
    }
    
    // Extract command
    // Note: Implement JSON parsing based on your library
    // This is a simplified version
    
    if (strstr(message, "\\\\"command\\\\":\\\\"PING\\\\"")) {
        handlePing();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"INFO\\\\"")) {
        handleInfo();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"COMPILE\\\\"")) {
        handleCompile();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"PARSE\\\\"")) {
        handleParse();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"EXECUTE\\\\"")) {
        handleExecute();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"GPIO\\\\"")) {
        handleGPIO();
    } else if (strstr(message, "\\\\"command\\\\":\\\\"SENSOR\\\\"")) {
        handleSensor();
    } else {
        sendResponse("ERROR", false, "UNKNOWN_COMMAND");
    }
}

void handlePing() {
    sendResponse("PING", true, "PONG");
}

void handleInfo() {
    char info[256];
    snprintf(info, sizeof(info),
        "{\\"platform\\":\\"arduino\\","
        "\\"model\\":\\"%s\\","
        "\\"firmware\\":\\"%s\\","
        "\\"freeMemory\\":%lu,"
        "\\"baudRate\\":%d}",
        ARDUINO_BOARD, FIRMWARE_VERSION, 
        freeMemory(), BAUD_RATE);
    
    sendResponse("INFO", true, info);
}

void handleCompile() {
    // Simple HTML compilation
    // In production, implement proper compilation
    sendResponse("COMPILE", true, "{\\"binary\\":\\"Y29tcGlsZWQ\\",\\"size\\":8}");
}

void handleParse() {
    // Binary parsing
    sendResponse("PARSE", true, "{\\"html\\":\\"<div>Parsed</div>\\",\\"size\\":16}");
}

void handleExecute() {
    // Execute commands
    sendResponse("EXECUTE", true, "{\\"status\\":\\"EXECUTED\\",\\"timestamp\\":1234567890}");
}

void handleGPIO() {
    // GPIO control example
    digitalWrite(LED_PIN, !digitalRead(LED_PIN));
    
    char response[64];
    snprintf(response, sizeof(response),
        "{\\"pin\\":%d,\\"state\\":%d}",
        LED_PIN, digitalRead(LED_PIN));
    
    sendResponse("GPIO", true, response);
}

void handleSensor() {
    // Read sensor data
    int sensorValue = analogRead(SENSOR_PIN);
    float voltage = sensorValue * (5.0 / 1023.0);
    
    char response[128];
    snprintf(response, sizeof(response),
        "{\\"raw\\":%d,\\"voltage\\":%.2f,\\"temperature\\":%.1f}",
        sensorValue, voltage, voltage * 100);
    
    sendResponse("SENSOR", true, response);
}

void sendResponse(const char* command, bool success, const char* data) {
    char response[512];
    snprintf(response, sizeof(response),
        "{\\"command\\":\\"%s\\",\\"success\\":%s,\\"data\\":%s,\\"timestamp\\":%lu}\\n",
        command, success ? "true" : "false", data, millis());
    
    Serial.print(response);
}

bool parseJSON(const char* json) {
    // Simplified JSON validation
    // In production, use a proper JSON library like ArduinoJson
    return (strchr(json, '{') != NULL && strchr(json, '}') != NULL);
}

/*
 * Helper Functions
 */
unsigned long freeMemory() {
    extern int __heap_start, *__brkval;
    int v;
    return (int) &v - (__brkval == 0 ? (int) &__heap_start : (int) __brkval);
}
`;
        
        return code;
    }
    
    static generateESP32Config() {
        return {
            platformio: `[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
monitor_speed = 115200
lib_deps = 
    bblanchon/ArduinoJson@^6.21.0
    links2004/WebSockets@^2.3.6

upload_port = /dev/cu.usbserial-*
`,
            
            platformio_lib: `; PlatformIO Library Configuration
[common]
src_dir = .
include_dir = include
lib_dir = lib
`,
            
            makefile: `# ESP32 Makefile for DolphinCSS
PROJECT_NAME = dolphin_embedded
BOARD = esp32dev
PORT = /dev/cu.usbserial-*
BAUD = 115200

all: build upload monitor

build:
	pio run

upload:
	pio run --target upload

monitor:
	pio device monitor --port $(PORT) --baud $(BAUD)

clean:
	pio run --target clean

.PHONY: all build upload monitor clean
`
        };
    }
}

// ==============================================
// 🎪 PLUGIN INTEGRATION FOR DOLPHINCSS
// ==============================================

class DolphinCSSWithEmbedded extends DolphinCSS {
    constructor(config = {}) {
        super(config);
        
        this.embedded = new DolphinEmbedded(config.embedded || {});
        this.initEmbeddedPlugin();
    }
    
    initEmbeddedPlugin() {
        // Override compile to support embedded compilation
        const originalCompile = this.compile;
        
        this.compile = async (html, options = {}) => {
            // Check if embedded compilation is requested
            if (options.target === 'embedded' && this.embedded.connected) {
                this.log('info', 'Compiling for embedded target');
                
                const result = await this.embedded.sendCommand('COMPILE', {
                    html: html,
                    compress: options.compress !== false,
                    optimize: options.optimize || 'size'
                });
                
                if (result.success) {
                    return {
                        success: true,
                        buffer: Buffer.from(result.data.binary, 'base64'),
                        fromCache: false,
                        metrics: {
                            embedded: true,
                            platform: this.embedded.platform,
                            size: result.data.size,
                            ratio: result.data.ratio
                        }
                    };
                }
                
                this.log('warn', 'Embedded compilation failed, falling back to software');
            }
            
            // Fallback to software compilation
            return originalCompile.call(this, html, options);
        };
        
        // Add embedded methods
        this.connectToDevice = this.embedded.connectArduino.bind(this.embedded);
        this.sendToDevice = this.embedded.sendCommand.bind(this.embedded);
        this.disconnectDevice = this.embedded.disconnect.bind(this.embedded);
        this.generateFirmware = this.generateFirmware.bind(this);
        
        this.log('info', 'Embedded plugin initialized');
    }
    
    async generateFirmware(options = {}) {
        const config = {
            baudRate: this.embedded.config.baudRate,
            maxPacketSize: this.embedded.config.maxPacketSize,
            wifi: options.wifi || false,
            wifiSSID: options.wifiSSID,
            wifiPassword: options.wifiPassword,
            ethernet: options.ethernet || false,
            ...options
        };
        
        const code = ArduinoCodeGenerator.generateFirmware(config);
        const configs = ArduinoCodeGenerator.generateESP32Config();
        
        return {
            code,
            configs,
            instructions: `
1. Install PlatformIO in VS Code
2. Create new project for ${options.board || 'ESP32'}
3. Copy the generated code to src/main.cpp
4. Copy platformio.ini configuration
5. Build and upload to your device
6. Connect with DolphinCSS using serial port
            `
        };
    }
    
    // Hardware control methods
    async controlLED(state) {
        if (!this.embedded.connected) {
            throw new Error('Not connected to embedded device');
        }
        
        const command = state ? 'LED_ON' : 'LED_OFF';
        return await this.embedded.sendCommand('EXECUTE', { command });
    }
    
    async readSensors() {
        if (!this.embedded.connected) {
            throw new Error('Not connected to embedded device');
        }
        
        return await this.embedded.sendCommand('EXECUTE', { command: 'READ_SENSOR' });
    }
    
    async flashDevice(port, firmware) {
        this.log('info', `Flashing firmware to ${port}`);
        
        // This would use esptool or similar in production
        // For now, simulate flashing
        return new Promise((resolve) => {
            setTimeout(() => {
                resolve({
                    success: true,
                    message: `Firmware flashed to ${port}`,
                    size: firmware.length,
                    duration: 5000
                });
            }, 1000);
        });
    }
}

// ==============================================
// 📦 EXPORT FOR ALL PLATFORMS
// ==============================================

module.exports = {
    // Main embedded class
    DolphinEmbedded,
    
    // Full DolphinCSS with embedded support
    DolphinCSS: DolphinCSSWithEmbedded,
    
    // Code generators
    ArduinoCodeGenerator,
    
    // Factory functions
    createEmbedded: (config) => new DolphinEmbedded(config),
    createWithEmbedded: (config) => new DolphinCSSWithEmbedded(config),
    
    // Platform detection
    detectPlatforms: () => {
        const platforms = [];
        
        // Check for Arduino/Serial
        try {
            require('serialport');
            platforms.push('arduino', 'esp32', 'nodemcu');
        } catch (e) {
            console.log('Serial ports not available');
        }
        
        // Check for Web Serial
        if (typeof navigator !== 'undefined' && navigator.serial) {
            platforms.push('webSerial');
        }
        
        // Always available
        platforms.push('simulator', 'tcp');
        
        return platforms;
    },
    
    // Example usage
    examples: {
        basic: `
const { DolphinEmbedded } = require('dolphin-embedded');

// Connect to Arduino
const dolphin = new DolphinEmbedded({
    platform: 'arduino',
    baudRate: 115200,
    debug: true
});

dolphin.on('connected', () => {
    console.log('Connected!');
    
    // Send commands
    dolphin.sendCommand('PING')
        .then(response => console.log('Ping:', response));
    
    // Control hardware
    dolphin.sendCommand('EXECUTE', { command: 'LED_ON' })
        .then(response => console.log('LED:', response));
});
        `,
        
        htmlCompilation: `
const { DolphinCSS } = require('dolphin-embedded');

// Create instance with embedded support
const dolphin = new DolphinCSS({
    embedded: {
        platform: 'esp32',
        baudRate: 115200
    }
});

// Compile HTML on embedded device
const result = await dolphin.compile('<div>Hello ESP32</div>', {
    target: 'embedded',
    compress: true
});

console.log('Compiled size:', result.buffer.length);
        `
    },
    
    // Version and capabilities
    version: '3.1.0',
    capabilities: [
        'ARDUINO_SUPPORT',
        'ESP32_SUPPORT',
        'NODEMCU_SUPPORT',
        'WEB_SERIAL',
        'HARDWARE_CONTROL',
        'FIRMWARE_GENERATION',
        'REAL_TIME_COMM',
        'SENSOR_INTEGRATION'
    ]
};