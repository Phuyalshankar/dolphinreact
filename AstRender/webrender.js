// ============================================
// 🎯 WEB DOM RENDERER
// ============================================

export class WebDOMRenderer {
    constructor(containerId = 'app') {
        this.container = document.getElementById(containerId) || document.body;
        this.nodeMap = new Map(); // Maps node IDs to DOM elements
        this.styleSheet = null;
        
        // Create or get style sheet for dynamic styles
        this.createStyleSheet();
    }
    
    createStyleSheet() {
        // Create a style element for dynamic styles
        const style = document.createElement('style');
        document.head.appendChild(style);
        this.styleSheet = style.sheet;
    }
    
    // ============================================
    // 🎯 NODE MANAGEMENT
    // ============================================
    
    createNode(type, id) {
        let element;
        
        switch (type) {
            case UI_NODE_TYPE.VIEW:
            case UI_NODE_TYPE.ROOT:
            case UI_NODE_TYPE.SCROLL_VIEW:
            case UI_NODE_TYPE.LIST:
            case UI_NODE_TYPE.LIST_ITEM:
                element = document.createElement('div');
                break;
                
            case UI_NODE_TYPE.TEXT:
                element = document.createElement('span');
                break;
                
            case UI_NODE_TYPE.BUTTON:
                element = document.createElement('button');
                break;
                
            case UI_NODE_TYPE.IMAGE:
                element = document.createElement('img');
                break;
                
            case UI_NODE_TYPE.INPUT:
                element = document.createElement('input');
                break;
                
            default:
                element = document.createElement('div');
        }
        
        element.setAttribute('data-ui-id', id);
        element.className = `ui-${type.toLowerCase()}`;
        
        this.nodeMap.set(id, element);
        return element;
    }
    
    appendChild(parent, child) {
        if (parent && child) {
            parent.appendChild(child);
        }
    }
    
    removeNode(node) {
        if (node && node.parentNode) {
            node.parentNode.removeChild(node);
        }
        
        // Remove from node map
        const entries = Array.from(this.nodeMap.entries());
        const entry = entries.find(([id, element]) => element === node);
        if (entry) {
            this.nodeMap.delete(entry[0]);
        }
    }
    
    // ============================================
    // 🎯 STYLING
    // ============================================
    
    setStyle(node, style) {
        if (!node || !style) return;
        
        // Convert universal style to CSS
        const cssStyle = this.convertToCSS(style);
        
        // Apply styles directly to element
        Object.assign(node.style, cssStyle);
    }
    
    convertToCSS(style) {
        const css = {};
        
        for (const [key, value] of Object.entries(style)) {
            const cssKey = this.toKebabCase(key);
            
            if (value !== undefined && value !== null) {
                if (typeof value === 'number') {
                    css[cssKey] = `${value}px`;
                } else if (typeof value === 'object' && value.unit === 'percentage') {
                    css[cssKey] = `${value.value}%`;
                } else {
                    css[cssKey] = String(value);
                }
            }
        }
        
        return css;
    }
    
    toKebabCase(str) {
        return str.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    }
    
    // ============================================
    // 🎯 PROPERTIES
    // ============================================
    
    setProps(node, props) {
        if (!node || !props) return;
        
        for (const [key, value] of Object.entries(props)) {
            switch (key) {
                case 'text':
                    if (node.tagName === 'INPUT' || node.tagName === 'BUTTON') {
                        node.value = value;
                    } else {
                        node.textContent = value;
                    }
                    break;
                    
                case 'source':
                    if (node.tagName === 'IMG') {
                        node.src = value;
                    } else if (node.tagName === 'A') {
                        node.href = value;
                    }
                    break;
                    
                case 'placeholder':
                    node.placeholder = value;
                    break;
                    
                case 'value':
                    node.value = value;
                    break;
                    
                case 'accessibilityLabel':
                    node.setAttribute('aria-label', value);
                    break;
                    
                case 'testID':
                    node.setAttribute('data-testid', value);
                    break;
                    
                default:
                    // Set as data attribute
                    node.setAttribute(`data-${key}`, value);
            }
        }
    }
    
    // ============================================
    // 🎯 LAYOUT
    // ============================================
    
    setLayout(node, layout) {
        if (!node || !layout) return;
        
        node.style.position = layout.absolute ? 'absolute' : 'relative';
        node.style.left = `${layout.x}px`;
        node.style.top = `${layout.y}px`;
        node.style.width = `${layout.width}px`;
        node.style.height = `${layout.height}px`;
    }
    
    // ============================================
    // 🎯 EVENTS
    // ============================================
    
    bindEvent(node, eventType, handler) {
        if (!node || !handler) return;
        
        const domEventType = this.mapEventType(eventType);
        
        node.addEventListener(domEventType, handler);
        
        // Store handler for cleanup
        if (!node._dolphinHandlers) {
            node._dolphinHandlers = new Map();
        }
        node._dolphinHandlers.set(eventType, handler);
    }
    
    mapEventType(universalType) {
        const mapping = {
            'press': 'click',
            'change': 'change',
            'focus': 'focus',
            'blur': 'blur',
            'input': 'input'
        };
        
        return mapping[universalType] || universalType;
    }
    
    unbindEvent(node, eventType) {
        if (!node || !node._dolphinHandlers) return;
        
        const handler = node._dolphinHandlers.get(eventType);
        if (handler) {
            const domEventType = this.mapEventType(eventType);
            node.removeEventListener(domEventType, handler);
            node._dolphinHandlers.delete(eventType);
        }
    }
    
    // ============================================
    // 🎯 DRAWING (for Canvas fallback)
    // ============================================
    
    drawRect(args) {
        // For DOM renderer, rectangles are created as divs with background
        const node = this.nodeMap.get(args.id);
        if (node) {
            const style = this.convertToCSS(args.style || {});
            Object.assign(node.style, style);
        }
    }
    
    drawText(args) {
        const node = this.nodeMap.get(args.id);
        if (node) {
            node.textContent = args.text;
            
            const style = this.convertToCSS(args.style || {});
            Object.assign(node.style, style);
        }
    }
    
    drawImage(args) {
        const node = this.nodeMap.get(args.id);
        if (node && node.tagName === 'IMG') {
            node.src = args.source;
            
            const style = this.convertToCSS(args.style || {});
            Object.assign(node.style, style);
        }
    }
    
    drawBorder(args) {
        const node = this.nodeMap.get(args.id);
        if (node) {
            const style = this.convertToCSS(args.style || {});
            Object.assign(node.style, style);
        }
    }
    
    // ============================================
    // 🎯 RENDERING ENTRY POINT
    // ============================================
    
    render(ir) {
        // Clear container
        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }
        
        // Create a root element
        const rootElement = this.createNode(UI_NODE_TYPE.ROOT, 'root');
        this.container.appendChild(rootElement);
        
        // Use interpreter to execute IR
        const interpreter = new UIIRInterpreter(this);
        interpreter.execute(ir);
        
        return rootElement;
    }
    
    // ============================================
    // 🎯 CLEANUP
    // ============================================
    
    dispose() {
        // Remove all nodes
        this.nodeMap.forEach((element, id) => {
            if (element.parentNode) {
                element.parentNode.removeChild(element);
            }
        });
        
        this.nodeMap.clear();
        
        // Remove style sheet
        if (this.styleSheet && this.styleSheet.ownerNode) {
            this.styleSheet.ownerNode.remove();
        }
    }
}