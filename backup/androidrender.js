// ==============================================
// 🤖 ANDROID RENDER ENGINE (Java/Kotlin Bridge)
// ==============================================

class AndroidRenderer {
    constructor(config = {}) {
        this.config = {
            activity: null,
            context: null,
            useSurfaceView: true,
            hardwareAccelerated: true,
            displayMetrics: {
                density: 1.0,
                widthPixels: 1080,
                heightPixels: 1920,
                densityDpi: 420
            },
            ...config
        };
        
        this.views = new Map();
        this.layouts = new Map();
        this.currentActivity = null;
        this.mainViewGroup = null;
        
        this.initAndroid();
    }
    
    initAndroid() {
        this.log('info', 'Initializing Android Render Engine');
        
        // Check Android environment
        if (typeof Android === 'undefined') {
            this.log('error', 'Android bridge not available');
            return false;
        }
        
        // Get Android context
        try {
            this.currentActivity = Android.getActivity();
            this.config.context = Android.getContext();
            
            // Get display metrics
            const metrics = Android.getDisplayMetrics();
            if (metrics) {
                this.config.displayMetrics = metrics;
            }
            
            // Create main layout
            this.createMainLayout();
            
            this.log('success', `Android initialized: ${this.config.displayMetrics.widthPixels}x${this.config.displayMetrics.heightPixels}`);
            return true;
            
        } catch (error) {
            this.log('error', 'Android initialization failed:', error);
            return false;
        }
    }
    
    createMainLayout() {
        // Create main container
        const layoutParams = Android.createLayoutParams(
            Android.MATCH_PARENT,
            Android.MATCH_PARENT
        );
        
        // Use different container based on config
        if (this.config.useSurfaceView) {
            this.mainViewGroup = Android.createSurfaceView(this.config.context);
        } else {
            this.mainViewGroup = Android.createFrameLayout(this.config.context);
        }
        
        this.mainViewGroup.setLayoutParams(layoutParams);
        this.mainViewGroup.setBackgroundColor(Android.parseColor(
            this.config.theme?.dark ? '#000000' : '#FFFFFF'
        ));
        
        // Add to activity
        if (this.currentActivity) {
            this.currentActivity.setContentView(this.mainViewGroup);
        }
        
        return this.mainViewGroup;
    }
    
    // ==============================================
    // 🎨 ANDROID UI COMPONENTS
    // ==============================================
    
    createAndroidElement(type, props = {}) {
        let androidView = null;
        const context = this.config.context;
        
        switch(type) {
            case 'View':
                androidView = Android.createView(context);
                break;
                
            case 'TextView':
                androidView = Android.createTextView(context);
                if (props.text) {
                    androidView.setText(props.text);
                }
                if (props.textSize) {
                    androidView.setTextSize(Android.COMPLEX_UNIT_SP, props.textSize);
                }
                if (props.textColor) {
                    androidView.setTextColor(Android.parseColor(props.textColor));
                }
                break;
                
            case 'Button':
                androidView = Android.createButton(context);
                if (props.text) {
                    androidView.setText(props.text);
                }
                if (props.onClick) {
                    androidView.setOnClickListener(() => {
                        props.onClick();
                    });
                }
                break;
                
            case 'ImageView':
                androidView = Android.createImageView(context);
                if (props.src) {
                    // Load image from resources or URL
                    if (props.src.startsWith('@drawable/')) {
                        const resId = Android.getResourceId(props.src.substring(10), 'drawable');
                        androidView.setImageResource(resId);
                    } else if (props.src.startsWith('http')) {
                        // Load from URL (needs Glide/Picasso)
                        Android.loadImage(androidView, props.src);
                    }
                }
                break;
                
            case 'EditText':
                androidView = Android.createEditText(context);
                if (props.hint) {
                    androidView.setHint(props.hint);
                }
                if (props.text) {
                    androidView.setText(props.text);
                }
                break;
                
            case 'LinearLayout':
                androidView = Android.createLinearLayout(context);
                if (props.orientation) {
                    androidView.setOrientation(
                        props.orientation === 'vertical' 
                            ? Android.VERTICAL 
                            : Android.HORIZONTAL
                    );
                }
                break;
                
            case 'FrameLayout':
                androidView = Android.createFrameLayout(context);
                break;
                
            case 'RelativeLayout':
                androidView = Android.createRelativeLayout(context);
                break;
                
            case 'ScrollView':
                androidView = Android.createScrollView(context);
                break;
                
            default:
                androidView = Android.createView(context);
        }
        
        // Apply common properties
        if (androidView) {
            // Set layout params
            const width = this.dpToPx(props.width || 100);
            const height = this.dpToPx(props.height || 40);
            const layoutParams = Android.createLayoutParams(width, height);
            
            // Set margins
            if (props.margin) {
                const margin = this.dpToPx(props.margin);
                layoutParams.setMargins(margin, margin, margin, margin);
            }
            
            // Set position
            if (props.x !== undefined) {
                layoutParams.leftMargin = this.dpToPx(props.x);
            }
            if (props.y !== undefined) {
                layoutParams.topMargin = this.dpToPx(props.y);
            }
            
            androidView.setLayoutParams(layoutParams);
            
            // Set background
            if (props.backgroundColor) {
                androidView.setBackgroundColor(Android.parseColor(props.backgroundColor));
            }
            
            // Set padding
            if (props.padding) {
                const padding = this.dpToPx(props.padding);
                androidView.setPadding(padding, padding, padding, padding);
            }
            
            // Set visibility
            if (props.visible === false) {
                androidView.setVisibility(Android.GONE);
            }
            
            // Set ID for reference
            if (props.id) {
                androidView.setId(Android.generateViewId());
                this.views.set(props.id, androidView);
            }
        }
        
        return androidView;
    }
    
    dpToPx(dp) {
        return Math.floor(dp * this.config.displayMetrics.density);
    }
    
    pxToDp(px) {
        return px / this.config.displayMetrics.density;
    }
    
    // ==============================================
    // 🎯 RENDER METHODS
    // ==============================================
    
    renderElement(element) {
        const androidView = this.createAndroidElement(element.type, {
            id: element.id,
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
            text: element.data?.text,
            backgroundColor: element.style?.backgroundColor,
            textColor: element.style?.color,
            textSize: element.style?.fontSize,
            padding: element.style?.padding,
            margin: element.style?.margin,
            onClick: element.events?.onClick,
            ...element.props
        });
        
        // Add to parent or main layout
        if (element.parent && this.views.has(element.parent)) {
            const parentView = this.views.get(element.parent);
            parentView.addView(androidView);
        } else if (this.mainViewGroup) {
            this.mainViewGroup.addView(androidView);
        }
        
        // Store reference
        this.views.set(element.id, androidView);
        
        return androidView;
    }
    
    updateElement(elementId, updates) {
        const view = this.views.get(elementId);
        if (!view) return false;
        
        // Update properties
        if (updates.text && view instanceof Android.TextView) {
            view.setText(updates.text);
        }
        
        if (updates.backgroundColor) {
            view.setBackgroundColor(Android.parseColor(updates.backgroundColor));
        }
        
        if (updates.visible !== undefined) {
            view.setVisibility(updates.visible ? Android.VISIBLE : Android.GONE);
        }
        
        return true;
    }
    
    removeElement(elementId) {
        const view = this.views.get(elementId);
        if (!view) return false;
        
        // Remove from parent
        const parent = view.getParent();
        if (parent) {
            parent.removeView(view);
        }
        
        this.views.delete(elementId);
        return true;
    }
    
    clear() {
        if (this.mainViewGroup) {
            this.mainViewGroup.removeAllViews();
        }
        this.views.clear();
        this.log('info', 'Cleared all Android views');
    }
    
    // ==============================================
    // 🎮 INPUT HANDLING
    // ==============================================
    
    setupInputHandling() {
        if (!this.mainViewGroup) return;
        
        // Touch handling
        this.mainViewGroup.setOnTouchListener((view, event) => {
            const action = event.getAction();
            const x = event.getX();
            const y = event.getY();
            
            switch(action) {
                case Android.MotionEvent.ACTION_DOWN:
                    this.handleTouchStart(x, y);
                    return true;
                    
                case Android.MotionEvent.ACTION_MOVE:
                    this.handleTouchMove(x, y);
                    return true;
                    
                case Android.MotionEvent.ACTION_UP:
                    this.handleTouchEnd(x, y);
                    return true;
            }
            
            return false;
        });
        
        // Key events
        this.mainViewGroup.setOnKeyListener((view, keyCode, event) => {
            if (event.getAction() === Android.KeyEvent.ACTION_DOWN) {
                this.handleKeyDown(keyCode);
                return true;
            }
            return false;
        });
    }
    
    handleTouchStart(x, y) {
        const dpX = this.pxToDp(x);
        const dpY = this.pxToDp(y);
        
        this.emit('input', {
            type: 'touch',
            x: dpX,
            y: dpY,
            pressed: true
        });
    }
    
    handleTouchEnd(x, y) {
        const dpX = this.pxToDp(x);
        const dpY = this.pxToDp(y);
        
        this.emit('input', {
            type: 'touch',
            x: dpX,
            y: dpY,
            pressed: false
        });
        
        // Find and trigger click on view
        this.findViewAt(x, y)?.performClick();
    }
    
    findViewAt(x, y) {
        // Find Android view at coordinates
        for (const [id, view] of this.views) {
            const location = [0, 0];
            view.getLocationOnScreen(location);
            
            const left = location[0];
            const top = location[1];
            const right = left + view.getWidth();
            const bottom = top + view.getHeight();
            
            if (x >= left && x <= right && y >= top && y <= bottom) {
                return view;
            }
        }
        return null;
    }
    
    // ==============================================
    // 🔧 ANDROID BRIDGE FUNCTIONS
    // ==============================================
    
    // These would be implemented in Java/Kotlin and exposed to JavaScript
    static AndroidBridge = {
        // Context/Activity
        getActivity: () => {
            // Java: return activity instance
        },
        
        getContext: () => {
            // Java: return context
        },
        
        getDisplayMetrics: () => {
            // Java: return display metrics
        },
        
        // View creation
        createView: (context) => {
            // Java: return new View(context)
        },
        
        createTextView: (context) => {
            // Java: return new TextView(context)
        },
        
        createButton: (context) => {
            // Java: return new Button(context)
        },
        
        // Layout
        createLinearLayout: (context) => {
            // Java: return new LinearLayout(context)
        },
        
        createFrameLayout: (context) => {
            // Java: return new FrameLayout(context)
        },
        
        // Utilities
        parseColor: (color) => {
            // Java: return Color.parseColor(color)
        },
        
        dpToPx: (context, dp) => {
            // Java: convert dp to pixels
        }
    };
}