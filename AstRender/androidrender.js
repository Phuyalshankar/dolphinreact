// ============================================
// 🎯 ANDROID XML GENERATOR
// ============================================

export class AndroidXMLGenerator {
    constructor(config = {}) {
        this.config = {
            // Android namespace
            namespace: 'http://schemas.android.com/apk/res/android',
            
            // Default dimensions
            defaultWidth: 'match_parent',
            defaultHeight: 'wrap_content',
            
            // Style mappings
            styleMappings: {
                // Flexbox mappings
                'flexDirection': {
                    'row': 'horizontal',
                    'column': 'vertical'
                },
                
                // Justify content mappings
                'justifyContent': {
                    'flex-start': 'flex_start',
                    'center': 'center',
                    'flex-end': 'flex_end',
                    'space-between': 'space_between',
                    'space-around': 'space_around'
                },
                
                // Align items mappings
                'alignItems': {
                    'flex-start': 'flex_start',
                    'center': 'center',
                    'flex-end': 'flex_end',
                    'stretch': 'stretch'
                },
                
                // Color mappings (web to Android)
                'color': {
                    '#FFFFFF': '@android:color/white',
                    '#000000': '@android:color/black',
                    '#007AFF': '@color/primary',
                    '#CCCCCC': '@android:color/darker_gray'
                }
            },
            
            // View type mappings
            viewMappings: {
                [UI_NODE_TYPE.VIEW]: 'androidx.constraintlayout.widget.ConstraintLayout',
                [UI_NODE_TYPE.TEXT]: 'TextView',
                [UI_NODE_TYPE.BUTTON]: 'Button',
                [UI_NODE_TYPE.IMAGE]: 'ImageView',
                [UI_NODE_TYPE.INPUT]: 'EditText',
                [UI_NODE_TYPE.LIST]: 'RecyclerView',
                [UI_NODE_TYPE.LIST_ITEM]: 'LinearLayout',
                [UI_NODE_TYPE.SCROLL_VIEW]: 'ScrollView'
            },
            
            // Attribute mappings
            attributeMappings: {
                // Layout attributes
                'width': 'layout_width',
                'height': 'layout_height',
                'margin': 'layout_margin',
                'marginTop': 'layout_marginTop',
                'marginBottom': 'layout_marginBottom',
                'marginLeft': 'layout_marginStart',
                'marginRight': 'layout_marginEnd',
                'padding': 'padding',
                'paddingTop': 'paddingTop',
                'paddingBottom': 'paddingBottom',
                'paddingLeft': 'paddingStart',
                'paddingRight': 'paddingEnd',
                
                // Style attributes
                'backgroundColor': 'background',
                'color': 'textColor',
                'fontSize': 'textSize',
                'fontWeight': 'textStyle',
                'textAlign': 'gravity',
                'visibility': 'visibility',
                
                // Flexbox attributes
                'flexDirection': 'flexDirection',
                'justifyContent': 'justifyContent',
                'alignItems': 'alignItems',
                'flex': 'layout_flexWeight'
            },
            
            // Unit conversions
            unitConversions: {
                'px': 'dp',
                'dp': 'dp',
                'sp': 'sp'
            },
            
            ...config
        };
    }
    
    // ============================================
    // 🎯 XML GENERATION FROM UI AST
    // ============================================
    
    generate(uiAST, options = {}) {
        const {
            fileName = 'activity_main',
            packageName = 'com.example.app',
            includeResources = true
        } = options;
        
        // Generate layout XML
        const layoutXml = this.generateLayoutXML(uiAST);
        
        // Generate resources if needed
        const resources = includeResources ? this.generateResources(uiAST) : null;
        
        return {
            layout: {
                fileName: `${fileName}.xml`,
                content: layoutXml,
                path: `app/src/main/res/layout/${fileName}.xml`
            },
            resources: resources ? {
                colors: resources.colors,
                dimens: resources.dimens,
                strings: resources.strings
            } : null,
            manifest: this.generateManifest(packageName)
        };
    }
    
    generateLayoutXML(node) {
        // Start with XML declaration
        let xml = '<?xml version="1.0" encoding="utf-8"?>\n';
        
        // Generate root element
        xml += this.generateElement(node, true);
        
        return xml;
    }
    
    generateElement(node, isRoot = false) {
        if (!node) return '';
        
        // Map UI node type to Android view
        const viewType = this.config.viewMappings[node.type] || 'View';
        
        // Generate attributes
        const attributes = this.generateAttributes(node, isRoot);
        
        // Handle self-closing for leaf nodes
        if (node.children.length === 0 && !this.hasContent(node)) {
            return `<${viewType}${attributes} />\n`;
        }
        
        // Generate opening tag
        let xml = `<${viewType}${attributes}>\n`;
        
        // Generate children
        node.children.forEach(child => {
            xml += this.generateElement(child);
        });
        
        // Generate content if needed
        if (this.hasContent(node)) {
            xml += this.generateContent(node);
        }
        
        // Generate closing tag
        xml += `</${viewType}>\n`;
        
        return xml;
    }
    
    generateAttributes(node, isRoot = false) {
        let attributes = '';
        
        // Add namespace for root
        if (isRoot) {
            attributes += ` xmlns:android="${this.config.namespace}"`;
            
            // Add flexbox namespace if needed
            if (this.usesFlexbox(node)) {
                attributes += ' xmlns:app="http://schemas.android.com/apk/res-auto"';
            }
        }
        
        // Add ID
        attributes += ` android:id="@+id/${this.generateId(node)}"`;
        
        // Generate layout attributes
        attributes += this.generateLayoutAttributes(node);
        
        // Generate style attributes
        attributes += this.generateStyleAttributes(node);
        
        // Generate content attributes
        attributes += this.generateContentAttributes(node);
        
        return attributes;
    }
    
    generateLayoutAttributes(node) {
        const style = node.style;
        let attributes = '';
        
        // Width and height
        const width = this.convertDimension(style[UI_STYLE_PROPERTIES.WIDTH], 'width');
        const height = this.convertDimension(style[UI_STYLE_PROPERTIES.HEIGHT], 'height');
        
        attributes += ` android:layout_width="${width || this.config.defaultWidth}"`;
        attributes += ` android:layout_height="${height || this.config.defaultHeight}"`;
        
        // Margins
        if (style[UI_STYLE_PROPERTIES.MARGIN]) {
            const margin = this.convertDimension(style[UI_STYLE_PROPERTIES.MARGIN], 'margin');
            attributes += ` android:layout_margin="${margin}"`;
        }
        
        if (style[UI_STYLE_PROPERTIES.MARGIN_TOP]) {
            const marginTop = this.convertDimension(style[UI_STYLE_PROPERTIES.MARGIN_TOP], 'margin');
            attributes += ` android:layout_marginTop="${marginTop}"`;
        }
        
        if (style[UI_STYLE_PROPERTIES.MARGIN_BOTTOM]) {
            const marginBottom = this.convertDimension(style[UI_STYLE_PROPERTIES.MARGIN_BOTTOM], 'margin');
            attributes += ` android:layout_marginBottom="${marginBottom}"`;
        }
        
        if (style[UI_STYLE_PROPERTIES.MARGIN_LEFT]) {
            const marginLeft = this.convertDimension(style[UI_STYLE_PROPERTIES.MARGIN_LEFT], 'margin');
            attributes += ` android:layout_marginStart="${marginLeft}"`;
        }
        
        if (style[UI_STYLE_PROPERTIES.MARGIN_RIGHT]) {
            const marginRight = this.convertDimension(style[UI_STYLE_PROPERTIES.MARGIN_RIGHT], 'margin');
            attributes += ` android:layout_marginEnd="${marginRight}"`;
        }
        
        // Padding
        if (style[UI_STYLE_PROPERTIES.PADDING]) {
            const padding = this.convertDimension(style[UI_STYLE_PROPERTIES.PADDING], 'padding');
            attributes += ` android:padding="${padding}"`;
        }
        
        // Flexbox attributes
        if (this.usesFlexbox(node)) {
            attributes += this.generateFlexboxAttributes(node);
        }
        
        // Constraints (for ConstraintLayout)
        if (node.layout && node.parent) {
            attributes += this.generateConstraintAttributes(node);
        }
        
        return attributes;
    }
    
    generateStyleAttributes(node) {
        const style = node.style;
        let attributes = '';
        
        // Background color
        if (style[UI_STYLE_PROPERTIES.BACKGROUND_COLOR]) {
            const color = this.convertColor(style[UI_STYLE_PROPERTIES.BACKGROUND_COLOR]);
            attributes += ` android:background="${color}"`;
        }
        
        // Text color (for text nodes)
        if (style[UI_STYLE_PROPERTIES.COLOR] && 
            (node.type === UI_NODE_TYPE.TEXT || node.type === UI_NODE_TYPE.BUTTON)) {
            const color = this.convertColor(style[UI_STYLE_PROPERTIES.COLOR]);
            attributes += ` android:textColor="${color}"`;
        }
        
        // Font size
        if (style[UI_STYLE_PROPERTIES.FONT_SIZE]) {
            const fontSize = this.convertDimension(style[UI_STYLE_PROPERTIES.FONT_SIZE], 'font');
            attributes += ` android:textSize="${fontSize}"`;
        }
        
        // Font weight
        if (style[UI_STYLE_PROPERTIES.FONT_WEIGHT]) {
            const fontWeight = this.convertFontWeight(style[UI_STYLE_PROPERTIES.FONT_WEIGHT]);
            attributes += ` android:textStyle="${fontWeight}"`;
        }
        
        // Text alignment
        if (style[UI_STYLE_PROPERTIES.TEXT_ALIGN]) {
            const textAlign = this.convertTextAlign(style[UI_STYLE_PROPERTIES.TEXT_ALIGN]);
            attributes += ` android:gravity="${textAlign}"`;
        }
        
        // Border
        if (style[UI_STYLE_PROPERTIES.BORDER_WIDTH] || style[UI_STYLE_PROPERTIES.BORDER_COLOR]) {
            attributes += this.generateBorderAttributes(node);
        }
        
        // Visibility
        if (style[UI_STYLE_PROPERTIES.VISIBILITY]) {
            const visibility = this.convertVisibility(style[UI_STYLE_PROPERTIES.VISIBILITY]);
            attributes += ` android:visibility="${visibility}"`;
        }
        
        return attributes;
    }
    
    generateContentAttributes(node) {
        const props = node.props;
        let attributes = '';
        
        // Text content
        if (props.text) {
            // For short texts, include directly
            if (props.text.length < 50 && !props.text.includes('\n')) {
                attributes += ` android:text="${this.escapeXml(props.text)}"`;
            } else {
                // Generate string resource
                const stringId = this.generateStringId(node);
                attributes += ` android:text="@string/${stringId}"`;
            }
        }
        
        // Image source
        if (props.source && node.type === UI_NODE_TYPE.IMAGE) {
            const drawableId = this.generateDrawableId(props.source);
            attributes += ` android:src="@drawable/${drawableId}"`;
            
            if (props.alt || props.accessibilityLabel) {
                attributes += ` android:contentDescription="${this.escapeXml(props.alt || props.accessibilityLabel)}"`;
            }
        }
        
        // Input hints and values
        if (node.type === UI_NODE_TYPE.INPUT) {
            if (props.placeholder) {
                attributes += ` android:hint="${this.escapeXml(props.placeholder)}"`;
            }
            
            if (props.value) {
                attributes += ` android:text="${this.escapeXml(props.value)}"`;
            }
            
            // Input type
            if (props.inputType) {
                const inputType = this.convertInputType(props.inputType);
                if (inputType) {
                    attributes += ` android:inputType="${inputType}"`;
                }
            }
        }
        
        // Button specific
        if (node.type === UI_NODE_TYPE.BUTTON) {
            // Android buttons have text as content, not attribute
            // Already handled above
        }
        
        return attributes;
    }
    
    generateFlexboxAttributes(node) {
        const style = node.style;
        let attributes = '';
        
        // Flex direction
        if (style[UI_STYLE_PROPERTIES.FLEX_DIRECTION]) {
            const mapping = this.config.styleMappings.flexDirection;
            const direction = mapping[style[UI_STYLE_PROPERTIES.FLEX_DIRECTION]];
            if (direction) {
                attributes += ` app:flexDirection="${direction}"`;
            }
        }
        
        // Justify content
        if (style[UI_STYLE_PROPERTIES.JUSTIFY_CONTENT]) {
            const mapping = this.config.styleMappings.justifyContent;
            const justify = mapping[style[UI_STYLE_PROPERTIES.JUSTIFY_CONTENT]];
            if (justify) {
                attributes += ` app:justifyContent="${justify}"`;
            }
        }
        
        // Align items
        if (style[UI_STYLE_PROPERTIES.ALIGN_ITEMS]) {
            const mapping = this.config.styleMappings.alignItems;
            const align = mapping[style[UI_STYLE_PROPERTIES.ALIGN_ITEMS]];
            if (align) {
                attributes += ` app:alignItems="${align}"`;
            }
        }
        
        // Flex weight
        if (style[UI_STYLE_PROPERTIES.FLEX] || style[UI_STYLE_PROPERTIES.FLEX_GROW]) {
            const flex = style[UI_STYLE_PROPERTIES.FLEX] || style[UI_STYLE_PROPERTIES.FLEX_GROW] || 1;
            attributes += ` app:layout_flexWeight="${flex}"`;
        }
        
        return attributes;
    }
    
    generateConstraintAttributes(node) {
        if (!node.layout || !node.parent) return '';
        
        let attributes = '';
        
        // Generate constraint connections based on layout position
        // This is simplified - real implementation would analyze sibling relationships
        
        // Top constraint
        if (node.layout.y === 0) {
            attributes += ' app:layout_constraintTop_toTopOf="parent"';
        }
        
        // Bottom constraint
        if (node.layout.y + node.layout.height === node.parent.layout.height) {
            attributes += ' app:layout_constraintBottom_toBottomOf="parent"';
        }
        
        // Start constraint
        if (node.layout.x === 0) {
            attributes += ' app:layout_constraintStart_toStartOf="parent"';
        }
        
        // End constraint
        if (node.layout.x + node.layout.width === node.parent.layout.width) {
            attributes += ' app:layout_constraintEnd_toEndOf="parent"';
        }
        
        return attributes;
    }
    
    generateBorderAttributes(node) {
        const style = node.style;
        let attributes = '';
        
        // In Android, borders are typically done with drawables
        // For simplicity, we'll create a basic border
        
        if (style[UI_STYLE_PROPERTIES.BORDER_WIDTH]) {
            const width = this.convertDimension(style[UI_STYLE_PROPERTIES.BORDER_WIDTH], 'border');
            // Note: This would need a custom drawable
            // For now, we'll just note it
        }
        
        if (style[UI_STYLE_PROPERTIES.BORDER_COLOR]) {
            const color = this.convertColor(style[UI_STYLE_PROPERTIES.BORDER_COLOR]);
            // Note: This would need a custom drawable
        }
        
        return attributes;
    }
    
    generateContent(node) {
        const props = node.props;
        
        if (node.type === UI_NODE_TYPE.TEXT && props.text) {
            return this.escapeXml(props.text);
        }
        
        return '';
    }
    
    // ============================================
    // 🎯 RESOURCE GENERATION
    // ============================================
    
    generateResources(uiAST) {
        const colors = new Set();
        const dimens = new Set();
        const strings = new Map();
        
        this.collectResources(uiAST, colors, dimens, strings);
        
        return {
            colors: Array.from(colors).map(color => ({
                name: this.colorToResourceName(color),
                value: color
            })),
            dimens: Array.from(dimens).map(dimen => ({
                name: this.dimenToResourceName(dimen),
                value: dimen
            })),
            strings: Array.from(strings.entries()).map(([key, value]) => ({
                name: key,
                value: value
            }))
        };
    }
    
    collectResources(node, colors, dimens, strings) {
        // Collect colors
        const style = node.style;
        const props = node.props;
        
        if (style[UI_STYLE_PROPERTIES.BACKGROUND_COLOR]) {
            colors.add(style[UI_STYLE_PROPERTIES.BACKGROUND_COLOR]);
        }
        
        if (style[UI_STYLE_PROPERTIES.COLOR]) {
            colors.add(style[UI_STYLE_PROPERTIES.COLOR]);
        }
        
        if (style[UI_STYLE_PROPERTIES.BORDER_COLOR]) {
            colors.add(style[UI_STYLE_PROPERTIES.BORDER_COLOR]);
        }
        
        // Collect dimensions
        if (style[UI_STYLE_PROPERTIES.WIDTH] && typeof style[UI_STYLE_PROPERTIES.WIDTH] === 'number') {
            dimens.add(`${style[UI_STYLE_PROPERTIES.WIDTH]}dp`);
        }
        
        if (style[UI_STYLE_PROPERTIES.HEIGHT] && typeof style[UI_STYLE_PROPERTIES.HEIGHT] === 'number') {
            dimens.add(`${style[UI_STYLE_PROPERTIES.HEIGHT]}dp`);
        }
        
        if (style[UI_STYLE_PROPERTIES.FONT_SIZE]) {
            dimens.add(`${style[UI_STYLE_PROPERTIES.FONT_SIZE]}sp`);
        }
        
        // Collect strings
        if (props.text && props.text.length >= 50) {
            const stringId = this.generateStringId(node);
            strings.set(stringId, props.text);
        }
        
        // Recurse to children
        node.children.forEach(child => {
            this.collectResources(child, colors, dimens, strings);
        });
    }
    
    // ============================================
    // 🎯 UTILITY METHODS
    // ============================================
    
    generateId(node) {
        // Generate Android resource ID from node
        const baseId = node.props.testID || node.id || node.type.toLowerCase();
        return baseId.replace(/[^a-zA-Z0-9_]/g, '_');
    }
    
    generateStringId(node) {
        const base = node.props.testID || node.id || 'text';
        return `string_${base.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    }
    
    generateDrawableId(source) {
        // Extract filename without extension
        const filename = source.split('/').pop().split('.')[0];
        return filename.replace(/[^a-zA-Z0-9_]/g, '_');
    }
    
    convertDimension(value, type = 'generic') {
        if (value === undefined || value === null) {
            return null;
        }
        
        if (typeof value === 'number') {
            const unit = type === 'font' ? 'sp' : 'dp';
            return `${value}${unit}`;
        }
        
        if (typeof value === 'object' && value.unit === 'percentage') {
            // Android doesn't support percentage directly in all attributes
            // Would need to use ConstraintLayout guidelines
            return '0dp'; // Placeholder
        }
        
        if (typeof value === 'string') {
            if (value === 'auto') {
                return 'wrap_content';
            }
            
            if (value === '100%') {
                return 'match_parent';
            }
            
            // Convert units if needed
            const unit = this.config.unitConversions[value.replace(/[0-9]/g, '')] || 'dp';
            const number = parseFloat(value);
            
            if (!isNaN(number)) {
                return `${number}${unit}`;
            }
        }
        
        return 'wrap_content';
    }
    
    convertColor(color) {
        // Check for Android system colors
        const mapping = this.config.styleMappings.color || {};
        if (mapping[color]) {
            return mapping[color];
        }
        
        // Generate color resource
        if (color.startsWith('#')) {
            return `#${color.substring(1)}`; // Keep as hex for now
        }
        
        // RGB/RGBA colors
        if (color.startsWith('rgb') || color.startsWith('hsl')) {
            // Convert to hex or create color resource
            return color;
        }
        
        return color;
    }
    
    convertFontWeight(weight) {
        const mapping = {
            'normal': 'normal',
            'bold': 'bold',
            '100': 'normal',
            '200': 'normal',
            '300': 'normal',
            '400': 'normal',
            '500': 'normal',
            '600': 'bold',
            '700': 'bold',
            '800': 'bold',
            '900': 'bold'
        };
        
        return mapping[weight] || 'normal';
    }
    
    convertTextAlign(align) {
        const mapping = {
            'left': 'start|left',
            'center': 'center',
            'right': 'end|right',
            'justify': 'start'
        };
        
        return mapping[align] || 'start';
    }
    
    convertInputType(type) {
        const mapping = {
            'text': 'text',
            'email': 'textEmailAddress',
            'password': 'textPassword',
            'number': 'number',
            'tel': 'phone',
            'url': 'textUri'
        };
        
        return mapping[type] || 'text';
    }
    
    convertVisibility(visibility) {
        const mapping = {
            'visible': 'visible',
            'hidden': 'invisible',
            'none': 'gone'
        };
        
        return mapping[visibility] || 'visible';
    }
    
    colorToResourceName(color) {
        // Convert hex color to resource name
        if (color.startsWith('#')) {
            return `color_${color.substring(1).toLowerCase()}`;
        }
        
        // Handle other color formats
        return `color_${color.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`;
    }
    
    dimenToResourceName(dimen) {
        // Convert dimension to resource name
        return `dimen_${dimen.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`;
    }
    
    escapeXml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }
    
    usesFlexbox(node) {
        const style = node.style;
        return style[UI_STYLE_PROPERTIES.FLEX_DIRECTION] ||
               style[UI_STYLE_PROPERTIES.JUSTIFY_CONTENT] ||
               style[UI_STYLE_PROPERTIES.ALIGN_ITEMS] ||
               style[UI_STYLE_PROPERTIES.FLEX] ||
               style[UI_STYLE_PROPERTIES.FLEX_GROW];
    }
    
    hasContent(node) {
        return node.props.text && 
               (node.type === UI_NODE_TYPE.TEXT || node.type === UI_NODE_TYPE.BUTTON);
    }
    
    generateManifest(packageName) {
        return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${packageName}">
    
    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/AppTheme">
        
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
    
</manifest>`;
    }
}

// ============================================
// 🎯 DOLPHINJS MAIN ENTRY POINT
// ============================================

export class DolphinJS {
    constructor(config = {}) {
        this.config = config;
        
        // Initialize components
        this.transformer = new HTMLToUIASTTransformer(config.transformer);
        this.layoutEngine = new LayoutEngine(config.layout);
        this.irBuilder = new UIIRBuilder();
        
        // Platform renderers
        this.renderers = {
            web: null,
            canvas: null,
            android: null
        };
    }
    
    // ============================================
    // 🎯 PUBLIC API
    // ============================================
    
    async compile(html, options = {}) {
        const {
            platform = 'web',
            target = 'dom',
            optimize = true,
            generateLayout = true
        } = options;
        
        // Step 1: Transform HTML to Universal UI AST
        const uiAST = this.transformer.transform(html);
        
        // Step 2: Calculate layout if needed
        if (generateLayout) {
            this.layoutEngine.calculateLayout(uiAST);
        }
        
        // Step 3: Generate Intermediate Representation
        const ir = this.irBuilder.generateIR(uiAST);
        
        // Step 4: Optimize IR
        const optimizedIR = optimize ? this.irBuilder.optimizeIR(ir) : ir;
        
        // Step 5: Compile for target platform
        switch (platform) {
            case 'web':
                return this.compileForWeb(optimizedIR, target);
                
            case 'android':
                return this.compileForAndroid(uiAST, options);
                
            case 'ios':
                return this.compileForIOS(uiAST, options);
                
            default:
                throw new Error(`Unsupported platform: ${platform}`);
        }
    }
    
    compileForWeb(ir, target = 'dom') {
        switch (target) {
            case 'dom':
                if (!this.renderers.web) {
                    this.renderers.web = new WebDOMRenderer();
                }
                return {
                    type: 'dom',
                    render: (containerId) => this.renderers.web.render(ir, containerId)
                };
                
            case 'canvas':
                if (!this.renderers.canvas) {
                    this.renderers.canvas = new CanvasRenderer();
                }
                return {
                    type: 'canvas',
                    render: () => this.renderers.canvas.render(ir)
                };
                
            case 'ir':
                return {
                    type: 'ir',
                    data: ir
                };
                
            default:
                throw new Error(`Unsupported web target: ${target}`);
        }
    }
    
    compileForAndroid(uiAST, options) {
        const generator = new AndroidXMLGenerator(this.config.android);
        const result = generator.generate(uiAST, options);
        
        return {
            type: 'android',
            files: result
        };
    }
    
    compileForIOS(uiAST, options) {
        // iOS compilation would go here
        // Similar to Android but generating SwiftUI or UIKit code
        return {
            type: 'ios',
            message: 'iOS compilation coming soon!'
        };
    }
    
    // ============================================
    // 🎯 UTILITY METHODS
    // ============================================
    
    updateLayout() {
        this.layoutEngine.incrementalLayout();
    }
    
    dispose() {
        // Clean up all renderers
        Object.values(this.renderers).forEach(renderer => {
            if (renderer && renderer.dispose) {
                renderer.dispose();
            }
        });
    }
    
    // ============================================
    // 🎯 STATIC METHODS FOR QUICK USE
    // ============================================
    
    static async render(html, containerId = 'app', options = {}) {
        const dolphin = new DolphinJS();
        const result = await dolphin.compile(html, { platform: 'web', ...options });
        
        if (result.type === 'dom') {
            return result.render(containerId);
        }
        
        return result;
    }
    
    static toAndroidXML(html, options = {}) {
        const dolphin = new DolphinJS();
        const uiAST = dolphin.transformer.transform(html);
        dolphin.layoutEngine.calculateLayout(uiAST);
        
        const generator = new AndroidXMLGenerator();
        return generator.generate(uiAST, options);
    }
}

// ============================================
// 🎯 EXPORTS
// ============================================

export {
    UI_NODE_TYPE,
    UI_STYLE_PROPERTIES,
    UINodeFactory,
    HTMLToUIASTTransformer,
    LayoutEngine,
    UIIRBuilder,
    WebDOMRenderer,
    CanvasRenderer,
    AndroidXMLGenerator
};

export default DolphinJS;