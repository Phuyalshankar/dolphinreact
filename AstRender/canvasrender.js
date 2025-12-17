// ============================================
// 🎯 CANVAS RENDERER
// ============================================

export class CanvasRenderer {
    constructor(canvasId = 'ui-canvas') {
        this.canvas = document.getElementById(canvasId) || this.createCanvas();
        this.ctx = this.canvas.getContext('2d');
        this.nodeMap = new Map(); // Maps node IDs to draw commands
        this.eventMap = new Map(); // Maps regions to event handlers
        
        // For hit testing
        this.hitRegions = new Map(); // Maps node IDs to bounding boxes
        
        // Animation frame
        this.animationFrame = null;
        this.needsRedraw = false;
        
        // Set up canvas size
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        // Set up event listeners
        this.setupEventListeners();
    }
    
    createCanvas() {
        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        document.body.appendChild(canvas);
        return canvas;
    }
    
    resizeCanvas() {
        const dpr = window.devicePixelRatio || 1;
        const rect = this.canvas.getBoundingClientRect();
        
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        
        this.ctx.scale(dpr, dpr);
        this.needsRedraw = true;
        this.requestRedraw();
    }
    
    setupEventListeners() {
        // Mouse events
        this.canvas.addEventListener('click', (e) => this.handlePointerEvent(e, 'press'));
        this.canvas.addEventListener('mousedown', (e) => this.handlePointerEvent(e, 'pressstart'));
        this.canvas.addEventListener('mouseup', (e) => this.handlePointerEvent(e, 'pressend'));
        
        // Touch events
        this.canvas.addEventListener('touchstart', (e) => this.handleTouchEvent(e, 'pressstart'));
        this.canvas.addEventListener('touchend', (e) => this.handleTouchEvent(e, 'pressend'));
        
        // Focus events
        this.canvas.addEventListener('mousedown', (e) => this.handleFocusEvent(e));
        
        // Input events
        this.canvas.addEventListener('keydown', (e) => this.handleKeyEvent(e, 'keydown'));
        this.canvas.addEventListener('keyup', (e) => this.handleKeyEvent(e, 'keyup'));
    }
    
    // ============================================
    // 🎯 NODE MANAGEMENT
    // ============================================
    
    createNode(type, id) {
        // In canvas renderer, nodes are just data structures
        const node = {
            id,
            type,
            style: {},
            props: {},
            layout: null,
            children: [],
            parent: null,
            commands: [] // Drawing commands for this node
        };
        
        this.nodeMap.set(id, node);
        return node;
    }
    
    appendChild(parent, child) {
        if (parent && child) {
            child.parent = parent;
            parent.children.push(child);
            this.needsRedraw = true;
        }
    }
    
    removeNode(node) {
        if (!node) return;
        
        // Remove from parent
        if (node.parent) {
            const index = node.parent.children.indexOf(node);
            if (index > -1) {
                node.parent.children.splice(index, 1);
            }
        }
        
        // Remove hit region
        this.hitRegions.delete(node.id);
        
        // Remove from node map
        this.nodeMap.delete(node.id);
        
        this.needsRedraw = true;
    }
    
    // ============================================
    // 🎯 STYLING & PROPERTIES
    // ============================================
    
    setStyle(node, style) {
        if (!node || !style) return;
        
        node.style = { ...node.style, ...style };
        this.needsRedraw = true;
    }
    
    setProps(node, props) {
        if (!node || !props) return;
        
        node.props = { ...node.props, ...props };
        this.needsRedraw = true;
    }
    
    setLayout(node, layout) {
        if (!node || !layout) return;
        
        node.layout = { ...layout };
        
        // Update hit region
        this.hitRegions.set(node.id, {
            x: layout.x,
            y: layout.y,
            width: layout.width,
            height: layout.height
        });
        
        this.needsRedraw = true;
    }
    
    // ============================================
    // 🎯 EVENT HANDLING
    // ============================================
    
    bindEvent(node, eventType, handler) {
        if (!node || !handler) return;
        
        const nodeId = node.id;
        
        if (!this.eventMap.has(nodeId)) {
            this.eventMap.set(nodeId, new Map());
        }
        
        this.eventMap.get(nodeId).set(eventType, handler);
    }
    
    handlePointerEvent(event, eventType) {
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        
        this.dispatchEvent(x, y, eventType, event);
    }
    
    handleTouchEvent(event, eventType) {
        event.preventDefault();
        
        const rect = this.canvas.getBoundingClientRect();
        const touch = event.touches[0] || event.changedTouches[0];
        const x = touch.clientX - rect.left;
        const y = touch.clientY - rect.top;
        
        this.dispatchEvent(x, y, eventType, event);
    }
    
    handleFocusEvent(event) {
        // For canvas, focus is simulated via click
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        
        this.dispatchEvent(x, y, 'focus', event);
    }
    
    handleKeyEvent(event, eventType) {
        // Find focused node
        // This is simplified - real implementation would track focus
        console.log('Key event:', eventType, event.key);
    }
    
    dispatchEvent(x, y, eventType, originalEvent) {
        // Find node at coordinates (hit testing)
        const nodeId = this.hitTest(x, y);
        
        if (nodeId) {
            const nodeEvents = this.eventMap.get(nodeId);
            if (nodeEvents && nodeEvents.has(eventType)) {
                const handler = nodeEvents.get(eventType);
                
                // Create synthetic event
                const syntheticEvent = {
                    type: eventType,
                    target: this.nodeMap.get(nodeId),
                    x,
                    y,
                    originalEvent,
                    preventDefault: () => originalEvent.preventDefault(),
                    stopPropagation: () => originalEvent.stopPropagation()
                };
                
                try {
                    handler(syntheticEvent);
                } catch (error) {
                    console.error('Error in event handler:', error);
                }
            }
        }
    }
    
    hitTest(x, y) {
        // Check from top-most (last drawn) to bottom
        const nodes = Array.from(this.hitRegions.entries());
        
        for (let i = nodes.length - 1; i >= 0; i--) {
            const [nodeId, region] = nodes[i];
            
            if (x >= region.x && 
                x <= region.x + region.width &&
                y >= region.y && 
                y <= region.y + region.height) {
                return nodeId;
            }
        }
        
        return null;
    }
    
    // ============================================
    // 🎯 DRAWING COMMANDS
    // ============================================
    
    drawRect(args) {
        const node = this.nodeMap.get(args.id);
        if (!node) return;
        
        node.commands.push({
            type: 'rect',
            args: args
        });
        
        this.needsRedraw = true;
    }
    
    drawText(args) {
        const node = this.nodeMap.get(args.id);
        if (!node) return;
        
        node.commands.push({
            type: 'text',
            args: args
        });
        
        this.needsRedraw = true;
    }
    
    drawImage(args) {
        const node = this.nodeMap.get(args.id);
        if (!node) return;
        
        node.commands.push({
            type: 'image',
            args: args
        });
        
        this.needsRedraw = true;
    }
    
    drawBorder(args) {
        const node = this.nodeMap.get(args.id);
        if (!node) return;
        
        node.commands.push({
            type: 'border',
            args: args
        });
        
        this.needsRedraw = true;
    }
    
    // ============================================
    // 🎯 RENDERING
    // ============================================
    
    requestRedraw() {
        if (!this.needsRedraw || this.animationFrame) {
            return;
        }
        
        this.animationFrame = requestAnimationFrame(() => {
            this.redraw();
            this.animationFrame = null;
        });
    }
    
    redraw() {
        if (!this.needsRedraw) return;
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Render all nodes
        this.renderNodeTree();
        
        this.needsRedraw = false;
    }
    
    renderNodeTree() {
        // Find root nodes (nodes without parent)
        const rootNodes = Array.from(this.nodeMap.values())
            .filter(node => !node.parent);
        
        // Render each root and its children
        rootNodes.forEach(node => this.renderNode(node));
    }
    
    renderNode(node) {
        if (!node.layout) return;
        
        // Save context state
        this.ctx.save();
        
        // Apply transformations
        this.ctx.translate(node.layout.x, node.layout.y);
        
        // Execute drawing commands
        node.commands.forEach(command => {
            this.executeDrawCommand(command);
        });
        
        // Render children
        node.children.forEach(child => this.renderNode(child));
        
        // Restore context state
        this.ctx.restore();
    }
    
    executeDrawCommand(command) {
        const { type, args } = command;
        const { layout, style } = args;
        
        switch (type) {
            case 'rect':
                this.drawRectCommand(layout, style);
                break;
                
            case 'text':
                this.drawTextCommand(args.text, layout, style);
                break;
                
            case 'image':
                this.drawImageCommand(args.source, layout, style);
                break;
                
            case 'border':
                this.drawBorderCommand(layout, style);
                break;
        }
    }
    
    drawRectCommand(layout, style) {
        this.ctx.fillStyle = style.backgroundColor || 'transparent';
        
        if (style.borderRadius) {
            this.drawRoundedRect(0, 0, layout.width, layout.height, style.borderRadius);
            this.ctx.fill();
        } else {
            this.ctx.fillRect(0, 0, layout.width, layout.height);
        }
    }
    
    drawTextCommand(text, layout, style) {
        this.ctx.fillStyle = style.color || '#000000';
        this.ctx.font = this.getFontString(style);
        this.ctx.textAlign = style.textAlign || 'left';
        this.ctx.textBaseline = 'top';
        
        // Handle text wrapping
        const lines = this.wrapText(text, layout.width, style);
        const lineHeight = style.lineHeight || parseInt(style.fontSize || 16) * 1.2;
        
        lines.forEach((line, index) => {
            const y = index * lineHeight;
            this.ctx.fillText(line, 0, y, layout.width);
        });
    }
    
    drawImageCommand(source, layout, style) {
        const image = new Image();
        image.src = source;
        
        image.onload = () => {
            if (style.borderRadius) {
                // Draw rounded image
                this.ctx.save();
                this.drawRoundedRect(0, 0, layout.width, layout.height, style.borderRadius);
                this.ctx.clip();
                this.ctx.drawImage(image, 0, 0, layout.width, layout.height);
                this.ctx.restore();
            } else {
                this.ctx.drawImage(image, 0, 0, layout.width, layout.height);
            }
            
            this.needsRedraw = true;
        };
    }
    
    drawBorderCommand(layout, style) {
        this.ctx.strokeStyle = style.borderColor || '#000000';
        this.ctx.lineWidth = style.borderWidth || 1;
        
        if (style.borderRadius) {
            this.drawRoundedRect(0, 0, layout.width, layout.height, style.borderRadius);
            this.ctx.stroke();
        } else {
            this.ctx.strokeRect(0, 0, layout.width, layout.height);
        }
    }
    
    drawRoundedRect(x, y, width, height, radius) {
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.closePath();
    }
    
    getFontString(style) {
        const fontWeight = style.fontWeight || 'normal';
        const fontSize = style.fontSize || 16;
        const fontFamily = style.fontFamily || 'system-ui, -apple-system, sans-serif';
        
        return `${fontWeight} ${fontSize}px ${fontFamily}`;
    }
    
    wrapText(text, maxWidth, style) {
        const words = text.split(' ');
        const lines = [];
        let currentLine = '';
        
        this.ctx.font = this.getFontString(style);
        
        for (const word of words) {
            const testLine = currentLine ? `${currentLine} ${word}` : word;
            const metrics = this.ctx.measureText(testLine);
            
            if (metrics.width > maxWidth && currentLine) {
                lines.push(currentLine);
                currentLine = word;
            } else {
                currentLine = testLine;
            }
        }
        
        if (currentLine) {
            lines.push(currentLine);
        }
        
        return lines;
    }
    
    // ============================================
    // 🎯 RENDERING ENTRY POINT
    // ============================================
    
    render(ir) {
        // Clear existing content
        this.nodeMap.clear();
        this.hitRegions.clear();
        this.eventMap.clear();
        
        // Use interpreter to execute IR
        const interpreter = new UIIRInterpreter(this);
        interpreter.execute(ir);
        
        // Trigger redraw
        this.requestRedraw();
        
        return this.canvas;
    }
    
    // ============================================
    // 🎯 CLEANUP
    // ============================================
    
    dispose() {
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }
        
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        
        this.nodeMap.clear();
        this.eventMap.clear();
        this.hitRegions.clear();
    }
}