'use strict';

// ==============================================
// 📦 IMPORTS & CONSTANTS
// ==============================================
const { Buffer } = require('buffer');
const { performance } = require('perf_hooks');
const crypto = require('crypto');
const zlib = require('zlib');

// Safety limits
const MAX_BUFFER_SIZE = 100 * 1024 * 1024; // 100MB
const MAX_CACHE_SIZE = 10000;
const MAX_KEY_LENGTH = 255;
const VERSION = '3.1.0';
const MAGIC_BYTES = 'DOLP';

// ==============================================
// 🎯 ENHANCED MAPPING TABLES
// ==============================================
const MAPPING = {
    ELEM: new Map([
        ['DIV', 1], ['SPAN', 2], ['BUTTON', 3], ['INPUT', 4], ['P', 5],
        ['A', 6], ['IMG', 7], ['H1', 8], ['H2', 9], ['H3', 10],
        ['FORM', 11], ['LABEL', 12], ['SELECT', 13], ['OPTION', 14],
        ['UL', 15], ['LI', 16], ['TEXTAREA', 17], ['TABLE', 18],
        ['TR', 19], ['TD', 20], ['TH', 21], ['NAV', 22], ['HEADER', 23],
        ['FOOTER', 24], ['SECTION', 25], ['ARTICLE', 26], ['ASIDE', 27],
        ['MAIN', 28], ['DIV_CONTAINER', 29], ['SPAN_INLINE', 30],
        ['TEXT', 0]
    ]),
    
    ATTR: new Map([
        ['CLASS', 32], ['ID', 33], ['STYLE', 34], ['SRC', 35], ['HREF', 36],
        ['VALUE', 37], ['TYPE', 38], ['NAME', 39], ['PLACEHOLDER', 40],
        ['ALT', 41], ['TITLE', 42], ['WIDTH', 43], ['HEIGHT', 44],
        ['TARGET', 45], ['REL', 46], ['ROWS', 47], ['COLS', 48],
        ['CHECKED', 49], ['DISABLED', 50], ['READONLY', 51], ['REQUIRED', 52],
        ['AUTOCOMPLETE', 53], ['AUTOFOCUS', 54], ['MAXLENGTH', 55],
        ['MINLENGTH', 56], ['PATTERN', 57], ['SIZE', 58], ['STEP', 59],
        ['DATA-*', 60]
    ]),
    
    CMD: new Map([
        ['CAMERA_CAPTURE', 64], ['GPS_GET', 65], ['VIBRATE', 66],
        ['FILE_READ', 67], ['FILE_WRITE', 68], ['NETWORK_STATUS', 69],
        ['BATTERY_STATUS', 70], ['NOTIFICATION', 71]
    ])
};

// Reverse mappings for faster lookups
const REVERSE_ELEM = new Map();
const REVERSE_ATTR = new Map();
const REVERSE_CMD = new Map();

MAPPING.ELEM.forEach((value, key) => REVERSE_ELEM.set(value, key));
MAPPING.ATTR.forEach((value, key) => REVERSE_ATTR.set(value, key));
MAPPING.CMD.forEach((value, key) => REVERSE_CMD.set(value, key));

// ==============================================
// 🔧 CONFIGURATION DEFAULTS
// ==============================================
const DEFAULT_CONFIG = {
    version: VERSION,
    debug: false,
    hardware: false,
    compression: true,
    validation: true,
    maxCacheSize: MAX_CACHE_SIZE,
    maxBufferSize: MAX_BUFFER_SIZE,
    language: 'en', // 'en' | 'np'
    logLevel: 'info', // 'error', 'warn', 'info', 'debug'
    enableMetrics: true,
    autoCompact: true,
    encryption: false,
    encryptionKey: null
};

// ==============================================
// 🛡️ ERROR HANDLER WITH MULTI-LANGUAGE SUPPORT
// ==============================================
class DolphinError extends Error {
    constructor(code, message, details = {}) {
        const messages = {
            'EN': {
                'INVALID_BUFFER': 'Invalid buffer provided',
                'BUFFER_FULL': 'Storage buffer is full',
                'KEY_TOO_LONG': `Key exceeds maximum length of ${MAX_KEY_LENGTH} bytes`,
                'INVALID_HTML': 'Invalid HTML structure',
                'MEMORY_EXCEEDED': 'Memory limit exceeded',
                'PARSE_ERROR': 'Failed to parse HTML',
                'COMPILE_ERROR': 'Compilation failed',
                'SECURITY_ERROR': 'Security violation detected'
            },
            'NP': {
                'INVALID_BUFFER': 'अमान्य बफर प्रदान गरियो',
                'BUFFER_FULL': 'भण्डारण बफर भरिएको छ',
                'KEY_TOO_LONG': `कुञ्जी ${MAX_KEY_LENGTH} बाइट्स भन्दा लामो छ`,
                'INVALID_HTML': 'अमान्य HTML संरचना',
                'MEMORY_EXCEEDED': 'स्मृति सीमा भन्दा बढी',
                'PARSE_ERROR': 'HTML पार्स गर्न असफल',
                'COMPILE_ERROR': 'कम्पाइलेसन असफल',
                'SECURITY_ERROR': 'सुरक्षा उल्लंघन पत्ता लाग्यो'
            }
        };
        
        const lang = details.language || 'EN';
        const msg = messages[lang]?.[code] || message;
        super(`[DolphinCSS ${code}] ${msg}`);
        
        this.code = code;
        this.timestamp = new Date().toISOString();
        this.details = details;
        
        Error.captureStackTrace(this, DolphinError);
    }
}

// ==============================================
// 💾 PRODUCTION-READY BINARY STORE
// ==============================================
class BinStore {
    constructor(config = {}) {
        this.config = {
            ...DEFAULT_CONFIG,
            ...config
        };
        
        this.validateConfig();
        
        const bufferSize = Math.min(
            config.size || 1e6,
            this.config.maxBufferSize
        );
        
        this.buffer = Buffer.alloc(bufferSize);
        this.index = new Map();
        this.position = 8; // Header space
        this.stats = {
            writes: 0,
            reads: 0,
            compactions: 0,
            errors: 0
        };
        
        this.writeHeader();
    }
    
    validateConfig() {
        if (this.config.maxBufferSize > MAX_BUFFER_SIZE) {
            throw new DolphinError('SECURITY_ERROR', 
                `Buffer size exceeds maximum safe limit of ${MAX_BUFFER_SIZE} bytes`);
        }
    }
    
    writeHeader() {
        this.buffer.write(MAGIC_BYTES, 0);
        this.buffer.writeUInt16LE(parseInt(VERSION.replace(/\./g, '')), 4);
        this.buffer.writeUInt16LE(this.config.compression ? 1 : 0, 6);
    }
    
    set(key, value, options = {}) {
        const startTime = performance.now();
        
        try {
            // Validate key
            if (typeof key !== 'string') {
                throw new DolphinError('INVALID_KEY', 'Key must be a string');
            }
            
            const keyBuffer = Buffer.from(key, 'utf8');
            if (keyBuffer.length > MAX_KEY_LENGTH) {
                throw new DolphinError('KEY_TOO_LONG', 
                    `Key length: ${keyBuffer.length}`, 
                    { language: this.config.language });
            }
            
            // Prepare value
            let valueBuffer;
            if (Buffer.isBuffer(value)) {
                valueBuffer = value;
            } else if (typeof value === 'object') {
                valueBuffer = Buffer.from(JSON.stringify(value), 'utf8');
            } else {
                valueBuffer = Buffer.from(String(value), 'utf8');
            }
            
            // Apply compression if enabled
            if (this.config.compression && valueBuffer.length > 100) {
                valueBuffer = zlib.deflateSync(valueBuffer);
            }
            
            // Calculate entry size
            const keyLength = keyBuffer.length;
            const valueLength = valueBuffer.length;
            const totalSize = 1 + keyLength + 4 + valueLength; // [keyLen][key][valLen][value]
            
            // Check buffer capacity
            if (this.position + totalSize > this.buffer.length) {
                if (this.config.autoCompact) {
                    this.compact();
                }
                
                if (this.position + totalSize > this.buffer.length) {
                    throw new DolphinError('BUFFER_FULL', 
                        'Consider increasing buffer size or enabling compression');
                }
            }
            
            // Write entry
            let pos = this.position;
            
            // Write key length (1 byte)
            this.buffer.writeUInt8(keyLength, pos);
            pos += 1;
            
            // Write key
            keyBuffer.copy(this.buffer, pos);
            pos += keyLength;
            
            // Write value length (4 bytes - supports up to 4GB)
            this.buffer.writeUInt32LE(valueLength, pos);
            pos += 4;
            
            // Write value
            valueBuffer.copy(this.buffer, pos);
            
            // Update index
            this.index.set(key, {
                position: this.position,
                size: totalSize,
                compressed: this.config.compression,
                timestamp: Date.now()
            });
            
            this.position += totalSize;
            this.stats.writes++;
            
            const duration = performance.now() - startTime;
            this.log('debug', `SET "${key}" (${valueBuffer.length} bytes) in ${duration.toFixed(2)}ms`);
            
            return {
                success: true,
                size: totalSize,
                position: this.position,
                duration
            };
            
        } catch (error) {
            this.stats.errors++;
            this.log('error', `SET failed for key "${key}":`, error);
            throw error;
        }
    }
    
    get(key) {
        const startTime = performance.now();
        
        try {
            const entry = this.index.get(key);
            if (!entry) {
                return null;
            }
            
            let pos = entry.position;
            
            // Read key length
            const keyLength = this.buffer.readUInt8(pos);
            pos += 1;
            
            // Skip key
            pos += keyLength;
            
            // Read value length
            const valueLength = this.buffer.readUInt32LE(pos);
            pos += 4;
            
            // Extract value
            const valueBuffer = this.buffer.slice(pos, pos + valueLength);
            
            let result;
            if (entry.compressed) {
                result = zlib.inflateSync(valueBuffer);
            } else {
                result = valueBuffer;
            }
            
            // Try to parse as JSON if possible
            try {
                const text = result.toString('utf8');
                const parsed = JSON.parse(text);
                result = parsed;
            } catch {
                // Keep as buffer or string
                if (!Buffer.isBuffer(result)) {
                    result = result.toString('utf8');
                }
            }
            
            this.stats.reads++;
            const duration = performance.now() - startTime;
            
            this.log('debug', `GET "${key}" in ${duration.toFixed(2)}ms`);
            
            return result;
            
        } catch (error) {
            this.stats.errors++;
            this.log('error', `GET failed for key "${key}":`, error);
            return null;
        }
    }
    
    delete(key) {
        const entry = this.index.get(key);
        if (entry) {
            this.index.delete(key);
            this.log('info', `DELETE "${key}"`);
            return true;
        }
        return false;
    }
    
    compact() {
        const startTime = performance.now();
        
        if (this.index.size === 0) {
            this.position = 8;
            return;
        }
        
        const newBuffer = Buffer.alloc(this.buffer.length);
        let newPos = 8;
        
        // Copy header
        this.buffer.copy(newBuffer, 0, 0, 8);
        
        const newIndex = new Map();
        
        // Reorganize entries
        this.index.forEach((entry, key) => {
            const entryData = this.buffer.slice(entry.position, entry.position + entry.size);
            entryData.copy(newBuffer, newPos);
            
            newIndex.set(key, {
                ...entry,
                position: newPos,
                size: entry.size
            });
            
            newPos += entry.size;
        });
        
        this.buffer = newBuffer;
        this.index = newIndex;
        this.position = newPos;
        this.stats.compactions++;
        
        const duration = performance.now() - startTime;
        this.log('info', `COMPACTED store in ${duration.toFixed(2)}ms`);
    }
    
    clear() {
        this.index.clear();
        this.position = 8;
        this.buffer.fill(0, 8);
        this.log('info', 'CLEARED all data');
    }
    
    getStats() {
        return {
            entries: this.index.size,
            usedBytes: this.position,
            totalBytes: this.buffer.length,
            freeBytes: this.buffer.length - this.position,
            efficiency: ((this.position / this.buffer.length) * 100).toFixed(2) + '%',
            operations: { ...this.stats },
            averageReadTime: this.stats.reads > 0 ? 
                (this.stats.totalReadTime / this.stats.reads).toFixed(2) + 'ms' : 'N/A'
        };
    }
    
    export() {
        return {
            header: {
                magic: MAGIC_BYTES,
                version: VERSION,
                compression: this.config.compression,
                entries: this.index.size
            },
            data: this.buffer.slice(0, this.position),
            index: Array.from(this.index.entries())
        };
    }
    
    import(data) {
        if (!data || !data.data || !Buffer.isBuffer(data.data)) {
            throw new DolphinError('INVALID_IMPORT', 'Invalid import data');
        }
        
        data.data.copy(this.buffer, 0);
        this.position = data.data.length;
        
        if (data.index) {
            this.index = new Map(data.index);
        }
        
        this.log('info', `IMPORTED ${this.index.size} entries`);
    }
    
    log(level, ...args) {
        if (this.config.debug || this.config.logLevel === 'debug') {
            const timestamp = new Date().toISOString();
            console.log(`[${timestamp}] [BinStore ${level.toUpperCase()}]`, ...args);
        }
    }
}

// ==============================================
// ⚡ ADVANCED HTML PARSER (Production Ready)
// ==============================================
class HTMLParser {
    constructor() {
        this.stack = [];
        this.errors = [];
    }
    
    parse(html) {
        const startTime = performance.now();
        
        try {
            // Basic HTML validation
            if (typeof html !== 'string' || html.trim().length === 0) {
                throw new DolphinError('INVALID_HTML', 'Empty or invalid HTML');
            }
            
            // Remove comments and normalize whitespace
            const cleaned = this.preprocess(html);
            
            // Parse using state machine approach
            const ast = this.parseWithStateMachine(cleaned);
            
            const duration = performance.now() - startTime;
            
            return {
                success: true,
                ast,
                stats: {
                    nodes: this.countNodes(ast),
                    depth: this.calculateDepth(ast),
                    parseTime: duration,
                    errors: this.errors.length
                }
            };
            
        } catch (error) {
            this.errors.push(error);
            return {
                success: false,
                error: error.message,
                errors: this.errors
            };
        }
    }
    
    preprocess(html) {
        // Remove HTML comments
        let cleaned = html.replace(/<!--[\s\S]*?-->/g, '');
        
        // Normalize whitespace (but preserve text content)
        cleaned = cleaned.replace(/\s+/g, ' ').trim();
        
        // Validate basic HTML structure
        if (!this.isValidHTML(cleaned)) {
            throw new DolphinError('INVALID_HTML', 'Malformed HTML structure');
        }
        
        return cleaned;
    }
    
    isValidHTML(html) {
        // Simple validation: check for unmatched tags
        const tagStack = [];
        const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g;
        let match;
        
        while ((match = tagRegex.exec(html)) !== null) {
            const [fullTag, tagName] = match;
            
            if (fullTag.startsWith('</')) {
                // Closing tag
                if (tagStack.length === 0 || tagStack.pop() !== tagName.toLowerCase()) {
                    return false;
                }
            } else if (!fullTag.endsWith('/>')) {
                // Opening tag (not self-closing)
                tagStack.push(tagName.toLowerCase());
            }
        }
        
        return tagStack.length === 0;
    }
    
    parseWithStateMachine(html) {
        const root = { type: 'fragment', children: [] };
        this.stack = [root];
        
        let i = 0;
        const len = html.length;
        
        while (i < len) {
            if (html[i] === '<') {
                // Handle tag
                if (html[i + 1] === '/') {
                    // Closing tag
                    i = this.parseClosingTag(html, i);
                } else {
                    // Opening tag
                    i = this.parseOpeningTag(html, i);
                }
            } else {
                // Handle text node
                i = this.parseText(html, i);
            }
        }
        
        return root.children.length === 1 ? root.children[0] : root;
    }
    
    parseOpeningTag(html, i) {
        i++; // Skip '<'
        
        // Get tag name
        const start = i;
        while (i < html.length && /[a-zA-Z0-9]/.test(html[i])) {
            i++;
        }
        
        const tagName = html.slice(start, i).toUpperCase();
        
        // Skip whitespace
        while (i < html.length && /\s/.test(html[i])) {
            i++;
        }
        
        // Parse attributes
        const attributes = {};
        while (i < html.length && html[i] !== '>' && html[i] !== '/') {
            i = this.parseAttribute(html, i, attributes);
        }
        
        // Check for self-closing
        const isSelfClosing = html[i] === '/';
        if (isSelfClosing) {
            i++; // Skip '/'
        }
        
        i++; // Skip '>'
        
        // Create node
        const node = {
            type: 'element',
            tag: tagName,
            attributes,
            children: []
        };
        
        // Add to current parent
        const currentParent = this.stack[this.stack.length - 1];
        currentParent.children.push(node);
        
        // Push to stack if not self-closing
        if (!isSelfClosing) {
            this.stack.push(node);
        }
        
        return i;
    }
    
    parseAttribute(html, i, attributes) {
        // Skip whitespace
        while (i < html.length && /\s/.test(html[i])) {
            i++;
        }
        
        // Get attribute name
        const nameStart = i;
        while (i < html.length && /[a-zA-Z0-9\-]/.test(html[i])) {
            i++;
        }
        
        const name = html.slice(nameStart, i).toUpperCase();
        
        // Skip whitespace
        while (i < html.length && /\s/.test(html[i])) {
            i++;
        }
        
        // Check for value
        if (html[i] === '=') {
            i++; // Skip '='
            
            // Skip whitespace
            while (i < html.length && /\s/.test(html[i])) {
                i++;
            }
            
            // Get value
            const quote = html[i];
            if (quote === '"' || quote === "'") {
                i++; // Skip quote
                const valueStart = i;
                
                while (i < html.length && html[i] !== quote) {
                    i++;
                }
                
                const value = html.slice(valueStart, i);
                attributes[name] = value;
                i++; // Skip closing quote
            }
        } else {
            // Boolean attribute
            attributes[name] = true;
        }
        
        return i;
    }
    
    parseClosingTag(html, i) {
        i += 2; // Skip '</'
        
        // Get tag name
        const start = i;
        while (i < html.length && /[a-zA-Z0-9]/.test(html[i])) {
            i++;
        }
        
        // Skip '>'
        while (i < html.length && html[i] !== '>') {
            i++;
        }
        
        i++; // Skip '>'
        
        // Pop from stack
        this.stack.pop();
        
        return i;
    }
    
    parseText(html, i) {
        const start = i;
        
        while (i < html.length && html[i] !== '<') {
            i++;
        }
        
        const text = html.slice(start, i).trim();
        
        if (text) {
            const node = {
                type: 'text',
                value: text
            };
            
            const currentParent = this.stack[this.stack.length - 1];
            currentParent.children.push(node);
        }
        
        return i;
    }
    
    countNodes(node) {
        if (!node.children || node.children.length === 0) {
            return 1;
        }
        
        return 1 + node.children.reduce((sum, child) => sum + this.countNodes(child), 0);
    }
    
    calculateDepth(node, current = 0) {
        if (!node.children || node.children.length === 0) {
            return current;
        }
        
        const childDepths = node.children.map(child => 
            this.calculateDepth(child, current + 1)
        );
        
        return Math.max(...childDepths);
    }
}

// ==============================================
// 🚀 PRODUCTION-READY DOLPHIN COMPILER
// ==============================================
class DolphinCompiler {
    constructor(config = {}) {
        this.config = {
            ...DEFAULT_CONFIG,
            ...config
        };
        
        this.cache = new Map();
        this.parser = new HTMLParser();
        this.metrics = {
            compilations: 0,
            cacheHits: 0,
            cacheMisses: 0,
            totalTime: 0,
            errors: 0
        };
        
        // LRU cache implementation
        this.cacheOrder = [];
    }
    
    compile(html, options = {}) {
        const startTime = performance.now();
        const compileId = crypto.randomBytes(4).toString('hex');
        
        this.log('info', `[${compileId}] Starting compilation`);
        
        try {
            // Validate input
            if (typeof html !== 'string') {
                throw new DolphinError('INVALID_INPUT', 'HTML must be a string');
            }
            
            if (html.length > 10 * 1024 * 1024) { // 10MB limit
                throw new DolphinError('MEMORY_EXCEEDED', 
                    `HTML size (${html.length} bytes) exceeds limit`);
            }
            
            // Check cache
            const cacheKey = this.generateCacheKey(html, options);
            const cached = this.cache.get(cacheKey);
            
            if (cached && options.cache !== false) {
                this.metrics.cacheHits++;
                this.updateCacheOrder(cacheKey);
                
                const duration = performance.now() - startTime;
                this.metrics.totalTime += duration;
                
                this.log('debug', `[${compileId}] Cache hit, compiled in ${duration.toFixed(2)}ms`);
                
                return {
                    success: true,
                    buffer: cached.buffer,
                    fromCache: true,
                    metrics: {
                        duration,
                        size: cached.buffer.length,
                        cacheHit: true
                    }
                };
            }
            
            // Parse HTML
            const parseResult = this.parser.parse(html);
            if (!parseResult.success) {
                throw new DolphinError('PARSE_ERROR', 
                    `Failed to parse HTML: ${parseResult.error}`);
            }
            
            // Convert to binary
            const binary = this.astToBinary(parseResult.ast, options);
            
            // Apply compression if requested
            let finalBuffer = binary;
            if (options.compression !== false && this.config.compression) {
                finalBuffer = zlib.deflateSync(binary);
            }
            
            // Cache the result
            if (options.cache !== false) {
                this.cache.set(cacheKey, {
                    buffer: finalBuffer,
                    timestamp: Date.now(),
                    size: finalBuffer.length
                });
                
                this.updateCacheOrder(cacheKey);
                this.cleanCache();
                
                this.metrics.cacheMisses++;
            }
            
            const duration = performance.now() - startTime;
            this.metrics.compilations++;
            this.metrics.totalTime += duration;
            
            this.log('info', `[${compileId}] Compiled ${html.length} bytes → ${finalBuffer.length} bytes in ${duration.toFixed(2)}ms`);
            
            return {
                success: true,
                buffer: finalBuffer,
                fromCache: false,
                metrics: {
                    duration,
                    originalSize: html.length,
                    compressedSize: finalBuffer.length,
                    ratio: (html.length / finalBuffer.length).toFixed(2),
                    nodes: parseResult.stats?.nodes || 0,
                    cacheHit: false
                }
            };
            
        } catch (error) {
            this.metrics.errors++;
            const duration = performance.now() - startTime;
            
            this.log('error', `[${compileId}] Compilation failed after ${duration.toFixed(2)}ms:`, error);
            
            return {
                success: false,
                error: error.message,
                errorCode: error.code,
                duration
            };
        }
    }
    
    astToBinary(ast, options) {
        const buffers = [];
        
        // Serialize node recursively
        const serializeNode = (node) => {
            const parts = [];
            
            if (node.type === 'text') {
                // Text node format: [0x00][Length:2][Text...]
                const textBuffer = Buffer.from(node.value || '', 'utf8');
                parts.push(0); // Type 0 = text
                parts.push(...this.writeUInt16(textBuffer.length));
                parts.push(...textBuffer);
                
            } else if (node.type === 'element') {
                // Element node format: [Type:1][AttrCount:1][ChildrenCount:2][Attributes...][Children...]
                const elemCode = MAPPING.ELEM.get(node.tag) || 1; // Default to DIV
                parts.push(elemCode);
                
                // Attributes
                const attrs = Object.entries(node.attributes || {});
                parts.push(attrs.length); // Attribute count
                
                for (const [key, value] of attrs) {
                    const attrCode = MAPPING.ATTR.get(key) || 0;
                    const valueStr = String(value);
                    const valueBuffer = Buffer.from(valueStr, 'utf8');
                    
                    parts.push(attrCode);
                    parts.push(...this.writeUInt16(valueBuffer.length));
                    parts.push(...valueBuffer);
                }
                
                // Children
                const children = node.children || [];
                parts.push(...this.writeUInt16(children.length));
                
                for (const child of children) {
                    parts.push(...serializeNode(child));
                }
            }
            
            return parts;
        };
        
        const data = serializeNode(ast);
        const buffer = Buffer.from(data);
        
        // Add header
        const header = Buffer.alloc(12);
        header.write(MAGIC_BYTES, 0);
        header.writeUInt16LE(parseInt(VERSION.replace(/\./g, '')), 4);
        header.writeUInt32LE(buffer.length, 6);
        header.writeUInt16LE(options.platform === 'mobile' ? 1 : 0, 10);
        
        return Buffer.concat([header, buffer]);
    }
    
    parseBinary(binary) {
        try {
            if (!Buffer.isBuffer(binary)) {
                binary = Buffer.from(binary);
            }
            
            // Validate header
            if (binary.length < 12 || binary.toString('utf8', 0, 4) !== MAGIC_BYTES) {
                throw new DolphinError('INVALID_BUFFER', 'Invalid Dolphin binary format');
            }
            
            const dataLength = binary.readUInt32LE(6);
            const data = binary.slice(12, 12 + dataLength);
            
            // Parse binary back to AST
            let position = 0;
            const parseNode = () => {
                const nodeType = data[position];
                position++;
                
                if (nodeType === 0) {
                    // Text node
                    const textLength = this.readUInt16(data, position);
                    position += 2;
                    
                    const text = data.slice(position, position + textLength).toString('utf8');
                    position += textLength;
                    
                    return {
                        type: 'text',
                        value: text
                    };
                } else {
                    // Element node
                    const tagName = REVERSE_ELEM.get(nodeType) || 'DIV';
                    
                    // Attributes
                    const attrCount = data[position];
                    position++;
                    
                    const attributes = {};
                    for (let i = 0; i < attrCount; i++) {
                        const attrCode = data[position];
                        position++;
                        
                        const attrName = REVERSE_ATTR.get(attrCode) || `attr_${attrCode}`;
                        const valueLength = this.readUInt16(data, position);
                        position += 2;
                        
                        const value = data.slice(position, position + valueLength).toString('utf8');
                        position += valueLength;
                        
                        attributes[attrName] = value;
                    }
                    
                    // Children
                    const childCount = this.readUInt16(data, position);
                    position += 2;
                    
                    const children = [];
                    for (let i = 0; i < childCount; i++) {
                        children.push(parseNode());
                    }
                    
                    return {
                        type: 'element',
                        tag: tagName,
                        attributes,
                        children
                    };
                }
            };
            
            const ast = parseNode();
            
            return {
                success: true,
                ast,
                metrics: {
                    binarySize: binary.length,
                    dataSize: dataLength,
                    parsedNodes: this.countNodes(ast)
                }
            };
            
        } catch (error) {
            return {
                success: false,
                error: error.message,
                errorCode: error.code
            };
        }
    }
    
    writeUInt16(value) {
        const buffer = Buffer.alloc(2);
        buffer.writeUInt16LE(value);
        return Array.from(buffer);
    }
    
    readUInt16(buffer, position) {
        return buffer.readUInt16LE(position);
    }
    
    countNodes(node) {
        if (node.type === 'text') return 1;
        return 1 + (node.children?.reduce((sum, child) => sum + this.countNodes(child), 0) || 0);
    }
    
    generateCacheKey(html, options) {
        const hash = crypto.createHash('md5');
        hash.update(html);
        hash.update(JSON.stringify(options));
        return hash.digest('hex');
    }
    
    updateCacheOrder(key) {
        const index = this.cacheOrder.indexOf(key);
        if (index > -1) {
            this.cacheOrder.splice(index, 1);
        }
        this.cacheOrder.unshift(key);
    }
    
    cleanCache() {
        while (this.cache.size > this.config.maxCacheSize) {
            const oldestKey = this.cacheOrder.pop();
            if (oldestKey) {
                this.cache.delete(oldestKey);
            }
        }
    }
    
    clearCache() {
        this.cache.clear();
        this.cacheOrder = [];
        this.log('info', 'Cleared compiler cache');
    }
    
    getMetrics() {
        return {
            ...this.metrics,
            cacheSize: this.cache.size,
            cacheMaxSize: this.config.maxCacheSize,
            averageTime: this.metrics.compilations > 0 ? 
                (this.metrics.totalTime / this.metrics.compilations).toFixed(2) + 'ms' : 'N/A',
            hitRate: (this.metrics.cacheHits / (this.metrics.cacheHits + this.metrics.cacheMisses) * 100).toFixed(2) + '%'
        };
    }
    
    log(level, ...args) {
        if (this.config.debug || level === 'error') {
            const timestamp = new Date().toISOString();
            console.log(`[${timestamp}] [Compiler ${level.toUpperCase()}]`, ...args);
        }
    }
}

// ==============================================
// 🎯 MAIN DOLPHIN CSS CLASS (PRODUCTION READY)
// ==============================================
class DolphinCSS {
    constructor(userConfig = {}) {
        // Deep merge configuration
        this.config = this.deepMerge({}, DEFAULT_CONFIG, userConfig);
        
        // Initialize components
        this.store = new BinStore(this.config);
        this.compiler = new DolphinCompiler(this.config);
        
        // State management
        this.state = {
            initialized: true,
            platform: this.detectPlatform(),
            language: this.config.language,
            sessionId: crypto.randomBytes(8).toString('hex'),
            startTime: Date.now()
        };
        
        // Event system
        this.events = new Map();
        this.middleware = [];
        
        // Performance monitoring
        this.performance = {
            operations: [],
            errors: []
        };
        
        // Security
        this.security = {
            lastValidation: Date.now(),
            violations: 0
        };
        
        this.log('info', `🚀 DolphinCSS ${VERSION} initialized`);
        this.log('info', `Session: ${this.state.sessionId}, Platform: ${this.state.platform}`);
        
        // Auto-cleanup on exit
        if (typeof process !== 'undefined') {
            process.on('SIGINT', () => this.destroy());
            process.on('SIGTERM', () => this.destroy());
        }
    }
    
    // 🎯 CORE METHODS
    
    compile(html, options = {}) {
        return this.wrapOperation('compile', () => {
            return this.compiler.compile(html, {
                ...options,
                platform: this.state.platform
            });
        });
    }
    
    parse(binary) {
        return this.wrapOperation('parse', () => {
            return this.compiler.parseBinary(binary);
        });
    }
    
    save(key, value, options = {}) {
        return this.wrapOperation('save', () => {
            return this.store.set(key, value, options);
        });
    }
    
    load(key) {
        return this.wrapOperation('load', () => {
            return this.store.get(key);
        });
    }
    
    delete(key) {
        return this.wrapOperation('delete', () => {
            return this.store.delete(key);
        });
    }
    
    // 🔄 HTML TO BINARY AND BACK
    
    htmlToBinary(html, options = {}) {
        const result = this.compile(html, options);
        if (result.success) {
            return result.buffer;
        }
        throw new DolphinError('COMPILE_ERROR', result.error);
    }
    
    binaryToHtml(binary, options = {}) {
        const result = this.parse(binary);
        if (result.success) {
            return this.astToHtml(result.ast, options);
        }
        throw new DolphinError('PARSE_ERROR', result.error);
    }
    
    astToHtml(ast, options = {}) {
        const serialize = (node) => {
            if (node.type === 'text') {
                return this.escapeHtml(node.value || '');
            }
            
            if (node.type === 'element') {
                const tag = node.tag.toLowerCase();
                const attrs = Object.entries(node.attributes || {})
                    .map(([key, value]) => {
                        if (value === true) return key;
                        return `${key.toLowerCase()}="${this.escapeHtml(String(value))}"`;
                    })
                    .join(' ');
                
                const children = (node.children || [])
                    .map(child => serialize(child))
                    .join('');
                
                if (options.selfClose && !children && this.isVoidElement(tag)) {
                    return `<${tag}${attrs ? ' ' + attrs : ''}/>`;
                }
                
                return `<${tag}${attrs ? ' ' + attrs : ''}>${children}</${tag}>`;
            }
            
            return '';
        };
        
        return serialize(ast);
    }
    
    // 📊 MANAGEMENT
    
    stats() {
        return {
            version: VERSION,
            session: this.state.sessionId,
            uptime: Date.now() - this.state.startTime,
            platform: this.state.platform,
            config: this.config,
            store: this.store.getStats(),
            compiler: this.compiler.getMetrics(),
            performance: {
                totalOperations: this.performance.operations.length,
                averageOperationTime: this.calculateAverageTime(),
                errors: this.performance.errors.length
            },
            security: this.security
        };
    }
    
    exportAll() {
        return this.wrapOperation('export', () => {
            return {
                meta: {
                    version: VERSION,
                    exportedAt: new Date().toISOString(),
                    sessionId: this.state.sessionId
                },
                store: this.store.export(),
                config: this.config,
                state: this.state
            };
        });
    }
    
    importAll(data) {
        return this.wrapOperation('import', () => {
            if (!data || !data.store) {
                throw new DolphinError('INVALID_IMPORT', 'Invalid import data');
            }
            
            this.store.import(data.store);
            
            if (data.config) {
                this.config = this.deepMerge(this.config, data.config);
            }
            
            this.log('info', `Imported ${data.store.header?.entries || 0} entries`);
            
            return { success: true, entries: data.store.header?.entries || 0 };
        });
    }
    
    clearAll() {
        return this.wrapOperation('clear', () => {
            this.store.clear();
            this.compiler.clearCache();
            this.performance.operations = [];
            this.performance.errors = [];
            
            this.log('info', 'Cleared all data and cache');
            return { success: true };
        });
    }
    
    // 🎛️ UTILITIES
    
    detectPlatform() {
        if (typeof window !== 'undefined') {
            return /mobile|android|iphone|ipad/i.test(navigator.userAgent) ? 'mobile' : 'web';
        }
        if (typeof process !== 'undefined') {
            return process.env.PLATFORM || 'server';
        }
        return 'unknown';
    }
    
    escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
    
    isVoidElement(tag) {
        const voidTags = new Set([
            'area', 'base', 'br', 'col', 'embed', 'hr', 
            'img', 'input', 'link', 'meta', 'param', 
            'source', 'track', 'wbr'
        ]);
        return voidTags.has(tag.toLowerCase());
    }
    
    calculateAverageTime() {
        if (this.performance.operations.length === 0) return '0ms';
        const total = this.performance.operations.reduce((sum, op) => sum + op.duration, 0);
        return (total / this.performance.operations.length).toFixed(2) + 'ms';
    }
    
    // 🔧 EVENT SYSTEM
    
    on(event, callback) {
        if (!this.events.has(event)) {
            this.events.set(event, []);
        }
        this.events.get(event).push(callback);
        return this;
    }
    
    off(event, callback) {
        if (this.events.has(event)) {
            const callbacks = this.events.get(event);
            const index = callbacks.indexOf(callback);
            if (index > -1) {
                callbacks.splice(index, 1);
            }
        }
        return this;
    }
    
    emit(event, data) {
        if (this.events.has(event)) {
            this.events.get(event).forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    this.log('error', `Event handler error for ${event}:`, error);
                }
            });
        }
        return this;
    }
    
    use(middleware) {
        if (typeof middleware === 'function') {
            this.middleware.push(middleware);
        }
        return this;
    }
    
    // 🛡️ SECURITY & VALIDATION
    
    validateHTML(html) {
        try {
            const result = this.compiler.parser.parse(html);
            return {
                valid: result.success,
                errors: result.errors || [],
                nodes: result.stats?.nodes || 0
            };
        } catch (error) {
            return {
                valid: false,
                errors: [error.message],
                nodes: 0
            };
        }
    }
    
    // ⚙️ INTERNAL HELPERS
    
    wrapOperation(name, operation) {
        const startTime = performance.now();
        const operationId = crypto.randomBytes(4).toString('hex');
        
        this.log('debug', `[${operationId}] Starting ${name}`);
        
        try {
            // Run middleware before
            for (const middleware of this.middleware) {
                const result = middleware('before', { name, operationId });
                if (result === false) {
                    throw new DolphinError('MIDDLEWARE_BLOCKED', 
                        `Operation ${name} blocked by middleware`);
                }
            }
            
            // Execute operation
            const result = operation();
            
            // Run middleware after
            for (const middleware of this.middleware) {
                middleware('after', { name, operationId, result });
            }
            
            const duration = performance.now() - startTime;
            
            // Record performance
            this.performance.operations.push({
                name,
                operationId,
                duration,
                timestamp: Date.now(),
                success: true
            });
            
            this.log('debug', `[${operationId}] ${name} completed in ${duration.toFixed(2)}ms`);
            
            return result;
            
        } catch (error) {
            const duration = performance.now() - startTime;
            
            // Record error
            this.performance.errors.push({
                name,
                operationId,
                duration,
                timestamp: Date.now(),
                error: error.message,
                errorCode: error.code
            });
            
            this.log('error', `[${operationId}] ${name} failed after ${duration.toFixed(2)}ms:`, error);
            
            // Run middleware on error
            for (const middleware of this.middleware) {
                try {
                    middleware('error', { name, operationId, error, duration });
                } catch (e) {
                    this.log('error', 'Middleware error handler failed:', e);
                }
            }
            
            throw error;
        }
    }
    
    deepMerge(target, ...sources) {
        if (!sources.length) return target;
        const source = sources.shift();
        
        if (this.isObject(target) && this.isObject(source)) {
            for (const key in source) {
                if (this.isObject(source[key])) {
                    if (!target[key]) Object.assign(target, { [key]: {} });
                    this.deepMerge(target[key], source[key]);
                } else {
                    Object.assign(target, { [key]: source[key] });
                }
            }
        }
        
        return this.deepMerge(target, ...sources);
    }
    
    isObject(item) {
        return item && typeof item === 'object' && !Array.isArray(item);
    }
    
    log(level, ...args) {
        const levels = ['error', 'warn', 'info', 'debug'];
        const currentLevel = levels.indexOf(this.config.logLevel);
        const messageLevel = levels.indexOf(level);
        
        if (messageLevel <= currentLevel) {
            const timestamp = new Date().toISOString();
            const prefix = `[${timestamp}] [DolphinCSS ${level.toUpperCase()}]`;
            
            if (level === 'error') {
                console.error(prefix, ...args);
            } else if (level === 'warn') {
                console.warn(prefix, ...args);
            } else {
                console.log(prefix, ...args);
            }
        }
    }
    
    // 🧹 CLEANUP
    
    destroy() {
        this.log('info', 'Destroying DolphinCSS instance...');
        
        // Clear all data
        this.clearAll();
        
        // Remove event listeners
        this.events.clear();
        this.middleware = [];
        
        // Clear references
        this.store = null;
        this.compiler = null;
        this.state.initialized = false;
        
        this.log('info', 'DolphinCSS instance destroyed');
    }
}

// ==============================================
// 🏆 EXPORT FOR PRODUCTION USE
// ==============================================

module.exports = {
    // Main class
    DolphinCSS,
    
    // Components
    BinStore,
    DolphinCompiler,
    HTMLParser,
    DolphinError,
    
    // Constants
    MAPPING,
    VERSION,
    DEFAULT_CONFIG,
    
    // Factory function
    create: (config) => new DolphinCSS(config),
    
    // Utility functions
    compileHTML: (html, options = {}) => {
        const instance = new DolphinCSS(options);
        const result = instance.compile(html, options);
        instance.destroy();
        return result;
    },
    
    parseBinary: (binary, options = {}) => {
        const instance = new DolphinCSS(options);
        const result = instance.parse(binary);
        instance.destroy();
        return result;
    },
    
    // Version info
    version: VERSION,
    description: 'Ultra-fast HTML compilation and binary storage system',
    
    // Health check
    health: () => ({
        status: 'OK',
        version: VERSION,
        timestamp: new Date().toISOString()
    })
};

// ==============================================
// 📝 TYPE DEFINITIONS (JSDoc comments)
// ==============================================

/**
 * @typedef {Object} DolphinConfig
 * @property {string} version
 * @property {boolean} debug
 * @property {boolean} hardware
 * @property {boolean} compression
 * @property {boolean} validation
 * @property {number} maxCacheSize
 * @property {number} maxBufferSize
 * @property {'en'|'np'} language
 * @property {'error'|'warn'|'info'|'debug'} logLevel
 * @property {boolean} enableMetrics
 * @property {boolean} autoCompact
 * @property {boolean} encryption
 * @property {string|null} encryptionKey
 */

/**
 * @typedef {Object} CompileResult
 * @property {boolean} success
 * @property {Buffer} [buffer]
 * @property {boolean} [fromCache]
 * @property {Object} [metrics]
 * @property {string} [error]
 * @property {string} [errorCode]
 */

/**
 * @typedef {Object} ParseResult
 * @property {boolean} success
 * @property {Object} [ast]
 * @property {Object} [metrics]
 * @property {string} [error]
 * @property {string} [errorCode]
 */