// ============================================
// 🎯 HTML TO UNIVERSAL UI AST TRANSFORMER
// ============================================

export class HTMLToUIASTTransformer {
    constructor(config = {}) {
        this.config = {
            // HTML tag to UI node mapping
            tagMapping: {
                // Structural
                'div': UI_NODE_TYPE.VIEW,
                'section': UI_NODE_TYPE.VIEW,
                'article': UI_NODE_TYPE.VIEW,
                'main': UI_NODE_TYPE.VIEW,
                'header': UI_NODE_TYPE.VIEW,
                'footer': UI_NODE_TYPE.VIEW,
                'nav': UI_NODE_TYPE.VIEW,
                'aside': UI_NODE_TYPE.VIEW,
                
                // Text
                'span': UI_NODE_TYPE.TEXT,
                'p': UI_NODE_TYPE.TEXT,
                'h1': UI_NODE_TYPE.TEXT,
                'h2': UI_NODE_TYPE.TEXT,
                'h3': UI_NODE_TYPE.TEXT,
                'h4': UI_NODE_TYPE.TEXT,
                'h5': UI_NODE_TYPE.TEXT,
                'h6': UI_NODE_TYPE.TEXT,
                'label': UI_NODE_TYPE.TEXT,
                'a': UI_NODE_TYPE.TEXT,  // Links become text with onPress
                
                // Interactive
                'button': UI_NODE_TYPE.BUTTON,
                'input[type="button"]': UI_NODE_TYPE.BUTTON,
                'input[type="submit"]': UI_NODE_TYPE.BUTTON,
                
                // Form elements
                'input': UI_NODE_TYPE.INPUT,
                'input[type="text"]': UI_NODE_TYPE.INPUT,
                'input[type="email"]': UI_NODE_TYPE.INPUT,
                'input[type="password"]': UI_NODE_TYPE.INPUT,
                'input[type="number"]': UI_NODE_TYPE.INPUT,
                'textarea': UI_NODE_TYPE.INPUT,
                'select': UI_NODE_TYPE.INPUT,
                
                // Media
                'img': UI_NODE_TYPE.IMAGE,
                'video': UI_NODE_TYPE.VIEW,  // TODO: Video component
                'audio': UI_NODE_TYPE.VIEW,  // TODO: Audio component
                
                // Lists
                'ul': UI_NODE_TYPE.LIST,
                'ol': UI_NODE_TYPE.LIST,
                'li': UI_NODE_TYPE.LIST_ITEM,
                
                // Scroll
                'body': UI_NODE_TYPE.SCROLL_VIEW,
                
                // Ignore (not rendered)
                'script': null,
                'style': null,
                'meta': null,
                'link': null,
                'title': null
            },
            
            // Attribute mapping
            attrMapping: {
                'class': 'className',
                'for': 'htmlFor',
                'src': 'source',
                'alt': 'accessibilityLabel',
                'title': 'accessibilityLabel',
                'href': 'source',  // For links
                'type': 'inputType',
                'placeholder': 'placeholder',
                'value': 'value',
                'checked': 'checked',
                'disabled': 'disabled',
                'readonly': 'readOnly',
                'required': 'required',
                'min': 'min',
                'max': 'max',
                'step': 'step'
            },
            
            // Event mapping
            eventMapping: {
                'onclick': 'onPress',
                'onclick': 'onPress',
                'onmouseup': 'onPress',
                'onmousedown': 'onPress',
                'ontouchstart': 'onPress',
                'ontouchend': 'onPress',
                'onchange': 'onChange',
                'oninput': 'onChange',
                'onfocus': 'onFocus',
                'onblur': 'onBlur',
                'onsubmit': 'onSubmit'
            },
            
            // CSS property mapping
            cssPropertyMapping: {
                'display': 'display',
                'flex-direction': 'flexDirection',
                'justify-content': 'justifyContent',
                'align-items': 'alignItems',
                'align-self': 'alignSelf',
                'flex': 'flex',
                'flex-grow': 'flexGrow',
                'flex-shrink': 'flexShrink',
                'flex-basis': 'flexBasis',
                'width': 'width',
                'height': 'height',
                'min-width': 'minWidth',
                'max-width': 'maxWidth',
                'min-height': 'minHeight',
                'max-height': 'maxHeight',
                'margin': 'margin',
                'margin-top': 'marginTop',
                'margin-right': 'marginRight',
                'margin-bottom': 'marginBottom',
                'margin-left': 'marginLeft',
                'padding': 'padding',
                'padding-top': 'paddingTop',
                'padding-right': 'paddingRight',
                'padding-bottom': 'paddingBottom',
                'padding-left': 'paddingLeft',
                'position': 'position',
                'top': 'top',
                'right': 'right',
                'bottom': 'bottom',
                'left': 'left',
                'background-color': 'backgroundColor',
                'color': 'color',
                'border': 'border',
                'border-width': 'borderWidth',
                'border-color': 'borderColor',
                'border-radius': 'borderRadius',
                'font-size': 'fontSize',
                'font-weight': 'fontWeight',
                'text-align': 'textAlign',
                'line-height': 'lineHeight',
                'opacity': 'opacity',
                'visibility': 'visibility',
                'overflow': 'overflow',
                'z-index': 'zIndex'
            },
            
            // Default styles for tags
            tagDefaults: {
                'button': {
                    padding: 12,
                    backgroundColor: '#007AFF',
                    color: '#FFFFFF',
                    borderRadius: 8,
                    textAlign: 'center',
                    cursor: 'pointer'
                },
                'input': {
                    padding: 8,
                    borderWidth: 1,
                    borderColor: '#CCCCCC',
                    borderRadius: 4
                },
                'h1': { fontSize: 32, fontWeight: 'bold' },
                'h2': { fontSize: 24, fontWeight: 'bold' },
                'h3': { fontSize: 20, fontWeight: 'bold' },
                'h4': { fontSize: 18, fontWeight: 'bold' },
                'h5': { fontSize: 16, fontWeight: 'bold' },
                'h6': { fontSize: 14, fontWeight: 'bold' },
                'p': { fontSize: 16, lineHeight: 1.5 }
            },
            
            // Whether to preserve original tag info for debugging
            preserveSourceInfo: true,
            
            // Whether to flatten nested text
            flattenText: true,
            
            ...config
        };
    }
    
    // ============================================
    // 🎯 MAIN TRANSFORMATION METHOD
    // ============================================
    
    transform(htmlString) {
        // Step 1: Parse HTML to DOM
        const domAST = this.parseHTMLToDOM(htmlString);
        
        // Step 2: Transform DOM AST to Universal UI AST
        const uiAST = this.transformDOMToUIAST(domAST);
        
        // Step 3: Optimize the AST
        const optimizedAST = this.optimizeAST(uiAST);
        
        return optimizedAST;
    }
    
    parseHTMLToDOM(html) {
        // Use browser's DOM parser for real parsing
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        
        // Convert to simplified DOM AST
        return this.extractDOMAST(doc.body);
    }
    
    extractDOMAST(element) {
        const node = {
            type: 'NODE',
            tag: element.tagName.toLowerCase(),
            attributes: {},
            children: [],
            text: element.nodeType === Node.TEXT_NODE ? element.textContent : null
        };
        
        // Extract attributes
        if (element.attributes) {
            Array.from(element.attributes).forEach(attr => {
                node.attributes[attr.name] = attr.value;
            });
        }
        
        // Extract inline styles
        if (element.style && element.style.cssText) {
            node.attributes.style = this.parseInlineStyles(element.style.cssText);
        }
        
        // Extract children
        if (element.childNodes) {
            Array.from(element.childNodes).forEach(child => {
                if (child.nodeType === Node.ELEMENT_NODE || 
                    (child.nodeType === Node.TEXT_NODE && child.textContent.trim())) {
                    node.children.push(this.extractDOMAST(child));
                }
            });
        }
        
        return node;
    }
    
    parseInlineStyles(styleString) {
        const styles = {};
        const rules = styleString.split(';').filter(rule => rule.trim());
        
        rules.forEach(rule => {
            const [property, value] = rule.split(':').map(part => part.trim());
            if (property && value) {
                const normalizedProp = this.config.cssPropertyMapping[property] || property;
                styles[normalizedProp] = value;
            }
        });
        
        return styles;
    }
    
    transformDOMToUIAST(domNode, parent = null) {
        // Handle text nodes
        if (domNode.text !== null) {
            return this.createTextNode(domNode.text, domNode);
        }
        
        // Get mapped UI node type
        const uiType = this.getUINodeType(domNode.tag, domNode.attributes);
        
        // If mapping returns null, skip this node (but process children)
        if (uiType === null) {
            return this.handleSkippedNode(domNode, parent);
        }
        
        // Create UI node
        const uiNode = this.createUINode(uiType, domNode);
        
        // Process children
        if (domNode.children && domNode.children.length > 0) {
            domNode.children.forEach(childDom => {
                const childUI = this.transformDOMToUIAST(childDom, uiNode);
                if (childUI) {
                    uiNode.addChild(childUI);
                }
            });
        }
        
        return uiNode;
    }
    
    getUINodeType(tag, attributes) {
        // Check for specific input types
        if (tag === 'input') {
            const type = attributes.type || 'text';
            return this.config.tagMapping[`input[type="${type}"]`] || UI_NODE_TYPE.INPUT;
        }
        
        // Default mapping
        return this.config.tagMapping[tag] || UI_NODE_TYPE.VIEW;
    }
    
    createUINode(uiType, domNode) {
        // Extract and transform properties
        const props = this.extractProps(domNode);
        
        // Apply tag-specific defaults
        this.applyTagDefaults(domNode.tag, props);
        
        // Create the UI node
        let uiNode;
        
        switch (uiType) {
            case UI_NODE_TYPE.VIEW:
                uiNode = UINodeFactory.createView(props);
                break;
            case UI_NODE_TYPE.TEXT:
                uiNode = UINodeFactory.createText(props);
                break;
            case UI_NODE_TYPE.BUTTON:
                uiNode = UINodeFactory.createButton(props);
                break;
            case UI_NODE_TYPE.IMAGE:
                uiNode = UINodeFactory.createImage(props);
                break;
            case UI_NODE_TYPE.INPUT:
                uiNode = UINodeFactory.createInput(props);
                break;
            case UI_NODE_TYPE.LIST:
                uiNode = UINodeFactory.createList(props);
                break;
            case UI_NODE_TYPE.LIST_ITEM:
                uiNode = UINodeFactory.createListItem(props);
                break;
            case UI_NODE_TYPE.SCROLL_VIEW:
                uiNode = UINodeFactory.createScrollView(props);
                break;
            default:
                uiNode = UINodeFactory.createView(props);
        }
        
        // Preserve source info if configured
        if (this.config.preserveSourceInfo) {
            uiNode.meta.source = {
                tag: domNode.tag,
                attributes: domNode.attributes
            };
        }
        
        return uiNode;
    }
    
    extractProps(domNode) {
        const props = {
            _sourceTag: domNode.tag,
            _sourceAttrs: domNode.attributes
        };
        
        // Transform attributes
        Object.entries(domNode.attributes).forEach(([attrName, attrValue]) => {
            const mappedName = this.config.attrMapping[attrName] || attrName;
            
            // Special handling for events
            if (attrName.startsWith('on')) {
                const eventName = this.config.eventMapping[attrName] || attrName;
                props[eventName] = this.createEventHandler(attrValue);
            }
            // Special handling for id/class
            else if (attrName === 'id') {
                props.id = attrValue;
                props.testID = attrValue; // For testing
            }
            else if (attrName === 'class') {
                props.className = attrValue;
            }
            // Special handling for links
            else if (attrName === 'href' && domNode.tag === 'a') {
                props.onPress = this.createLinkHandler(attrValue);
                props.source = attrValue;
            }
            // Normal attributes
            else {
                props[mappedName] = attrValue;
            }
        });
        
        // Add style
        if (domNode.attributes.style) {
            props.style = this.normalizeStyles(domNode.attributes.style);
        }
        
        // Extract text content for text nodes
        if (this.shouldExtractText(domNode)) {
            props.text = this.extractTextContent(domNode);
        }
        
        return props;
    }
    
    normalizeStyles(styles) {
        const normalized = {};
        
        Object.entries(styles).forEach(([prop, value]) => {
            const normalizedProp = this.config.cssPropertyMapping[prop] || prop;
            normalized[normalizedProp] = this.normalizeStyleValue(normalizedProp, value);
        });
        
        return normalized;
    }
    
    normalizeStyleValue(prop, value) {
        // Parse numeric values
        if (typeof value === 'string') {
            // Pixels
            if (value.endsWith('px')) {
                return parseFloat(value);
            }
            
            // Percentages
            if (value.endsWith('%')) {
                return { value: parseFloat(value), unit: 'percentage' };
            }
            
            // Numbers
            if (value.match(/^\d+(\.\d+)?$/)) {
                return parseFloat(value);
            }
            
            // Colors
            if (value.startsWith('#') || value.startsWith('rgb') || value.startsWith('hsl')) {
                return value;
            }
            
            // Keywords
            return value;
        }
        
        return value;
    }
    
    applyTagDefaults(tag, props) {
        const defaults = this.config.tagDefaults[tag];
        if (defaults && props.style) {
            props.style = { ...defaults, ...props.style };
        }
    }
    
    createEventHandler(handlerCode) {
        // Convert string handler to function
        return () => {
            // In real implementation, this would compile the handler
            // For now, return a function that logs the action
            console.log(`Event triggered: ${handlerCode}`);
            
            // Special handling for alerts
            if (handlerCode.includes('alert(')) {
                const message = handlerCode.match(/alert\(['"](.*?)['"]\)/);
                if (message) {
                    alert(message[1]);
                }
            }
        };
    }
    
    createLinkHandler(href) {
        return () => {
            console.log(`Link clicked: ${href}`);
            // In real implementation, this would handle navigation
            if (href.startsWith('http')) {
                window.open(href, '_blank');
            }
        };
    }
    
    shouldExtractText(domNode) {
        // Extract text for text-like nodes
        const textTags = ['span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'label'];
        return textTags.includes(domNode.tag) || 
               (domNode.children && domNode.children.length === 1 && 
                domNode.children[0].text !== null);
    }
    
    extractTextContent(domNode) {
        if (domNode.children && domNode.children.length === 1 && domNode.children[0].text !== null) {
            return domNode.children[0].text;
        }
        
        // Fallback to extracting from attributes
        return domNode.attributes.value || 
               domNode.attributes.placeholder || 
               domNode.attributes.alt || 
               '';
    }
    
    handleSkippedNode(domNode, parent) {
        // Process children of skipped nodes and attach to parent
        if (domNode.children && domNode.children.length > 0) {
            const children = [];
            
            domNode.children.forEach(childDom => {
                const childUI = this.transformDOMToUIAST(childDom, parent);
                if (childUI) {
                    children.push(childUI);
                }
            });
            
            // If we have children but no parent, create a fragment
            if (children.length > 0 && !parent) {
                const fragment = UINodeFactory.createView({});
                children.forEach(child => fragment.addChild(child));
                return fragment;
            }
            
            // Return children to be added to parent
            return children.length === 1 ? children[0] : children;
        }
        
        return null;
    }
    
    optimizeAST(uiNode) {
        // Flatten unnecessary nested views
        if (this.config.flattenText) {
            this.flattenTextNodes(uiNode);
        }
        
        // Remove empty nodes
        this.removeEmptyNodes(uiNode);
        
        // Merge sibling text nodes
        this.mergeTextNodes(uiNode);
        
        return uiNode;
    }
    
    flattenTextNodes(node) {
        if (node.type === UI_NODE_TYPE.VIEW && 
            node.children.length === 1 && 
            node.children[0].type === UI_NODE_TYPE.TEXT) {
            
            // Replace view with text
            const textNode = node.children[0];
            textNode.style = { ...node.style, ...textNode.style };
            return textNode;
        }
        
        // Process children
        node.children = node.children.map(child => this.flattenTextNodes(child));
        
        return node;
    }
    
    removeEmptyNodes(node) {
        node.children = node.children
            .filter(child => {
                // Remove empty text nodes
                if (child.type === UI_NODE_TYPE.TEXT && 
                    (!child.props.text || child.props.text.trim() === '')) {
                    return false;
                }
                
                // Remove empty views
                if (child.type === UI_NODE_TYPE.VIEW && child.children.length === 0) {
                    return false;
                }
                
                return true;
            })
            .map(child => this.removeEmptyNodes(child));
        
        return node;
    }
    
    mergeTextNodes(node) {
        const mergedChildren = [];
        let currentTextNode = null;
        
        for (const child of node.children) {
            if (child.type === UI_NODE_TYPE.TEXT) {
                if (currentTextNode) {
                    // Merge with current text node
                    currentTextNode.props.text += ' ' + child.props.text;
                    // Merge styles (child styles override)
                    currentTextNode.style = { ...currentTextNode.style, ...child.style };
                } else {
                    currentTextNode = child.clone();
                    mergedChildren.push(currentTextNode);
                }
            } else {
                if (currentTextNode) {
                    currentTextNode = null;
                }
                mergedChildren.push(this.mergeTextNodes(child));
            }
        }
        
        node.children = mergedChildren;
        return node;
    }
}

// ============================================
// 🎯 TRANSFORMATION EXAMPLE
// ============================================

export function transformExample() {
    const transformer = new HTMLToUIASTTransformer();
    
    const html = `
        <div class="container" style="padding: 20px;">
            <h1>Hello World</h1>
            <p>This is a paragraph with <span style="color: red;">highlighted</span> text.</p>
            <button onclick="alert('Clicked!')">Click Me</button>
            <input type="text" placeholder="Enter text...">
            <img src="image.jpg" alt="An image">
            <a href="https://example.com">Visit Example</a>
        </div>
    `;
    
    const uiAST = transformer.transform(html);
    return uiAST;
}