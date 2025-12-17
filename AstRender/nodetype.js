// ============================================
// 🎯 UNIVERSAL UI AST NODE TYPES
// ============================================

export const UI_NODE_TYPE = {
    VIEW: 'VIEW',        // Container element
    TEXT: 'TEXT',        // Text content
    BUTTON: 'BUTTON',    // Interactive button
    IMAGE: 'IMAGE',      // Image display
    INPUT: 'INPUT',      // Text input
    LIST: 'LIST',        // Scrollable list
    LIST_ITEM: 'LIST_ITEM', // List item
    SCROLL_VIEW: 'SCROLL_VIEW', // Scroll container
    ROOT: 'ROOT'         // Document root
};

// ============================================
// 🎯 UNIVERSAL STYLE PROPERTIES
// ============================================

export const UI_STYLE_PROPERTIES = {
    // Layout
    DISPLAY: 'display',           // 'flex', 'none'
    FLEX_DIRECTION: 'flexDirection', // 'row', 'column'
    JUSTIFY_CONTENT: 'justifyContent', // 'flex-start', 'center', 'space-between'
    ALIGN_ITEMS: 'alignItems',    // 'stretch', 'center', 'flex-start'
    ALIGN_SELF: 'alignSelf',
    
    // Sizing
    WIDTH: 'width',               // number, 'auto', '100%'
    HEIGHT: 'height',             // number, 'auto', '100%'
    MIN_WIDTH: 'minWidth',
    MAX_WIDTH: 'maxWidth',
    MIN_HEIGHT: 'minHeight',
    MAX_HEIGHT: 'maxHeight',
    
    // Positioning
    POSITION: 'position',         // 'relative', 'absolute'
    TOP: 'top',
    LEFT: 'left',
    RIGHT: 'right',
    BOTTOM: 'bottom',
    
    // Spacing
    MARGIN: 'margin',
    MARGIN_TOP: 'marginTop',
    MARGIN_RIGHT: 'marginRight',
    MARGIN_BOTTOM: 'marginBottom',
    MARGIN_LEFT: 'marginLeft',
    PADDING: 'padding',
    PADDING_TOP: 'paddingTop',
    PADDING_RIGHT: 'paddingRight',
    PADDING_BOTTOM: 'paddingBottom',
    PADDING_LEFT: 'paddingLeft',
    
    // Appearance
    BACKGROUND_COLOR: 'backgroundColor',
    COLOR: 'color',
    BORDER_WIDTH: 'borderWidth',
    BORDER_COLOR: 'borderColor',
    BORDER_RADIUS: 'borderRadius',
    OPACITY: 'opacity',
    VISIBILITY: 'visibility',
    
    // Text
    FONT_SIZE: 'fontSize',
    FONT_WEIGHT: 'fontWeight',
    TEXT_ALIGN: 'textAlign',
    LINE_HEIGHT: 'lineHeight',
    
    // Special
    FLEX: 'flex',                 // flex-grow
    FLEX_GROW: 'flexGrow',
    FLEX_SHRINK: 'flexShrink',
    FLEX_BASIS: 'flexBasis',
    OVERFLOW: 'overflow'
};

// ============================================
// 🎯 UNIVERSAL UI AST NODE DEFINITION
// ============================================

/**
 * Universal UI AST Node Interface
 * 
 * Key Principles:
 * 1. NO HTML tags (div, span, etc.)
 * 2. Semantic UI components only
 * 3. Platform-agnostic
 * 4. Complete for layout computation
 */

class UINode {
    constructor(type, props = {}) {
        // Core properties
        this.type = type;                 // UI_NODE_TYPE.*
        this.id = props.id || this.generateId();
        this.key = props.key || null;
        
        // Layout properties (computed later)
        this.layout = {
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            computed: false,
            absolute: props.style?.position === 'absolute'
        };
        
        // Style properties (normalized)
        this.style = this.normalizeStyle(props.style || {});
        
        // Content properties
        this.props = {
            // Common props
            text: props.text || null,           // For TEXT nodes
            source: props.source || null,       // For IMAGE nodes
            placeholder: props.placeholder || null, // For INPUT nodes
            value: props.value || null,         // For INPUT nodes
            
            // Accessibility
            accessibilityLabel: props.accessibilityLabel || null,
            testID: props.testID || null,
            
            // Events (platform-agnostic)
            onPress: props.onPress || null,     // Universal press event
            onChange: props.onChange || null,   // Universal change event
            onFocus: props.onFocus || null,     // Universal focus event
            onBlur: props.onBlur || null,       // Universal blur event
            
            // Data
            data: props.data || {},
            
            // Remove all HTML-specific props
            ...this.filterPlatformProps(props)
        };
        
        // Children
        this.children = [];
        
        // Parent reference (set when adding to parent)
        this.parent = null;
        
        // Metadata
        this.meta = {
            source: {
                tag: props._sourceTag || null,   // Original HTML tag for debugging
                attributes: props._sourceAttrs || null
            },
            depth: 0,
            index: 0
        };
    }
    
    generateId() {
        return `ui_node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    normalizeStyle(style) {
        const normalized = {};
        
        // Convert all values to standardized format
        for (const [key, value] of Object.entries(style)) {
            if (value === undefined || value === null) continue;
            
            // Normalize property names
            const normalizedKey = this.normalizeStyleKey(key);
            
            // Normalize values
            normalized[normalizedKey] = this.normalizeStyleValue(normalizedKey, value);
        }
        
        // Apply defaults based on node type
        return this.applyTypeDefaults(normalized);
    }
    
    normalizeStyleKey(key) {
        // Convert CSS-like keys to camelCase
        const keyMap = {
            'background-color': UI_STYLE_PROPERTIES.BACKGROUND_COLOR,
            'border-color': UI_STYLE_PROPERTIES.BORDER_COLOR,
            'border-width': UI_STYLE_PROPERTIES.BORDER_WIDTH,
            'border-radius': UI_STYLE_PROPERTIES.BORDER_RADIUS,
            'font-size': UI_STYLE_PROPERTIES.FONT_SIZE,
            'font-weight': UI_STYLE_PROPERTIES.FONT_WEIGHT,
            'text-align': UI_STYLE_PROPERTIES.TEXT_ALIGN,
            'line-height': UI_STYLE_PROPERTIES.LINE_HEIGHT,
            'flex-direction': UI_STYLE_PROPERTIES.FLEX_DIRECTION,
            'justify-content': UI_STYLE_PROPERTIES.JUSTIFY_CONTENT,
            'align-items': UI_STYLE_PROPERTIES.ALIGN_ITEMS
        };
        
        return keyMap[key] || key;
    }
    
    normalizeStyleValue(key, value) {
        if (typeof value === 'string') {
            // Parse numbers
            if (value.match(/^\d+$/)) {
                return parseInt(value, 10);
            }
            
            // Parse percentages
            if (value.endsWith('%')) {
                return { value: parseFloat(value), unit: 'percentage' };
            }
            
            // Parse pixels
            if (value.endsWith('px')) {
                return parseFloat(value);
            }
            
            // Color values
            if (value.startsWith('#') || value.startsWith('rgb') || value.startsWith('hsl')) {
                return value;
            }
            
            // Keywords
            return value;
        }
        
        return value;
    }
    
    applyTypeDefaults(style) {
        const defaults = {};
        
        switch (this.type) {
            case UI_NODE_TYPE.VIEW:
                defaults[UI_STYLE_PROPERTIES.DISPLAY] = 'flex';
                defaults[UI_STYLE_PROPERTIES.FLEX_DIRECTION] = 'column';
                break;
                
            case UI_NODE_TYPE.TEXT:
                defaults[UI_STYLE_PROPERTIES.FONT_SIZE] = 16;
                defaults[UI_STYLE_PROPERTIES.COLOR] = '#000000';
                break;
                
            case UI_NODE_TYPE.BUTTON:
                defaults[UI_STYLE_PROPERTIES.PADDING] = 12;
                defaults[UI_STYLE_PROPERTIES.BACKGROUND_COLOR] = '#007AFF';
                defaults[UI_STYLE_PROPERTIES.COLOR] = '#FFFFFF';
                defaults[UI_STYLE_PROPERTIES.BORDER_RADIUS] = 8;
                defaults[UI_STYLE_PROPERTIES.TEXT_ALIGN] = 'center';
                break;
                
            case UI_NODE_TYPE.INPUT:
                defaults[UI_STYLE_PROPERTIES.PADDING] = 8;
                defaults[UI_STYLE_PROPERTIES.BORDER_WIDTH] = 1;
                defaults[UI_STYLE_PROPERTIES.BORDER_COLOR] = '#CCCCCC';
                defaults[UI_STYLE_PROPERTIES.BORDER_RADIUS] = 4;
                break;
        }
        
        return { ...defaults, ...style };
    }
    
    filterPlatformProps(props) {
        // Remove all HTML-specific props
        const filtered = { ...props };
        
        const htmlSpecific = [
            'className',
            'htmlFor',
            'innerHTML',
            'outerHTML',
            'innerText',
            'outerText',
            'textContent',
            'dataset',
            'onclick',
            'onmouseover',
            'onmouseout',
            'onkeydown',
            'onkeyup',
            'onsubmit',
            'onchange',
            'onfocus',
            'onblur'
        ];
        
        htmlSpecific.forEach(prop => {
            delete filtered[prop];
        });
        
        return filtered;
    }
    
    // Tree operations
    addChild(child) {
        if (!(child instanceof UINode)) {
            throw new Error('Child must be a UINode');
        }
        
        child.parent = this;
        child.meta.depth = this.meta.depth + 1;
        child.meta.index = this.children.length;
        
        this.children.push(child);
        return this;
    }
    
    removeChild(child) {
        const index = this.children.indexOf(child);
        if (index > -1) {
            child.parent = null;
            this.children.splice(index, 1);
            // Update indices
            this.children.forEach((child, idx) => {
                child.meta.index = idx;
            });
        }
        return this;
    }
    
    // Serialization
    toJSON() {
        return {
            type: this.type,
            id: this.id,
            layout: this.layout,
            style: this.style,
            props: this.props,
            children: this.children.map(child => child.toJSON()),
            meta: this.meta
        };
    }
    
    // Clone
    clone() {
        const cloned = new UINode(this.type, {
            ...this.props,
            style: { ...this.style }
        });
        
        cloned.layout = { ...this.layout };
        cloned.meta = { ...this.meta };
        cloned.children = this.children.map(child => child.clone());
        
        // Update parent references
        cloned.children.forEach(child => {
            child.parent = cloned;
        });
        
        return cloned;
    }
}

// ============================================
// 🎯 SPECIFIC UI NODE CLASSES
// ============================================

class UIView extends UINode {
    constructor(props = {}) {
        super(UI_NODE_TYPE.VIEW, props);
    }
}

class UIText extends UINode {
    constructor(props = {}) {
        super(UI_NODE_TYPE.TEXT, props);
        
        // Text-specific validation
        if (!props.text && this.children.length === 0) {
            console.warn('UIText node created without text content');
        }
    }
}

class UIButton extends UINode {
    constructor(props = {}) {
        super(UI_NODE_TYPE.BUTTON, props);
        
        // Button-specific defaults
        if (!this.style[UI_STYLE_PROPERTIES.CURSOR]) {
            this.style[UI_STYLE_PROPERTIES.CURSOR] = 'pointer';
        }
    }
}

class UIImage extends UINode {
    constructor(props = {}) {
        super(UI_NODE_TYPE.IMAGE, props);
        
        // Image-specific validation
        if (!props.source) {
            console.warn('UIImage node created without source');
        }
        
        // Image-specific defaults
        if (this.style[UI_STYLE_PROPERTIES.WIDTH] === undefined) {
            this.style[UI_STYLE_PROPERTIES.WIDTH] = 100; // Default width
        }
        
        if (this.style[UI_STYLE_PROPERTIES.HEIGHT] === undefined) {
            this.style[UI_STYLE_PROPERTIES.HEIGHT] = 100; // Default height
        }
    }
}

class UIInput extends UINode {
    constructor(props = {}) {
        super(UI_NODE_TYPE.INPUT, props);
        
        // Input-specific defaults
        if (this.style[UI_STYLE_PROPERTIES.WIDTH] === undefined) {
            this.style[UI_STYLE_PROPERTIES.WIDTH] = 200;
        }
    }
}

// ============================================
// 🎯 AST FACTORY FUNCTIONS
// ============================================

export const UINodeFactory = {
    createView: (props = {}) => new UIView(props),
    createText: (props = {}) => new UIText(props),
    createButton: (props = {}) => new UIButton(props),
    createImage: (props = {}) => new UIImage(props),
    createInput: (props = {}) => new UIInput(props),
    createList: (props = {}) => new UINode(UI_NODE_TYPE.LIST, props),
    createListItem: (props = {}) => new UINode(UI_NODE_TYPE.LIST_ITEM, props),
    createScrollView: (props = {}) => new UINode(UI_NODE_TYPE.SCROLL_VIEW, props),
    createRoot: (props = {}) => new UINode(UI_NODE_TYPE.ROOT, props)
};

export default UINode;