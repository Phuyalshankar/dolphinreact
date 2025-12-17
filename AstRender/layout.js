// ============================================
// 🎯 FLEXBOX LAYOUT ENGINE
// ============================================

export class LayoutEngine {
    constructor(config = {}) {
        this.config = {
            // Default viewport dimensions
            viewportWidth: 375,  // iPhone width
            viewportHeight: 667, // iPhone height
            
            // Layout direction
            defaultDirection: 'ltr', // 'ltr' or 'rtl'
            
            // Rounding precision
            roundingPrecision: 1, // Round to 1 decimal
            
            // Measurement unit
            unit: 'dp', // density-independent pixels
            
            // Performance settings
            cacheLayouts: true,
            incrementalLayout: true,
            
            ...config
        };
        
        // Cache for layout calculations
        this.layoutCache = new Map();
        
        // Dirty nodes that need re-layout
        this.dirtyNodes = new Set();
        
        // Measurement hooks (for custom measurements)
        this.measureHooks = new Map();
    }
    
    // ============================================
    // 🎯 PUBLIC API
    // ============================================
    
    /**
     * Calculate layout for an entire UI tree
     */
    calculateLayout(rootNode, constraints = {}) {
        if (!rootNode) {
            throw new Error('Root node is required');
        }
        
        // Reset layout cache if not using incremental
        if (!this.config.incrementalLayout) {
            this.layoutCache.clear();
        }
        
        // Clear dirty nodes
        this.dirtyNodes.clear();
        
        // Set viewport constraints
        const viewportConstraints = {
            width: constraints.width || this.config.viewportWidth,
            height: constraints.height || this.config.viewportHeight,
            x: constraints.x || 0,
            y: constraints.y || 0
        };
        
        // Start layout calculation
        this.measureNode(rootNode, viewportConstraints);
        
        // Return the layout
        return {
            width: rootNode.layout.width,
            height: rootNode.layout.height,
            nodes: this.collectLayouts(rootNode)
        };
    }
    
    /**
     * Mark a node as dirty (needs re-layout)
     */
    markDirty(node) {
        this.dirtyNodes.add(node);
        
        // Mark all ancestors as dirty too
        let parent = node.parent;
        while (parent) {
            this.dirtyNodes.add(parent);
            parent = parent.parent;
        }
    }
    
    /**
     * Perform incremental layout on dirty nodes
     */
    incrementalLayout(rootNode) {
        if (this.dirtyNodes.size === 0) {
            return;
        }
        
        // Sort nodes by depth (deepest first)
        const sortedNodes = Array.from(this.dirtyNodes)
            .sort((a, b) => b.meta.depth - a.meta.depth);
        
        // Recalculate layout for each dirty node
        sortedNodes.forEach(node => {
            if (node.parent) {
                const parentLayout = node.parent.layout;
                this.measureNode(node, {
                    width: parentLayout.width,
                    height: parentLayout.height,
                    x: parentLayout.x,
                    y: parentLayout.y
                });
            } else {
                this.measureNode(node, {
                    width: this.config.viewportWidth,
                    height: this.config.viewportHeight,
                    x: 0,
                    y: 0
                });
            }
        });
        
        // Clear dirty nodes
        this.dirtyNodes.clear();
    }
    
    /**
     * Register a custom measurement hook
     */
    registerMeasureHook(nodeType, hook) {
        this.measureHooks.set(nodeType, hook);
    }
    
    // ============================================
    // 🎯 CORE LAYOUT ALGORITHMS
    // ============================================
    
    measureNode(node, constraints) {
        // Check cache
        const cacheKey = this.getCacheKey(node, constraints);
        if (this.config.cacheLayouts && this.layoutCache.has(cacheKey)) {
            const cached = this.layoutCache.get(cacheKey);
            node.layout = { ...cached };
            return;
        }
        
        // Use custom measurement hook if available
        const hook = this.measureHooks.get(node.type);
        if (hook) {
            const layout = hook(node, constraints, this);
            if (layout) {
                node.layout = layout;
                this.layoutCache.set(cacheKey, { ...layout });
                return;
            }
        }
        
        // Default measurement based on node type
        switch (node.type) {
            case UI_NODE_TYPE.TEXT:
                this.measureTextNode(node, constraints);
                break;
                
            case UI_NODE_TYPE.IMAGE:
                this.measureImageNode(node, constraints);
                break;
                
            case UI_NODE_TYPE.INPUT:
                this.measureInputNode(node, constraints);
                break;
                
            default:
                this.measureContainerNode(node, constraints);
                break;
        }
        
        // Apply rounding
        this.roundLayout(node.layout);
        
        // Cache the result
        this.layoutCache.set(cacheKey, { ...node.layout });
    }
    
    measureContainerNode(node, constraints) {
        const style = node.style;
        const parentConstraints = constraints;
        
        // Step 1: Determine available space
        const availableSpace = this.calculateAvailableSpace(node, parentConstraints);
        
        // Step 2: Measure children
        const childrenLayouts = this.measureChildren(node, availableSpace);
        
        // Step 3: Calculate node's own dimensions
        const nodeDimensions = this.calculateNodeDimensions(node, childrenLayouts, availableSpace);
        
        // Step 4: Position children
        this.positionChildren(node, childrenLayouts, nodeDimensions);
        
        // Step 5: Apply padding and margins
        this.applySpacing(node, nodeDimensions);
        
        // Step 6: Set final layout
        node.layout = {
            x: nodeDimensions.x,
            y: nodeDimensions.y,
            width: nodeDimensions.width,
            height: nodeDimensions.height,
            computed: true,
            absolute: style[UI_STYLE_PROPERTIES.POSITION] === 'absolute'
        };
    }
    
    calculateAvailableSpace(node, parentConstraints) {
        const style = node.style;
        
        // Start with parent constraints
        let availableWidth = parentConstraints.width;
        let availableHeight = parentConstraints.height;
        
        // Subtract parent's padding
        const parentPadding = this.getPadding(node.parent);
        availableWidth -= parentPadding.horizontal;
        availableHeight -= parentPadding.vertical;
        
        // Apply node's own constraints
        if (style[UI_STYLE_PROPERTIES.WIDTH] !== undefined) {
            const width = this.resolveDimension(style[UI_STYLE_PROPERTIES.WIDTH], availableWidth);
            if (width !== 'auto') {
                availableWidth = Math.min(availableWidth, width);
            }
        }
        
        if (style[UI_STYLE_PROPERTIES.HEIGHT] !== undefined) {
            const height = this.resolveDimension(style[UI_STYLE_PROPERTIES.HEIGHT], availableHeight);
            if (height !== 'auto') {
                availableHeight = Math.min(availableHeight, height);
            }
        }
        
        // Apply min/max constraints
        if (style[UI_STYLE_PROPERTIES.MIN_WIDTH] !== undefined) {
            const minWidth = this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_WIDTH], availableWidth);
            availableWidth = Math.max(availableWidth, minWidth);
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_WIDTH] !== undefined) {
            const maxWidth = this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_WIDTH], availableWidth);
            availableWidth = Math.min(availableWidth, maxWidth);
        }
        
        if (style[UI_STYLE_PROPERTIES.MIN_HEIGHT] !== undefined) {
            const minHeight = this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_HEIGHT], availableHeight);
            availableHeight = Math.max(availableHeight, minHeight);
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_HEIGHT] !== undefined) {
            const maxHeight = this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_HEIGHT], availableHeight);
            availableHeight = Math.min(availableHeight, maxHeight);
        }
        
        return {
            width: Math.max(0, availableWidth),
            height: Math.max(0, availableHeight)
        };
    }
    
    measureChildren(node, availableSpace) {
        const style = node.style;
        const flexDirection = style[UI_STYLE_PROPERTIES.FLEX_DIRECTION] || 'column';
        const isColumn = flexDirection === 'column';
        
        const children = node.children.filter(child => 
            child.style[UI_STYLE_PROPERTIES.DISPLAY] !== 'none'
        );
        
        const layouts = [];
        let remainingSpace = isColumn ? availableSpace.height : availableSpace.width;
        
        // First pass: measure non-flexible children
        for (const child of children) {
            const childStyle = child.style;
            const childConstraints = {
                width: availableSpace.width,
                height: availableSpace.height
            };
            
            // Check if child has absolute position
            if (childStyle[UI_STYLE_PROPERTIES.POSITION] === 'absolute') {
                // Absolute positioned children don't affect layout
                continue;
            }
            
            // Check if child is flexible
            const flex = childStyle[UI_STYLE_PROPERTIES.FLEX] || 
                        childStyle[UI_STYLE_PROPERTIES.FLEX_GROW] || 0;
            
            if (flex === 0) {
                // Measure non-flexible child
                this.measureNode(child, childConstraints);
                
                const childSize = isColumn ? child.layout.height : child.layout.width;
                remainingSpace -= childSize;
                
                layouts.push({
                    node: child,
                    measured: true,
                    flex: 0
                });
            } else {
                layouts.push({
                    node: child,
                    measured: false,
                    flex: flex
                });
            }
        }
        
        // Second pass: distribute remaining space to flexible children
        const totalFlex = layouts.reduce((sum, layout) => sum + layout.flex, 0);
        
        if (totalFlex > 0 && remainingSpace > 0) {
            const flexUnit = remainingSpace / totalFlex;
            
            for (const layout of layouts) {
                if (layout.flex > 0) {
                    const childSpace = layout.flex * flexUnit;
                    const childConstraints = isColumn ? 
                        { width: availableSpace.width, height: childSpace } :
                        { width: childSpace, height: availableSpace.height };
                    
                    this.measureNode(layout.node, childConstraints);
                    layout.measured = true;
                }
            }
        }
        
        return layouts.filter(layout => layout.measured);
    }
    
    calculateNodeDimensions(node, childrenLayouts, availableSpace) {
        const style = node.style;
        const flexDirection = style[UI_STYLE_PROPERTIES.FLEX_DIRECTION] || 'column';
        const isColumn = flexDirection === 'column';
        
        let contentWidth = 0;
        let contentHeight = 0;
        
        if (childrenLayouts.length === 0) {
            // Empty container
            contentWidth = this.resolveDimension(style[UI_STYLE_PROPERTIES.WIDTH] || 0, availableSpace.width);
            contentHeight = this.resolveDimension(style[UI_STYLE_PROPERTIES.HEIGHT] || 0, availableSpace.height);
        } else {
            // Calculate content size based on children
            for (const layout of childrenLayouts) {
                const child = layout.node;
                
                if (child.style[UI_STYLE_PROPERTIES.POSITION] !== 'absolute') {
                    if (isColumn) {
                        contentHeight += child.layout.height;
                        contentWidth = Math.max(contentWidth, child.layout.width);
                    } else {
                        contentWidth += child.layout.width;
                        contentHeight = Math.max(contentHeight, child.layout.height);
                    }
                }
            }
        }
        
        // Apply node's own dimensions
        let finalWidth = contentWidth;
        let finalHeight = contentHeight;
        
        if (style[UI_STYLE_PROPERTIES.WIDTH] !== undefined) {
            finalWidth = this.resolveDimension(style[UI_STYLE_PROPERTIES.WIDTH], availableSpace.width);
        }
        
        if (style[UI_STYLE_PROPERTIES.HEIGHT] !== undefined) {
            finalHeight = this.resolveDimension(style[UI_STYLE_PROPERTIES.HEIGHT], availableSpace.height);
        }
        
        // Ensure dimensions are not negative
        finalWidth = Math.max(0, finalWidth);
        finalHeight = Math.max(0, finalHeight);
        
        // Apply min/max constraints
        if (style[UI_STYLE_PROPERTIES.MIN_WIDTH] !== undefined) {
            finalWidth = Math.max(finalWidth, this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_WIDTH], availableSpace.width));
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_WIDTH] !== undefined) {
            finalWidth = Math.min(finalWidth, this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_WIDTH], availableSpace.width));
        }
        
        if (style[UI_STYLE_PROPERTIES.MIN_HEIGHT] !== undefined) {
            finalHeight = Math.max(finalHeight, this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_HEIGHT], availableSpace.height));
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_HEIGHT] !== undefined) {
            finalHeight = Math.min(finalHeight, this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_HEIGHT], availableSpace.height));
        }
        
        // Calculate position
        let x = 0;
        let y = 0;
        
        if (node.parent) {
            x = node.parent.layout.x;
            y = node.parent.layout.y;
            
            // Apply parent's padding
            const parentPadding = this.getPadding(node.parent);
            x += parentPadding.left;
            y += parentPadding.top;
        }
        
        // Apply absolute positioning if needed
        if (style[UI_STYLE_PROPERTIES.POSITION] === 'absolute') {
            if (style[UI_STYLE_PROPERTIES.LEFT] !== undefined) {
                x = this.resolveDimension(style[UI_STYLE_PROPERTIES.LEFT], availableSpace.width);
            }
            
            if (style[UI_STYLE_PROPERTIES.TOP] !== undefined) {
                y = this.resolveDimension(style[UI_STYLE_PROPERTIES.TOP], availableSpace.height);
            }
            
            if (style[UI_STYLE_PROPERTIES.RIGHT] !== undefined) {
                x = availableSpace.width - finalWidth - this.resolveDimension(style[UI_STYLE_PROPERTIES.RIGHT], availableSpace.width);
            }
            
            if (style[UI_STYLE_PROPERTIES.BOTTOM] !== undefined) {
                y = availableSpace.height - finalHeight - this.resolveDimension(style[UI_STYLE_PROPERTIES.BOTTOM], availableSpace.height);
            }
        }
        
        return {
            x: x,
            y: y,
            width: finalWidth,
            height: finalHeight,
            contentWidth: contentWidth,
            contentHeight: contentHeight
        };
    }
    
    positionChildren(node, childrenLayouts, nodeDimensions) {
        const style = node.style;
        const flexDirection = style[UI_STYLE_PROPERTIES.FLEX_DIRECTION] || 'column';
        const justifyContent = style[UI_STYLE_PROPERTIES.JUSTIFY_CONTENT] || 'flex-start';
        const alignItems = style[UI_STYLE_PROPERTIES.ALIGN_ITEMS] || 'stretch';
        
        const isColumn = flexDirection === 'column';
        const parentX = nodeDimensions.x;
        const parentY = nodeDimensions.y;
        const parentWidth = nodeDimensions.width;
        const parentHeight = nodeDimensions.height;
        const contentWidth = nodeDimensions.contentWidth;
        const contentHeight = nodeDimensions.contentHeight;
        
        // Filter out absolute positioned children
        const layoutChildren = childrenLayouts.filter(layout => 
            layout.node.style[UI_STYLE_PROPERTIES.POSITION] !== 'absolute'
        );
        
        // Calculate main axis positioning
        let mainAxisOffset = 0;
        let mainAxisSpace = 0;
        
        if (isColumn) {
            mainAxisSpace = parentHeight - contentHeight;
        } else {
            mainAxisSpace = parentWidth - contentWidth;
        }
        
        switch (justifyContent) {
            case 'flex-start':
                mainAxisOffset = 0;
                break;
            case 'center':
                mainAxisOffset = mainAxisSpace / 2;
                break;
            case 'flex-end':
                mainAxisOffset = mainAxisSpace;
                break;
            case 'space-between':
                if (layoutChildren.length > 1) {
                    mainAxisOffset = 0;
                    mainAxisSpace = mainAxisSpace / (layoutChildren.length - 1);
                }
                break;
            case 'space-around':
                if (layoutChildren.length > 0) {
                    mainAxisOffset = mainAxisSpace / layoutChildren.length;
                    mainAxisSpace = mainAxisOffset;
                }
                break;
            case 'space-evenly':
                if (layoutChildren.length > 0) {
                    mainAxisOffset = mainAxisSpace / (layoutChildren.length + 1);
                    mainAxisSpace = mainAxisOffset;
                }
                break;
        }
        
        // Position each child
        for (let i = 0; i < layoutChildren.length; i++) {
            const child = layoutChildren[i].node;
            const childStyle = child.style;
            
            // Calculate main axis position
            if (isColumn) {
                child.layout.y = parentY + mainAxisOffset;
                mainAxisOffset += child.layout.height + (justifyContent.startsWith('space-') ? mainAxisSpace : 0);
            } else {
                child.layout.x = parentX + mainAxisOffset;
                mainAxisOffset += child.layout.width + (justifyContent.startsWith('space-') ? mainAxisSpace : 0);
            }
            
            // Calculate cross axis position
            const alignSelf = childStyle[UI_STYLE_PROPERTIES.ALIGN_SELF] || alignItems;
            
            if (isColumn) {
                switch (alignSelf) {
                    case 'flex-start':
                        child.layout.x = parentX;
                        break;
                    case 'center':
                        child.layout.x = parentX + (parentWidth - child.layout.width) / 2;
                        break;
                    case 'flex-end':
                        child.layout.x = parentX + parentWidth - child.layout.width;
                        break;
                    case 'stretch':
                        child.layout.x = parentX;
                        child.layout.width = parentWidth;
                        break;
                }
            } else {
                switch (alignSelf) {
                    case 'flex-start':
                        child.layout.y = parentY;
                        break;
                    case 'center':
                        child.layout.y = parentY + (parentHeight - child.layout.height) / 2;
                        break;
                    case 'flex-end':
                        child.layout.y = parentY + parentHeight - child.layout.height;
                        break;
                    case 'stretch':
                        child.layout.y = parentY;
                        child.layout.height = parentHeight;
                        break;
                }
            }
            
            // Apply child's margins
            this.applyMargins(child);
        }
        
        // Position absolute children
        for (const layout of childrenLayouts) {
            const child = layout.node;
            
            if (child.style[UI_STYLE_PROPERTIES.POSITION] === 'absolute') {
                // Absolute positioned children are already positioned
                // by calculateNodeDimensions
                this.applyMargins(child);
            }
        }
    }
    
    measureTextNode(node, constraints) {
        const style = node.style;
        const text = node.props.text || '';
        
        // Estimate text dimensions
        // In real implementation, this would use proper text measurement
        const fontSize = style[UI_STYLE_PROPERTIES.FONT_SIZE] || 16;
        const fontWeight = style[UI_STYLE_PROPERTIES.FONT_WEIGHT] || 'normal';
        const lineHeight = style[UI_STYLE_PROPERTIES.LINE_HEIGHT] || fontSize * 1.2;
        
        // Simple text width estimation
        const averageCharWidth = fontSize * 0.6;
        const textWidth = Math.min(
            constraints.width,
            text.length * averageCharWidth
        );
        
        // Estimate number of lines
        const words = text.split(' ');
        let lineCount = 1;
        let currentLineWidth = 0;
        
        for (const word of words) {
            const wordWidth = word.length * averageCharWidth;
            if (currentLineWidth + wordWidth > textWidth) {
                lineCount++;
                currentLineWidth = wordWidth;
            } else {
                currentLineWidth += wordWidth + averageCharWidth; // Space between words
            }
        }
        
        const textHeight = lineCount * lineHeight;
        
        // Apply constraints
        let width = textWidth;
        let height = textHeight;
        
        if (style[UI_STYLE_PROPERTIES.WIDTH] !== undefined) {
            width = this.resolveDimension(style[UI_STYLE_PROPERTIES.WIDTH], constraints.width);
        }
        
        if (style[UI_STYLE_PROPERTIES.HEIGHT] !== undefined) {
            height = this.resolveDimension(style[UI_STYLE_PROPERTIES.HEIGHT], constraints.height);
        }
        
        // Apply min/max constraints
        if (style[UI_STYLE_PROPERTIES.MIN_WIDTH] !== undefined) {
            width = Math.max(width, this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_WIDTH], constraints.width));
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_WIDTH] !== undefined) {
            width = Math.min(width, this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_WIDTH], constraints.width));
        }
        
        node.layout = {
            x: constraints.x || 0,
            y: constraints.y || 0,
            width: Math.max(0, width),
            height: Math.max(0, height),
            computed: true,
            absolute: style[UI_STYLE_PROPERTIES.POSITION] === 'absolute'
        };
    }
    
    measureImageNode(node, constraints) {
        const style = node.style;
        
        // Start with intrinsic size or default
        let width = style[UI_STYLE_PROPERTIES.WIDTH] || 100;
        let height = style[UI_STYLE_PROPERTIES.HEIGHT] || 100;
        
        width = this.resolveDimension(width, constraints.width);
        height = this.resolveDimension(height, constraints.height);
        
        // Apply aspect ratio if needed
        const source = node.props.source;
        if (source && source.intrinsicSize) {
            const aspectRatio = source.intrinsicSize.width / source.intrinsicSize.height;
            
            if (style[UI_STYLE_PROPERTIES.WIDTH] && !style[UI_STYLE_PROPERTIES.HEIGHT]) {
                height = width / aspectRatio;
            } else if (style[UI_STYLE_PROPERTIES.HEIGHT] && !style[UI_STYLE_PROPERTIES.WIDTH]) {
                width = height * aspectRatio;
            }
        }
        
        node.layout = {
            x: constraints.x || 0,
            y: constraints.y || 0,
            width: Math.max(0, width),
            height: Math.max(0, height),
            computed: true,
            absolute: style[UI_STYLE_PROPERTIES.POSITION] === 'absolute'
        };
    }
    
    measureInputNode(node, constraints) {
        const style = node.style;
        
        // Default input size
        let width = style[UI_STYLE_PROPERTIES.WIDTH] || 200;
        let height = style[UI_STYLE_PROPERTIES.HEIGHT] || 40;
        
        width = this.resolveDimension(width, constraints.width);
        height = this.resolveDimension(height, constraints.height);
        
        // Apply constraints
        if (style[UI_STYLE_PROPERTIES.MIN_WIDTH] !== undefined) {
            width = Math.max(width, this.resolveDimension(style[UI_STYLE_PROPERTIES.MIN_WIDTH], constraints.width));
        }
        
        if (style[UI_STYLE_PROPERTIES.MAX_WIDTH] !== undefined) {
            width = Math.min(width, this.resolveDimension(style[UI_STYLE_PROPERTIES.MAX_WIDTH], constraints.width));
        }
        
        node.layout = {
            x: constraints.x || 0,
            y: constraints.y || 0,
            width: Math.max(0, width),
            height: Math.max(0, height),
            computed: true,
            absolute: style[UI_STYLE_PROPERTIES.POSITION] === 'absolute'
        };
    }
    
    // ============================================
    // 🎯 UTILITY METHODS
    // ============================================
    
    resolveDimension(value, parentSize) {
        if (value === undefined || value === null) {
            return 'auto';
        }
        
        if (typeof value === 'number') {
            return value;
        }
        
        if (typeof value === 'object' && value.unit === 'percentage') {
            return (parentSize * value.value) / 100;
        }
        
        if (typeof value === 'string') {
            if (value === 'auto') {
                return 'auto';
            }
            
            if (value.endsWith('%')) {
                const percent = parseFloat(value);
                return (parentSize * percent) / 100;
            }
            
            if (value.endsWith('px')) {
                return parseFloat(value);
            }
            
            return parseFloat(value) || 0;
        }
        
        return 0;
    }
    
    getPadding(node) {
        if (!node) {
            return { top: 0, right: 0, bottom: 0, left: 0, horizontal: 0, vertical: 0 };
        }
        
        const style = node.style;
        
        const top = this.resolveDimension(style[UI_STYLE_PROPERTIES.PADDING_TOP] || 
                                        style[UI_STYLE_PROPERTIES.PADDING] || 0, node.layout.height);
        const right = this.resolveDimension(style[UI_STYLE_PROPERTIES.PADDING_RIGHT] || 
                                          style[UI_STYLE_PROPERTIES.PADDING] || 0, node.layout.width);
        const bottom = this.resolveDimension(style[UI_STYLE_PROPERTIES.PADDING_BOTTOM] || 
                                           style[UI_STYLE_PROPERTIES.PADDING] || 0, node.layout.height);
        const left = this.resolveDimension(style[UI_STYLE_PROPERTIES.PADDING_LEFT] || 
                                         style[UI_STYLE_PROPERTIES.PADDING] || 0, node.layout.width);
        
        return {
            top,
            right,
            bottom,
            left,
            horizontal: left + right,
            vertical: top + bottom
        };
    }
    
    applySpacing(node, dimensions) {
        const style = node.style;
        
        // Apply margins
        this.applyMargins(node);
        
        // Apply padding to children's available space
        const padding = this.getPadding(node);
        dimensions.width += padding.horizontal;
        dimensions.height += padding.vertical;
    }
    
    applyMargins(node) {
        const style = node.style;
        
        if (!node.layout) return;
        
        const marginTop = this.resolveDimension(style[UI_STYLE_PROPERTIES.MARGIN_TOP] || 
                                              style[UI_STYLE_PROPERTIES.MARGIN] || 0, node.layout.height);
        const marginRight = this.resolveDimension(style[UI_STYLE_PROPERTIES.MARGIN_RIGHT] || 
                                                style[UI_STYLE_PROPERTIES.MARGIN] || 0, node.layout.width);
        const marginBottom = this.resolveDimension(style[UI_STYLE_PROPERTIES.MARGIN_BOTTOM] || 
                                                 style[UI_STYLE_PROPERTIES.MARGIN] || 0, node.layout.height);
        const marginLeft = this.resolveDimension(style[UI_STYLE_PROPERTIES.MARGIN_LEFT] || 
                                               style[UI_STYLE_PROPERTIES.MARGIN] || 0, node.layout.width);
        
        node.layout.x += marginLeft;
        node.layout.y += marginTop;
        
        // Adjust width/height for margins?
        // Typically margins are outside the box, so we don't adjust
    }
    
    roundLayout(layout) {
        const precision = this.config.roundingPrecision;
        const factor = Math.pow(10, precision);
        
        layout.x = Math.round(layout.x * factor) / factor;
        layout.y = Math.round(layout.y * factor) / factor;
        layout.width = Math.round(layout.width * factor) / factor;
        layout.height = Math.round(layout.height * factor) / factor;
    }
    
    getCacheKey(node, constraints) {
        const styleHash = JSON.stringify(node.style);
        const propsHash = JSON.stringify({
            text: node.props.text,
            type: node.type
        });
        const constraintsHash = JSON.stringify(constraints);
        
        return `${node.id}_${styleHash}_${propsHash}_${constraintsHash}`;
    }
    
    collectLayouts(rootNode) {
        const layouts = [];
        
        const collect = (node) => {
            if (node.layout && node.layout.computed) {
                layouts.push({
                    id: node.id,
                    type: node.type,
                    layout: { ...node.layout },
                    style: { ...node.style },
                    props: { ...node.props }
                });
            }
            
            node.children.forEach(child => collect(child));
        };
        
        collect(rootNode);
        return layouts;
    }
}

// ============================================
// 🎯 LAYOUT ENGINE TEST
// ============================================

export function testLayoutEngine() {
    // Create a simple UI tree
    const root = UINodeFactory.createRoot({
        style: {
            width: 375,
            height: 667,
            backgroundColor: '#FFFFFF'
        }
    });
    
    const container = UINodeFactory.createView({
        style: {
            padding: 20,
            flexDirection: 'column',
            alignItems: 'center'
        }
    });
    
    const title = UINodeFactory.createText({
        text: 'Hello, Layout Engine!',
        style: {
            fontSize: 24,
            fontWeight: 'bold',
            marginBottom: 20
        }
    });
    
    const button = UINodeFactory.createButton({
        text: 'Click Me',
        style: {
            padding: 12,
            backgroundColor: '#007AFF',
            color: '#FFFFFF',
            borderRadius: 8
        }
    });
    
    root.addChild(container);
    container.addChild(title);
    container.addChild(button);
    
    // Create and run layout engine
    const layoutEngine = new LayoutEngine();
    const layout = layoutEngine.calculateLayout(root);
    
    console.log('Layout Result:', layout);
    return layout;
}