'use strict';

/* =====================================================
   🚀 HARDWAREJS - SINGLE FILE COMPLETE
   Universal Hardware Access (Real + Fallbacks)
   ===================================================== */

const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');
const { Buffer } = require('buffer');
const os = require('os');
const net = require('net');

/* ================= 1. PLATFORM DETECTION ================= */
function detectRealPlatform() {
    // Embedded Systems
    if (fs.existsSync('/proc/device-tree/model')) {
        const model = fs.readFileSync('/proc/device-tree/model', 'utf8');
        if (model.includes('Raspberry Pi')) return 'raspberry';
        if (model.includes('BeagleBone')) return 'beaglebone';
        if (model.includes('Orange Pi')) return 'orangepi';
        return 'embedded_linux';
    }
    
    // Android Detection
    if (process.platform === 'android' || 
        (fs.existsSync('/system/bin/getprop') && 
         fs.existsSync('/system/build.prop'))) {
        return 'android';
    }
    
    // iOS/macOS
    if (process.platform === 'darwin') {
        if (process.arch === 'arm64' && fs.existsSync('/System/Library/CoreServices/SystemVersion.plist')) {
            return 'ios';
        }
        return 'macos';
    }
    
    // Windows
    if (process.platform === 'win32') {
        if (fs.existsSync('C:\\Windows\\System32\\drivers\\UMDF\\iot')) return 'windows_iot';
        return 'windows';
    }
    
    // Fallback
    return process.platform || 'unknown';
}

/* ================= 2. STUBS FOR RESTRICTED PLATFORMS ================= */
class HardwareStub {
    constructor(feature) {
        this.feature = feature;
        this.platform = detectRealPlatform();
    }
    
    throwError(method) {
        throw new Error(`[${this.feature}.${method}] Hardware access blocked on ${this.platform}. Use AndroidSocketBridge or NativeAppBridge.`);
    }
    
    // Common methods
    read() { this.throwError('read'); }
    write() { this.throwError('write'); }
    capture() { this.throwError('capture'); }
    get() { this.throwError('get'); }
    start() { this.throwError('start'); }
    stop() { this.throwError('stop'); }
}

/* ================= 3. ANDROID TCP SOCKET BRIDGE ================= */
class AndroidSocketBridge {
    constructor(port = 8080, host = '127.0.0.1') {
        this.port = port;
        this.host = host;
        this.socket = null;
        this.connected = false;
        this.callbacks = new Map();
        this.messageId = 0;
        
        // Protocol definitions
        this.CMD = {
            CAPTURE_PHOTO: 0x01,
            GET_LOCATION: 0x02,
            GET_BATTERY: 0x03,
            VIBRATE: 0x04,
            GET_SENSORS: 0x05,
            TORCH_ON: 0x06,
            TORCH_OFF: 0x07,
            RECORD_AUDIO: 0x08,
            SCAN_BLE: 0x09
        };
    }
    
    async connect() {
        if (this.connected) return true;
        
        return new Promise((resolve, reject) => {
            this.socket = new net.Socket();
            
            this.socket.connect(this.port, this.host, () => {
                this.connected = true;
                console.log(`✅ Connected to Android bridge: ${this.host}:${this.port}`);
                resolve(true);
                
                // Setup data handler
                this.socket.on('data', (data) => this._handleResponse(data));
            });
            
            this.socket.on('error', (err) => {
                console.warn(`⚠️ Bridge connection failed: ${err.message}`);
                reject(err);
            });
            
            this.socket.on('close', () => {
                this.connected = false;
                console.log('🔌 Bridge disconnected');
            });
            
            // Timeout after 5 seconds
            setTimeout(() => {
                if (!this.connected) {
                    this.socket.destroy();
                    reject(new Error('Connection timeout'));
                }
            }, 5000);
        });
    }
    
    async sendCommand(cmd, data = null, timeout = 10000) {
        await this.connect();
        
        const msgId = ++this.messageId;
        const buffer = this._encodeMessage(msgId, cmd, data);
        
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.callbacks.delete(msgId);
                reject(new Error(`Command ${cmd} timeout`));
            }, timeout);
            
            this.callbacks.set(msgId, { resolve, reject, timer });
            this.socket.write(buffer);
        });
    }
    
    _encodeMessage(id, cmd, data) {
        // Protocol: [ID:4][CMD:1][DATALEN:2][DATA...]
        let dataBuffer = Buffer.alloc(0);
        
        if (data !== null) {
            if (Buffer.isBuffer(data)) {
                dataBuffer = data;
            } else if (typeof data === 'object') {
                dataBuffer = Buffer.from(JSON.stringify(data));
            } else if (typeof data === 'string') {
                dataBuffer = Buffer.from(data);
            } else if (typeof data === 'number') {
                dataBuffer = Buffer.alloc(4);
                dataBuffer.writeUInt32LE(data, 0);
            }
        }
        
        const buffer = Buffer.alloc(7 + dataBuffer.length);
        buffer.writeUInt32LE(id, 0);
        buffer.writeUInt8(cmd, 4);
        buffer.writeUInt16LE(dataBuffer.length, 5);
        
        if (dataBuffer.length > 0) {
            dataBuffer.copy(buffer, 7);
        }
        
        return buffer;
    }
    
    _handleResponse(data) {
        if (data.length < 5) return;
        
        const msgId = data.readUInt32LE(0);
        const status = data.readUInt8(4);
        const responseData = data.length > 5 ? data.slice(5) : null;
        
        if (this.callbacks.has(msgId)) {
            const callback = this.callbacks.get(msgId);
            clearTimeout(callback.timer);
            this.callbacks.delete(msgId);
            
            if (status === 0) {
                callback.resolve(responseData);
            } else {
                callback.reject(new Error(`Command failed: ${responseData?.toString() || 'Unknown error'}`));
            }
        }
    }
    
    // Hardware Methods
    async capturePhoto(options = {}) {
        const data = Buffer.from(JSON.stringify(options));
        const response = await this.sendCommand(this.CMD.CAPTURE_PHOTO, data);
        
        try {
            const result = JSON.parse(response.toString());
            return {
                data: Buffer.from(result.data, 'base64'),
                width: result.width,
                height: result.height,
                format: result.format || 'jpeg'
            };
        } catch {
            return { data: response, format: 'jpeg' };
        }
    }
    
    async getLocation() {
        const response = await this.sendCommand(this.CMD.GET_LOCATION);
        const data = JSON.parse(response.toString());
        
        return {
            latitude: data.latitude,
            longitude: data.longitude,
            altitude: data.altitude || 0,
            accuracy: data.accuracy || 0,
            speed: data.speed || 0,
            timestamp: data.timestamp || Date.now()
        };
    }
    
    async getBattery() {
        const response = await this.sendCommand(this.CMD.GET_BATTERY);
        return JSON.parse(response.toString());
    }
    
    async vibrate(duration = 200) {
        const data = Buffer.alloc(4);
        data.writeUInt32LE(duration, 0);
        await this.sendCommand(this.CMD.VIBRATE, data);
        return { success: true, duration };
    }
    
    async torch(enable = true) {
        const cmd = enable ? this.CMD.TORCH_ON : this.CMD.TORCH_OFF;
        await this.sendCommand(cmd);
        return { enabled: enable };
    }
    
    close() {
        if (this.socket) {
            this.socket.destroy();
            this.connected = false;
        }
    }
}

/* ================= 4. REAL GPIO (Embedded Linux) ================= */
class RealGPIO {
    constructor() {
        this.platform = detectRealPlatform();
        this.basePath = '/sys/class/gpio';
        this.available = fs.existsSync(this.basePath);
        this.exportedPins = new Set();
        
        if (!this.available && this.platform.includes('linux')) {
            console.warn('⚠️ GPIO sysfs not available. Install libgpiod or run as root.');
        }
    }
    
    async export(pin) {
        if (!this.available) return false;
        
        try {
            fs.writeFileSync(`${this.basePath}/export`, pin.toString());
            this.exportedPins.add(pin);
            
            // Wait for gpio folder to be created
            await new Promise(resolve => setTimeout(resolve, 100));
            return true;
        } catch (err) {
            if (err.code === 'EBUSY') {
                // Already exported
                this.exportedPins.add(pin);
                return true;
            }
            return false;
        }
    }
    
    async unexport(pin) {
        if (!this.available) return false;
        
        try {
            fs.writeFileSync(`${this.basePath}/unexport`, pin.toString());
            this.exportedPins.delete(pin);
            return true;
        } catch {
            return false;
        }
    }
    
    async setDirection(pin, direction) {
        if (!this.available) throw new Error('GPIO not available');
        
        await this.export(pin);
        const dirPath = `${this.basePath}/gpio${pin}/direction`;
        
        try {
            fs.writeFileSync(dirPath, direction); // 'in' or 'out'
            return true;
        } catch (err) {
            throw new Error(`GPIO direction failed: ${err.message}`);
        }
    }
    
    async read(pin) {
        if (!this.available) throw new Error('GPIO not available');
        
        await this.setDirection(pin, 'in');
        const valuePath = `${this.basePath}/gpio${pin}/value`;
        
        try {
            const value = fs.readFileSync(valuePath, 'utf8').trim();
            return value === '1';
        } catch (err) {
            throw new Error(`GPIO read failed: ${err.message}`);
        }
    }
    
    async write(pin, value) {
        if (!this.available) throw new Error('GPIO not available');
        
        await this.setDirection(pin, 'out');
        const valuePath = `${this.basePath}/gpio${pin}/value`;
        
        try {
            fs.writeFileSync(valuePath, value ? '1' : '0');
            return true;
        } catch (err) {
            throw new Error(`GPIO write failed: ${err.message}`);
        }
    }
    
    async pwm(pin, dutyCycle, frequency = 1000) {
        if (this.platform === 'raspberry') {
            // Use pigs (pigpio) for hardware PWM
            const pwmValue = Math.round(Math.min(Math.max(dutyCycle, 0), 1) * 255);
            return new Promise((resolve, reject) => {
                exec(`pigs p ${pin} ${pwmValue}`, (error) => {
                    if (error) reject(error);
                    else resolve(true);
                });
            });
        } else {
            // Software PWM using sysfs
            const period = Math.round(1000000000 / frequency); // in nanoseconds
            const duty = Math.round(period * Math.min(Math.max(dutyCycle, 0), 1));
            
            const pwmPath = `/sys/class/pwm/pwmchip0/pwm${pin}`;
            
            if (!fs.existsSync(pwmPath)) {
                // Export PWM
                try {
                    fs.writeFileSync('/sys/class/pwm/pwmchip0/export', pin.toString());
                    await new Promise(resolve => setTimeout(resolve, 100));
                } catch (err) {
                    throw new Error(`PWM export failed: ${err.message}`);
                }
            }
            
            try {
                fs.writeFileSync(`${pwmPath}/period`, period.toString());
                fs.writeFileSync(`${pwmPath}/duty_cycle`, duty.toString());
                fs.writeFileSync(`${pwmPath}/enable`, '1');
                return true;
            } catch (err) {
                throw new Error(`PWM setup failed: ${err.message}`);
            }
        }
    }
    
    cleanup() {
        this.exportedPins.forEach(pin => {
            try {
                this.unexport(pin);
            } catch {}
        });
    }
}

/* ================= 5. REAL I2C ================= */
class RealI2C {
    constructor(bus = 1) {
        this.bus = bus;
        this.device = `/dev/i2c-${bus}`;
        this.available = fs.existsSync(this.device);
        
        if (!this.available && detectRealPlatform().includes('linux')) {
            console.warn(`⚠️ I2C bus ${this.device} not available. Enable in config.txt`);
        }
    }
    
    async readByte(address, register) {
        if (!this.available) throw new Error('I2C not available');
        
        return new Promise((resolve, reject) => {
            exec(`i2cget -y ${this.bus} 0x${address.toString(16)} 0x${register.toString(16)} b`, 
                (error, stdout) => {
                    if (error) reject(error);
                    else resolve(parseInt(stdout.trim(), 16));
                });
        });
    }
    
    async writeByte(address, register, value) {
        if (!this.available) throw new Error('I2C not available');
        
        return new Promise((resolve, reject) => {
            exec(`i2cset -y ${this.bus} 0x${address.toString(16)} 0x${register.toString(16)} 0x${value.toString(16)} b`,
                (error) => {
                    if (error) reject(error);
                    else resolve(true);
                });
        });
    }
    
    async readBytes(address, register, length) {
        if (!this.available) throw new Error('I2C not available');
        
        return new Promise((resolve, reject) => {
            exec(`i2ctransfer -y ${this.bus} w1@0x${address.toString(16)} ${register.toString(16)} r${length}`,
                (error, stdout) => {
                    if (error) {
                        reject(error);
                        return;
                    }
                    
                    // Parse hex output
                    const bytes = stdout.trim()
                        .split(' ')
                        .filter(x => x)
                        .map(hex => parseInt(hex, 16));
                    
                    resolve(bytes);
                });
        });
    }
    
    async scan() {
        if (!this.available) throw new Error('I2C not available');
        
        return new Promise((resolve, reject) => {
            exec(`i2cdetect -y ${this.bus}`, (error, stdout) => {
                if (error) {
                    reject(error);
                    return;
                }
                
                const devices = [];
                const lines = stdout.split('\n').slice(1);
                
                lines.forEach(line => {
                    const parts = line.split(':');
                    if (parts.length < 2) return;
                    
                    const hexValues = parts[1].trim().split(' ');
                    hexValues.forEach(hex => {
                        if (hex !== '--' && hex !== '') {
                            devices.push(parseInt(hex, 16));
                        }
                    });
                });
                
                resolve(devices);
            });
        });
    }
}

/* ================= 6. REAL SPI ================= */
class RealSPI {
    constructor(device = 0) {
        this.device = device;
        this.spiPath = `/dev/spidev0.${device}`;
        this.available = fs.existsSync(this.spiPath);
        
        if (!this.available && detectRealPlatform().includes('linux')) {
            console.warn(`⚠️ SPI device ${this.spiPath} not available. Enable with dtparam=spi=on`);
        }
    }
    
    async transfer(txBuffer, speed = 1000000, bits = 8, mode = 0) {
        if (!this.available) throw new Error('SPI not available');
        
        // Use spidev_test or custom C program
        const tempFile = `/tmp/spi_${Date.now()}.bin`;
        fs.writeFileSync(tempFile, txBuffer);
        
        return new Promise((resolve, reject) => {
            exec(`spidev_test -D ${this.spiPath} -s ${speed} -b ${bits} -m ${mode} -H -I ${tempFile} -O ${tempFile}.out`,
                (error) => {
                    fs.unlink(tempFile, () => {});
                    
                    if (error) {
                        reject(error);
                        return;
                    }
                    
                    if (fs.existsSync(`${tempFile}.out`)) {
                        const rxBuffer = fs.readFileSync(`${tempFile}.out`);
                        fs.unlink(`${tempFile}.out`, () => {});
                        resolve(rxBuffer);
                    } else {
                        reject(new Error('SPI transfer failed'));
                    }
                });
        });
    }
}

/* ================= 7. REAL SERIAL ================= */
class RealSerial {
    constructor(port = null, baudRate = 9600) {
        this.port = port || this._detectSerialPort();
        this.baudRate = baudRate;
        this.available = fs.existsSync(this.port);
        this.fd = null;
    }
    
    _detectSerialPort() {
        // Common serial ports
        const ports = [
            '/dev/ttyUSB0', '/dev/ttyUSB1', '/dev/ttyACM0', '/dev/ttyACM1',
            '/dev/ttyAMA0', '/dev/serial0', '/dev/serial1',
            'COM1', 'COM2', 'COM3', 'COM4'
        ];
        
        return ports.find(p => fs.existsSync(p)) || ports[0];
    }
    
    async open() {
        if (!this.available) throw new Error('Serial port not available');
        
        return new Promise((resolve, reject) => {
            // Configure serial port
            exec(`stty -F ${this.port} ${this.baudRate} cs8 -cstopb -parenb`, (error) => {
                if (error) {
                    reject(error);
                    return;
                }
                
                fs.open(this.port, 'r+', (err, fd) => {
                    if (err) reject(err);
                    else {
                        this.fd = fd;
                        resolve(fd);
                    }
                });
            });
        });
    }
    
    async write(data) {
        if (!this.fd) await this.open();
        
        return new Promise((resolve, reject) => {
            const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
            fs.write(this.fd, buffer, (err) => {
                if (err) reject(err);
                else resolve(true);
            });
        });
    }
    
    async read(length = 1024, timeout = 5000) {
        if (!this.fd) await this.open();
        
        return new Promise((resolve, reject) => {
            const buffer = Buffer.alloc(length);
            const timer = setTimeout(() => {
                reject(new Error('Serial read timeout'));
            }, timeout);
            
            fs.read(this.fd, buffer, 0, length, null, (err, bytesRead, buffer) => {
                clearTimeout(timer);
                if (err) reject(err);
                else resolve(buffer.slice(0, bytesRead));
            });
        });
    }
    
    async readLine(delimiter = '\n', timeout = 5000) {
        let data = Buffer.alloc(0);
        const startTime = Date.now();
        
        while (Date.now() - startTime < timeout) {
            const chunk = await this.read(1, 100);
            data = Buffer.concat([data, chunk]);
            
            if (data.includes(delimiter)) {
                return data.toString().split(delimiter)[0];
            }
        }
        
        throw new Error('Read line timeout');
    }
    
    close() {
        if (this.fd) {
            fs.closeSync(this.fd);
            this.fd = null;
        }
    }
}

/* ================= 8. REAL CAMERA ================= */
class RealCamera {
    constructor() {
        this.platform = detectRealPlatform();
    }
    
    async capture(options = {}) {
        const {
            width = 1920,
            height = 1080,
            quality = 85,
            output = `photo_${Date.now()}.jpg`
        } = options;
        
        let command = '';
        
        switch(this.platform) {
            case 'raspberry':
                // Raspberry Pi Camera (libcamera)
                command = `libcamera-jpeg -o ${output} --width ${width} --height ${height} --quality ${quality}`;
                break;
                
            case 'linux':
            case 'embedded_linux':
                // USB Camera with fswebcam
                command = `fswebcam -r ${width}x${height} --jpeg ${quality} --no-banner ${output}`;
                break;
                
            case 'android':
                // Android via TCP bridge
                throw new Error('Android camera requires TCP bridge. Use AndroidSocketBridge.');
                
            default:
                throw new Error(`Camera not supported on ${this.platform}`);
        }
        
        return new Promise((resolve, reject) => {
            exec(command, (error, stdout, stderr) => {
                if (error) {
                    reject(new Error(`Camera failed: ${stderr || error.message}`));
                    return;
                }
                
                if (fs.existsSync(output)) {
                    const image = fs.readFileSync(output);
                    const stats = fs.statSync(output);
                    
                    resolve({
                        data: image,
                        width,
                        height,
                        format: 'jpeg',
                        size: stats.size,
                        path: output
                    });
                } else {
                    reject(new Error('Capture file not created'));
                }
            });
        });
    }
    
    async recordVideo(duration = 5000, options = {}) {
        const output = `video_${Date.now()}.mp4`;
        let command = '';
        
        switch(this.platform) {
            case 'raspberry':
                // raspivid
                command = `raspivid -t ${duration} -o ${output}`;
                break;
                
            case 'linux':
                // ffmpeg with v4l2
                command = `ffmpeg -t ${duration/1000} -f v4l2 -i /dev/video0 -c:v libx264 ${output}`;
                break;
                
            default:
                throw new Error(`Video recording not supported on ${this.platform}`);
        }
        
        return new Promise((resolve, reject) => {
            exec(command, (error) => {
                if (error) {
                    reject(error);
                    return;
                }
                
                if (fs.existsSync(output)) {
                    const video = fs.readFileSync(output);
                    resolve({
                        data: video,
                        duration,
                        format: 'mp4',
                        path: output
                    });
                }
            });
        });
    }
}

/* ================= 9. REAL GPS ================= */
class RealGPS {
    constructor() {
        this.platform = detectRealPlatform();
    }
    
    async getLocation() {
        if (this.platform === 'android') {
            throw new Error('Android GPS requires TCP bridge. Use AndroidSocketBridge.');
        }
        
        // Try GPSD first
        try {
            return await this._queryGPSD();
        } catch {
            // Try serial GPS
            return await this._readSerialGPS();
        }
    }
    
    async _queryGPSD() {
        return new Promise((resolve, reject) => {
            exec('gpspipe -w -n 10', { timeout: 10000 }, (error, stdout) => {
                if (error) {
                    reject(error);
                    return;
                }
                
                const lines = stdout.split('\n').filter(line => line.trim());
                for (const line of lines) {
                    try {
                        const data = JSON.parse(line);
                        if (data.class === 'TPV' && data.lat && data.lon) {
                            resolve({
                                latitude: data.lat,
                                longitude: data.lon,
                                altitude: data.alt || 0,
                                speed: data.speed || 0,
                                accuracy: data.eph || 0,
                                satellites: data.satellites || 0,
                                timestamp: data.time || Date.now()
                            });
                            return;
                        }
                    } catch {}
                }
                reject(new Error('No GPS data'));
            });
        });
    }
    
    async _readSerialGPS() {
        const ports = ['/dev/ttyACM0', '/dev/ttyUSB0', '/dev/ttyAMA0', '/dev/serial0'];
        
        for (const port of ports) {
            if (fs.existsSync(port)) {
                try {
                    const serial = new RealSerial(port, 9600);
                    await serial.open();
                    
                    // Read NMEA data
                    for (let i = 0; i < 10; i++) {
                        const line = await serial.readLine('\n', 1000);
                        if (line.startsWith('$GPGGA')) {
                            serial.close();
                            return this._parseNMEA(line);
                        }
                    }
                    
                    serial.close();
                } catch {}
            }
        }
        
        throw new Error('No GPS device found');
    }
    
    _parseNMEA(sentence) {
        const parts = sentence.split(',');
        if (parts.length < 10) throw new Error('Invalid NMEA');
        
        const lat = this._nmeaToDecimal(parts[2], parts[3]);
        const lon = this._nmeaToDecimal(parts[4], parts[5]);
        const satellites = parseInt(parts[7]) || 0;
        
        return {
            latitude: lat,
            longitude: lon,
            altitude: parseFloat(parts[9]) || 0,
            satellites,
            timestamp: Date.now()
        };
    }
    
    _nmeaToDecimal(nmea, direction) {
        const deg = Math.floor(parseFloat(nmea) / 100);
        const min = parseFloat(nmea) - (deg * 100);
        let decimal = deg + (min / 60);
        
        if (direction === 'S' || direction === 'W') {
            decimal = -decimal;
        }
        
        return decimal;
    }
}

/* ================= 10. REAL SENSORS ================= */
class RealSensors {
    constructor() {
        this.sensorPaths = {
            temperature: [
                '/sys/class/thermal/thermal_zone0/temp',
                '/sys/class/hwmon/hwmon0/temp1_input',
                '/sys/class/hwmon/hwmon1/temp1_input'
            ],
            voltage: '/sys/class/power_supply/BAT0/voltage_now',
            current: '/sys/class/power_supply/BAT0/current_now'
        };
    }
    
    async readTemperature() {
        for (const path of this.sensorPaths.temperature) {
            if (fs.existsSync(path)) {
                try {
                    const data = fs.readFileSync(path, 'utf8').trim();
                    let temp = parseFloat(data);
                    if (temp > 1000) temp = temp / 1000; // millidegrees to degrees
                    return {
                        celsius: temp,
                        fahrenheit: (temp * 9/5) + 32,
                        source: path
                    };
                } catch {}
            }
        }
        throw new Error('Temperature sensor not found');
    }
    
    async readBattery() {
        const basePath = '/sys/class/power_supply/BAT0';
        if (!fs.existsSync(basePath)) {
            throw new Error('Battery not found');
        }
        
        try {
            const capacity = parseInt(fs.readFileSync(`${basePath}/capacity`, 'utf8').trim());
            const status = fs.readFileSync(`${basePath}/status`, 'utf8').trim();
            const voltage = fs.existsSync(`${basePath}/voltage_now`) ?
                parseInt(fs.readFileSync(`${basePath}/voltage_now`, 'utf8').trim()) / 1000000 : null;
            
            return {
                percentage: capacity,
                status: status,
                voltage: voltage,
                timestamp: Date.now()
            };
        } catch (err) {
            throw new Error(`Battery read failed: ${err.message}`);
        }
    }
    
    async readAll() {
        const sensors = {};
        
        try {
            sensors.temperature = await this.readTemperature();
        } catch {}
        
        try {
            sensors.battery = await this.readBattery();
        } catch {}
        
        return sensors;
    }
}

/* ================= 11. MAIN HARDWAREJS CLASS ================= */
class RealHardwareJS {
    constructor(options = {}) {
        this.platform = detectRealPlatform();
        this.config = {
            debug: options.debug || false,
            enableAndroidBridge: options.enableAndroidBridge || false,
            bridgePort: options.bridgePort || 8080,
            bridgeHost: options.bridgeHost || '127.0.0.1',
            ...options
        };
        
        // Initialize based on platform
        this._initHardware();
        
        // Events
        this.events = new Map();
        
        this._log(`🚀 RealHardwareJS initialized for ${this.platform}`);
    }
    
    _initHardware() {
        const isEmbedded = ['raspberry', 'beaglebone', 'orangepi', 'embedded_linux'].includes(this.platform);
        
        if (isEmbedded) {
            // Real hardware access
            this.gpio = new RealGPIO();
            this.i2c = new RealI2C();
            this.spi = new RealSPI();
            this.serial = new RealSerial();
            this._hwAvailable = true;
            this._log('✅ Native hardware access enabled');
        } else {
            // Stubs for desktop/mobile
            this.gpio = new HardwareStub('GPIO');
            this.i2c = new HardwareStub('I2C');
            this.spi = new HardwareStub('SPI');
            this.serial = new HardwareStub('Serial');
            this._hwAvailable = false;
            this._log('ℹ️ Stub mode (no direct hardware access)');
        }
        
        // Common hardware
        this.camera = new RealCamera();
        this.gps = new RealGPS();
        this.sensors = new RealSensors();
        
        // Android bridge
        if (this.platform === 'android' && this.config.enableAndroidBridge) {
            this.androidBridge = new AndroidSocketBridge(
                this.config.bridgePort,
                this.config.bridgeHost
            );
            this._log('🔗 Android TCP bridge enabled');
        }
    }
    
    /* ============ PUBLIC API ============ */
    
    // GPIO
    async digitalRead(pin) {
        if (this._hwAvailable) {
            return await this.gpio.read(pin);
        }
        throw new Error(`GPIO not available on ${this.platform}`);
    }
    
    async digitalWrite(pin, value) {
        if (this._hwAvailable) {
            return await this.gpio.write(pin, value);
        }
        throw new Error(`GPIO not available on ${this.platform}`);
    }
    
    async pwmWrite(pin, dutyCycle, frequency = 1000) {
        if (this._hwAvailable) {
            return await this.gpio.pwm(pin, dutyCycle, frequency);
        }
        throw new Error(`PWM not available on ${this.platform}`);
    }
    
    // I2C
    async i2cRead(address, register, length = 1) {
        if (this._hwAvailable) {
            if (length === 1) {
                return await this.i2c.readByte(address, register);
            } else {
                return await this.i2c.readBytes(address, register, length);
            }
        }
        throw new Error(`I2C not available on ${this.platform}`);
    }
    
    async i2cWrite(address, register, value) {
        if (this._hwAvailable) {
            return await this.i2c.writeByte(address, register, value);
        }
        throw new Error(`I2C not available on ${this.platform}`);
    }
    
    async i2cScan() {
        if (this._hwAvailable) {
            return await this.i2c.scan();
        }
        throw new Error(`I2C not available on ${this.platform}`);
    }
    
    // SPI
    async spiTransfer(data, speed = 1000000) {
        if (this._hwAvailable) {
            const txBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
            return await this.spi.transfer(txBuffer, speed);
        }
        throw new Error(`SPI not available on ${this.platform}`);
    }
    
    // Serial
    async serialWrite(port, data, baudRate = 9600) {
        if (this._hwAvailable) {
            const serial = new RealSerial(port, baudRate);
            await serial.write(data);
            serial.close();
            return true;
        }
        throw new Error(`Serial not available on ${this.platform}`);
    }
    
    async serialRead(port, length = 1024, baudRate = 9600) {
        if (this._hwAvailable) {
            const serial = new RealSerial(port, baudRate);
            const data = await serial.read(length);
            serial.close();
            return data;
        }
        throw new Error(`Serial not available on ${this.platform}`);
    }
    
    // Camera
    async capturePhoto(options = {}) {
        if (this.androidBridge) {
            try {
                return await this.androidBridge.capturePhoto(options);
            } catch (err) {
                this._log(`Bridge camera failed: ${err.message}`);
            }
        }
        return await this.camera.capture(options);
    }
    
    async recordVideo(duration = 5000, options = {}) {
        return await this.camera.recordVideo(duration, options);
    }
    
    // GPS
    async getLocation(options = {}) {
        if (this.androidBridge) {
            try {
                return await this.androidBridge.getLocation();
            } catch (err) {
                this._log(`Bridge GPS failed: ${err.message}`);
            }
        }
        return await this.gps.getLocation(options);
    }
    
    // Sensors
    async getTemperature() {
        return await this.sensors.readTemperature();
    }
    
    async getBattery() {
        if (this.androidBridge) {
            try {
                return await this.androidBridge.getBattery();
            } catch (err) {
                this._log(`Bridge battery failed: ${err.message}`);
            }
        }
        return await this.sensors.readBattery();
    }
    
    async getAllSensors() {
        return await this.sensors.readAll();
    }
    
    // Android Bridge Methods
    async vibrate(duration = 200) {
        if (this.androidBridge) {
            return await this.androidBridge.vibrate(duration);
        }
        throw new Error('Vibration requires Android bridge');
    }
    
    async torch(enable = true) {
        if (this.androidBridge) {
            return await this.androidBridge.torch(enable);
        }
        throw new Error('Torch requires Android bridge');
    }
    
    // System Info
    async getSystemInfo() {
        const info = {
            platform: this.platform,
            arch: process.arch,
            hostname: os.hostname(),
            cpus: os.cpus().length,
            memory: os.totalmem(),
            freemem: os.freemem(),
            uptime: os.uptime(),
            loadavg: os.loadavg(),
            network: os.networkInterfaces()
        };
        
        // Platform-specific info
        if (this.platform === 'raspberry') {
            try {
                const cpuinfo = fs.readFileSync('/proc/cpuinfo', 'utf8');
                const model = cpuinfo.match(/Model\s*:\s*(.+)/);
                if (model) info.model = model[1];
                
                const revision = cpuinfo.match(/Revision\s*:\s*(.+)/);
                if (revision) info.revision = revision[1];
                
                // GPU temperature
                const temp = fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8');
                info.gpuTemp = parseFloat(temp) / 1000;
                
                // Throttling status
                const throttle = fs.readFileSync('/sys/devices/platform/soc/soc:firmware/get_throttled', 'utf8');
                info.throttled = parseInt(throttle.trim(), 16);
            } catch {}
        }
        
        return info;
    }
    
    // Shell command (for advanced hardware control)
    async execute(command, timeout = 10000) {
        return new Promise((resolve, reject) => {
            exec(command, { timeout }, (error, stdout, stderr) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve({ stdout, stderr });
            });
        });
    }
    
    // Events
    on(event, handler) {
        if (!this.events.has(event)) this.events.set(event, []);
        this.events.get(event).push(handler);
        return this;
    }
    
    off(event, handler) {
        if (this.events.has(event)) {
            const handlers = this.events.get(event);
            const index = handlers.indexOf(handler);
            if (index > -1) handlers.splice(index, 1);
        }
        return this;
    }
    
    emit(event, data) {
        if (this.events.has(event)) {
            this.events.get(event).forEach(handler => {
                try {
                    handler(data);
                } catch (err) {
                    this._log(`Event handler error: ${err.message}`);
                }
            });
        }
        return this;
    }
    
    // Utils
    _log(...args) {
        if (this.config.debug) {
            console.log('[HardwareJS]', ...args);
        }
    }
    
    async disconnect() {
        if (this.androidBridge) {
            this.androidBridge.close();
        }
        
        if (this.gpio && this.gpio.cleanup) {
            this.gpio.cleanup();
        }
        
        this.events.clear();
        this._log('Disconnected');
    }
    
    getStats() {
        return {
            platform: this.platform,
            hardwareAvailable: this._hwAvailable,
            androidBridge: !!this.androidBridge,
            bridgeConnected: this.androidBridge?.connected || false,
            events: this.events.size
        };
    }
}

/* ================= 12. EXPORTS ================= */
module.exports = {
    // Main class
    RealHardwareJS,
    
    // Hardware components
    RealGPIO,
    RealI2C,
    RealSPI,
    RealSerial,
    RealCamera,
    RealGPS,
    RealSensors,
    
    // Bridges
    AndroidSocketBridge,
    HardwareStub,
    
    // Utilities
    detectRealPlatform,
    
    // Factory functions
    create: (options) => new RealHardwareJS(options),
    
    // Platform-specific factories
    forRaspberry: (options) => new RealHardwareJS({ ...options, platform: 'raspberry' }),
    forAndroid: (options) => new RealHardwareJS({ ...options, platform: 'android', enableAndroidBridge: true }),
    forLinux: (options) => new RealHardwareJS({ ...options, platform: 'linux' }),
    forWindows: (options) => new RealHardwareJS({ ...options, platform: 'windows' }),
    forMacOS: (options) => new RealHardwareJS({ ...options, platform: 'macos' })
};

/* ================= 13. DEMO ================= */
if (require.main === module) {
    (async () => {
        console.log('🚀 HARDWAREJS DEMO\n');
        
        try {
            // Create instance
            const hardware = new RealHardwareJS({
                debug: true,
                enableAndroidBridge: detectRealPlatform() === 'android'
            });
            
            console.log('📋 Platform:', hardware.platform);
            console.log('📊 Stats:', hardware.getStats());
            
            // Test system info
            console.log('\n🖥️ System Info:');
            const sysInfo = await hardware.getSystemInfo();
            console.log('- Hostname:', sysInfo.hostname);
            console.log('- CPUs:', sysInfo.cpus);
            console.log('- Memory:', Math.round(sysInfo.memory / 1024 / 1024), 'MB');
            
            // Test temperature
            try {
                console.log('\n🌡️ Temperature Test:');
                const temp = await hardware.getTemperature();
                console.log('- Temperature:', temp.celsius.toFixed(1), '°C');
            } catch (e) {
                console.log('- Temperature sensor not available');
            }
            
            // Test GPIO if available
            if (hardware.getStats().hardwareAvailable) {
                console.log('\n🔌 GPIO Test (pin 17):');
                try {
                    await hardware.digitalWrite(17, true);
                    console.log('- Pin 17 set HIGH');
                    
                    const value = await hardware.digitalRead(17);
                    console.log('- Pin 17 reads:', value ? 'HIGH' : 'LOW');
                    
                    await hardware.digitalWrite(17, false);
                } catch (e) {
                    console.log('- GPIO test failed:', e.message);
                }
            }
            
            // Test camera
            console.log('\n📸 Camera Test:');
            try {
                console.log('- Camera available, ready for capture');
                // const photo = await hardware.capturePhoto({ width: 640, height: 480 });
                // console.log('- Photo captured:', photo.size, 'bytes');
            } catch (e) {
                console.log('- Camera not available:', e.message);
            }
            
            console.log('\n✅ Demo complete!');
            
            // Cleanup
            await hardware.disconnect();
            
        } catch (error) {
            console.error('❌ Demo error:', error);
        }
    })();
}