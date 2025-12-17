// ============================================
// 🎯 UNIVERSAL UI IR (Intermediate Representation)
// ============================================

export const IR_OPCODE = {
    // Layout operations
    SET_LAYOUT: 'SET_LAYOUT',
    SET_STYLE: 'SET_STYLE',
    SET_PROP: 'SET_PROP',
    
    // Tree operations
    CREATE_NODE: 'CREATE_NODE',
    APPEND_CHILD: 'APPEND_CHILD',
    REMOVE_NODE: 'REMOVE_NODE',
    UPDATE_NODE: 'UPDATE_NODE',
    
    // Drawing operations
    DRAW_RECT: 'DRAW_RECT',
    DRAW_TEXT: 'DRAW_TEXT',
    DRAW_IMAGE: 'DRAW_IMAGE',
    DRAW_BORDER: 'DRAW_BORDER',
    DRAW_SHADOW: 'DRAW_SHADOW',
    
    // Event operations
    BIND_EVENT: 'BIND_EVENT',
    UNBIND_EVENT: 'UNBIND_EVENT',
    
    // List operations
    CREATE_LIST: 'CREATE_LIST',
    UPDATE_LIST: 'UPDATE_LIST',
    
    // Animation operations
    ANIMATE: 'ANIMATE',
    TRANSITION: 'TRANSITION'
};

export class UIIRBuilder {
    constructor() {
        this.instructions = [];
        this.nodeMap = new Map(); // Maps node IDs to IR references
        this.currentNodeId = 0;
    }
    
    // ============================================
    // 🎯 IR GENERATION FROM UI AST
    // ============================================
    
    generateIR(uiAST) {
        this.instructions = [];
        this.nodeMap.clear();
        this.currentNodeId = 0;
        
        // Generate instructions recursively
        this.generateNodeIR(uiAST);
        
        // Add root instruction
        this.instructions.unshift({
            opcode: IR_OPCODE.CREATE_NODE,
            args: {
                id: 'root',
                type: UI_NODE_TYPE.ROOT,
                depth: 0
            }
        });
        
        return {
            version: '1.0',
            instructions: this.instructions,
            metadata: {
                nodeCount: this.nodeMap.size,
                generatedAt: new Date().toISOString()
            }
        };
    }
    
    generateNodeIR(node, parentId = null) {
        const nodeId = node.id || `node_${this.currentNodeId++}`;
        this.nodeMap.set(nodeId, node);
        
        // Create node instruction
        const createInstruction = {
            opcode: IR_OPCODE.CREATE_NODE,
            args: {
                id: nodeId,
                type: node.type,
                depth: node.meta.depth || 0
            }
        };
        
        this.instructions.push(createInstruction);
        
        // Set style instruction
        if (Object.keys(node.style).length > 0) {
            this.instructions.push({
                opcode: IR_OPCODE.SET_STYLE,
                args: {
                    id: nodeId,
                    style: this.normalizeStyleForIR(node.style)
                }
            });
        }
        
        // Set properties instruction
        const props = this.filterPropsForIR(node.props);
        if (Object.keys(props).length > 0) {
            this.instructions.push({
                opcode: IR_OPCODE.SET_PROP,
                args: {
                    id: nodeId,
                    props: props
                }
            });
        }
        
        // Set layout instruction (if computed)
        if (node.layout && node.layout.computed) {
            this.instructions.push({
                opcode: IR_OPCODE.SET_LAYOUT,
                args: {
                    id: nodeId,
                    layout: node.layout
                }
            });
        }
        
        // Bind events
        this.generateEventIR(node, nodeId);
        
        // Add to parent
        if (parentId) {
            this.instructions.push({
                opcode: IR_OPCODE.APPEND_CHILD,
                args: {
                    parentId: parentId,
                    childId: nodeId
                }
            });
        }
        
        // Generate children
        node.children.forEach(child => {
            this.generateNodeIR(child, nodeId);
        });
        
        // Generate drawing instructions for leaf nodes
        this.generateDrawingIR(node, nodeId);
        
        return nodeId;
    }
    
    normalizeStyleForIR(style) {
        const normalized = {};
        
        // Convert all values to serializable format
        for (const [key, value] of Object.entries(style)) {
            if (value === undefined || value === null) continue;
            
            // Handle special values
            if (typeof value === 'object') {
                if (value.unit === 'percentage') {
                    normalized[key] = `${value.value}%`;
                } else {
                    normalized[key] = value;
                }
            } else if (typeof value === 'number') {
                normalized[key] = value;
            } else if (typeof value === 'string') {
                // Keep string values as-is
                normalized[key] = value;
            } else {
                normalized[key] = String(value);
            }
        }
        
        return normalized;
    }
    
    filterPropsForIR(props) {
        const filtered = {};
        const allowedProps = [
            'text', 'source', 'placeholder', 'value',
            'accessibilityLabel', 'testID', 'data'
        ];
        
        for (const [key, value] of Object.entries(props)) {
            if (allowedProps.includes(key) && value !== undefined && value !== null) {
                filtered[key] = value;
            }
        }
        
        return filtered;
    }
    
    generateEventIR(node, nodeId) {
        const events = [];
        
        // Check for event handlers
        if (node.props.onPress) {
            events.push({
                type: 'press',
                handler: this.serializeHandler(node.props.onPress)
            });
        }
        
        if (node.props.onChange) {
            events.push({
                type: 'change',
                handler: this.serializeHandler(node.props.onChange)
            });
        }
        
        if (node.props.onFocus) {
            events.push({
                type: 'focus',
                handler: this.serializeHandler(node.props.onFocus)
            });
        }
        
        if (node.props.onBlur) {
            events.push({
                type: 'blur',
                handler: this.serializeHandler(node.props.onBlur)
            });
        }
        
        // Add event binding instructions
        events.forEach(event => {
            this.instructions.push({
                opcode: IR_OPCODE.BIND_EVENT,
                args: {
                    id: nodeId,
                    eventType: event.type,
                    handler: event.handler
                }
            });
        });
    }
    
    serializeHandler(handler) {
        if (typeof handler === 'function') {
            // Extract function body if possible
            const funcString = handler.toString();
            return {
                type: 'function',
                source: funcString
            };
        } else if (typeof handler === 'string') {
            return {
                type: 'expression',
                source: handler
            };
        } else {
            return {
                type: 'noop'
            };
        }
    }
    
    generateDrawingIR(node, nodeId) {
        // Only generate drawing instructions for leaf nodes
        if (node.children.length > 0) {
            return;
        }
        
        // Generate draw instructions based on node type
        switch (node.type) {
            case UI_NODE_TYPE.TEXT:
                this.generateTextDrawingIR(node, nodeId);
                break;
                
            case UI_NODE_TYPE.IMAGE:
                this.generateImageDrawingIR(node, nodeId);
                break;
                
            case UI_NODE_TYPE.VIEW:
            case UI_NODE_TYPE.BUTTON:
                this.generateViewDrawingIR(node, nodeId);
                break;
        }
    }
    
    generateTextDrawingIR(node, nodeId) {
        if (!node.props.text || !node.layout) return;
        
        this.instructions.push({
            opcode: IR_OPCODE.DRAW_TEXT,
            args: {
                id: nodeId,
                text: node.props.text,
                layout: node.layout,
                style: {
                    color: node.style[UI_STYLE_PROPERTIES.COLOR] || '#000000',
                    fontSize: node.style[UI_STYLE_PROPERTIES.FONT_SIZE] || 16,
                    fontWeight: node.style[UI_STYLE_PROPERTIES.FONT_WEIGHT] || 'normal',
                    textAlign: node.style[UI_STYLE_PROPERTIES.TEXT_ALIGN] || 'left',
                    lineHeight: node.style[UI_STYLE_PROPERTIES.LINE_HEIGHT] || 1.2
                }
            }
        });
    }
    
    generateImageDrawingIR(node, nodeId) {
        if (!node.props.source || !node.layout) return;
        
        this.instructions.push({
            opcode: IR_OPCODE.DRAW_IMAGE,
            args: {
                id: nodeId,
                source: node.props.source,
                layout: node.layout,
                style: {
                    borderRadius: node.style[UI_STYLE_PROPERTIES.BORDER_RADIUS] || 0
                }
            }
        });
    }
    
    generateViewDrawingIR(node, nodeId) {
        if (!node.layout) return;
        
        // Draw background
        const backgroundColor = node.style[UI_STYLE_PROPERTIES.BACKGROUND_COLOR];
        if (backgroundColor) {
            this.instructions.push({
                opcode: IR_OPCODE.DRAW_RECT,
                args: {
                    id: nodeId,
                    layout: node.layout,
                    style: {
                        backgroundColor: backgroundColor,
                        borderRadius: node.style[UI_STYLE_PROPERTIES.BORDER_RADIUS] || 0
                    }
                }
            });
        }
        
        // Draw border
        const borderWidth = node.style[UI_STYLE_PROPERTIES.BORDER_WIDTH];
        const borderColor = node.style[UI_STYLE_PROPERTIES.BORDER_COLOR];
        
        if (borderWidth && borderColor) {
            this.instructions.push({
                opcode: IR_OPCODE.DRAW_BORDER,
                args: {
                    id: nodeId,
                    layout: node.layout,
                    style: {
                        borderWidth: borderWidth,
                        borderColor: borderColor,
                        borderRadius: node.style[UI_STYLE_PROPERTIES.BORDER_RADIUS] || 0
                    }
                }
            });
        }
        
        // For buttons, also draw text if present
        if (node.type === UI_NODE_TYPE.BUTTON && node.props.text) {
            this.generateTextDrawingIR(node, nodeId);
        }
    }
    
    // ============================================
    // 🎯 IR OPTIMIZATION
    // ============================================
    
    optimizeIR(ir) {
        const optimized = this.mergeInstructions(ir);
        return this.removeRedundantInstructions(optimized);
    }
    
    mergeInstructions(ir) {
        const merged = [];
        const nodeInstructions = new Map();
        
        for (const instruction of ir.instructions) {
            const nodeId = instruction.args?.id;
            
            if (nodeId && (instruction.opcode === IR_OPCODE.SET_STYLE || 
                          instruction.opcode === IR_OPCODE.SET_PROP || 
                          instruction.opcode === IR_OPCODE.SET_LAYOUT)) {
                
                if (!nodeInstructions.has(nodeId)) {
                    nodeInstructions.set(nodeId, {
                        style: {},
                        props: {},
                        layout: null
                    });
                }
                
                const nodeData = nodeInstructions.get(nodeId);
                
                switch (instruction.opcode) {
                    case IR_OPCODE.SET_STYLE:
                        Object.assign(nodeData.style, instruction.args.style);
                        break;
                    case IR_OPCODE.SET_PROP:
                        Object.assign(nodeData.props, instruction.args.props);
                        break;
                    case IR_OPCODE.SET_LAYOUT:
                        nodeData.layout = instruction.args.layout;
                        break;
                }
            } else {
                merged.push(instruction);
            }
        }
        
        // Add merged instructions
        nodeInstructions.forEach((data, nodeId) => {
            if (Object.keys(data.style).length > 0) {
                merged.push({
                    opcode: IR_OPCODE.SET_STYLE,
                    args: { id: nodeId, style: data.style }
                });
            }
            
            if (Object.keys(data.props).length > 0) {
                merged.push({
                    opcode: IR_OPCODE.SET_PROP,
                    args: { id: nodeId, props: data.props }
                });
            }
            
            if (data.layout) {
                merged.push({
                    opcode: IR_OPCODE.SET_LAYOUT,
                    args: { id: nodeId, layout: data.layout }
                });
            }
        });
        
        return { ...ir, instructions: merged };
    }
    
    removeRedundantInstructions(ir) {
        const kept = [];
        const removedNodes = new Set();
        
        for (let i = 0; i < ir.instructions.length; i++) {
            const instruction = ir.instructions[i];
            
            // Skip instructions for removed nodes
            if (instruction.args?.id && removedNodes.has(instruction.args.id)) {
                continue;
            }
            
            // Check for remove node instruction
            if (instruction.opcode === IR_OPCODE.REMOVE_NODE) {
                removedNodes.add(instruction.args.id);
                kept.push(instruction);
                continue;
            }
            
            // Keep all other instructions
            kept.push(instruction);
        }
        
        return { ...ir, instructions: kept };
    }
    
    // ============================================
    // 🎯 IR SERIALIZATION
    // ============================================
    
    serializeIR(ir) {
        return {
            format: 'dolphin-ui-ir',
            version: '1.0',
            data: this.compressInstructions(ir.instructions)
        };
    }
    
    compressInstructions(instructions) {
        // Simple compression: remove whitespace and use short keys
        return instructions.map(instr => {
            const compressed = {
                op: instr.opcode,
                a: instr.args
            };
            
            // Remove undefined values
            Object.keys(compressed).forEach(key => {
                if (compressed[key] === undefined) {
                    delete compressed[key];
                }
            });
            
            return compressed;
        });
    }
    
    deserializeIR(serialized) {
        const instructions = serialized.data.map(compressed => ({
            opcode: compressed.op,
            args: compressed.a
        }));
        
        return {
            version: serialized.version,
            instructions: instructions
        };
    }
}

// ============================================
// 🎯 IR INTERPRETER
// ============================================

export class UIIRInterpreter {
    constructor(platformRenderer) {
        this.renderer = platformRenderer;
        this.nodes = new Map();
        this.eventHandlers = new Map();
    }
    
    execute(ir) {
        if (!this.renderer) {
            throw new Error('Platform renderer is required');
        }
        
        // Execute instructions in order
        for (const instruction of ir.instructions) {
            this.executeInstruction(instruction);
        }
    }
    
    executeInstruction(instruction) {
        const opcode = instruction.opcode;
        const args = instruction.args || {};
        
        switch (opcode) {
            case IR_OPCODE.CREATE_NODE:
                this.executeCreateNode(args);
                break;
                
            case IR_OPCODE.APPEND_CHILD:
                this.executeAppendChild(args);
                break;
                
            case IR_OPCODE.SET_STYLE:
                this.executeSetStyle(args);
                break;
                
            case IR_OPCODE.SET_PROP:
                this.executeSetProp(args);
                break;
                
            case IR_OPCODE.SET_LAYOUT:
                this.executeSetLayout(args);
                break;
                
            case IR_OPCODE.BIND_EVENT:
                this.executeBindEvent(args);
                break;
                
            case IR_OPCODE.DRAW_RECT:
                this.executeDrawRect(args);
                break;
                
            case IR_OPCODE.DRAW_TEXT:
                this.executeDrawText(args);
                break;
                
            case IR_OPCODE.DRAW_IMAGE:
                this.executeDrawImage(args);
                break;
                
            case IR_OPCODE.DRAW_BORDER:
                this.executeDrawBorder(args);
                break;
                
            case IR_OPCODE.REMOVE_NODE:
                this.executeRemoveNode(args);
                break;
                
            default:
                console.warn(`Unknown opcode: ${opcode}`);
        }
    }
    
    executeCreateNode(args) {
        const node = this.renderer.createNode(args.type, args.id);
        this.nodes.set(args.id, node);
    }
    
    executeAppendChild(args) {
        const parent = this.nodes.get(args.parentId);
        const child = this.nodes.get(args.childId);
        
        if (parent && child) {
            this.renderer.appendChild(parent, child);
        }
    }
    
    executeSetStyle(args) {
        const node = this.nodes.get(args.id);
        if (node) {
            this.renderer.setStyle(node, args.style);
        }
    }
    
    executeSetProp(args) {
        const node = this.nodes.get(args.id);
        if (node) {
            this.renderer.setProps(node, args.props);
        }
    }
    
    executeSetLayout(args) {
        const node = this.nodes.get(args.id);
        if (node && args.layout) {
            this.renderer.setLayout(node, args.layout);
        }
    }
    
    executeBindEvent(args) {
        const node = this.nodes.get(args.id);
        if (node && args.handler) {
            const handler = this.createEventHandler(args.handler);
            this.renderer.bindEvent(node, args.eventType, handler);
            
            // Store for cleanup
            if (!this.eventHandlers.has(args.id)) {
                this.eventHandlers.set(args.id, []);
            }
            this.eventHandlers.get(args.id).push({
                type: args.eventType,
                handler: handler
            });
        }
    }
    
    createEventHandler(handlerData) {
        if (handlerData.type === 'function') {
            // Note: This is a security risk in production!
            // In real implementation, use a sandboxed VM
            try {
                return eval(`(${handlerData.source})`);
            } catch (e) {
                console.error('Failed to create event handler:', e);
                return () => {};
            }
        } else if (handlerData.type === 'expression') {
            return () => {
                try {
                    eval(handlerData.source);
                } catch (e) {
                    console.error('Failed to execute expression:', e);
                }
            };
        }
        
        return () => {};
    }
    
    executeDrawRect(args) {
        this.renderer.drawRect(args);
    }
    
    executeDrawText(args) {
        this.renderer.drawText(args);
    }
    
    executeDrawImage(args) {
        this.renderer.drawImage(args);
    }
    
    executeDrawBorder(args) {
        this.renderer.drawBorder(args);
    }
    
    executeRemoveNode(args) {
        const node = this.nodes.get(args.id);
        if (node) {
            // Clean up event handlers
            if (this.eventHandlers.has(args.id)) {
                this.eventHandlers.delete(args.id);
            }
            
            this.renderer.removeNode(node);
            this.nodes.delete(args.id);
        }
    }
    
    // Clean up all resources
    dispose() {
        this.nodes.forEach(node => {
            this.renderer.removeNode(node);
        });
        
        this.nodes.clear();
        this.eventHandlers.clear();
    }
}