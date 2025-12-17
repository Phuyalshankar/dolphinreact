// ==============================================
// 🍎 IOS RENDER ENGINE (Swift/Obj-C Bridge) - FIXED
// ==============================================

class iOSRenderer {
    constructor(config = {}) {
        this.config = {
            window: null,
            viewController: null,
            useMetal: false,
            useUIKit: true,
            screenBounds: {
                width: 375,
                height: 667,
                scale: 2.0
            },
            ...config
        };
        
        this.views = new Map();
        this.constraints = new Map();
        this.rootView = null;
        
        this.initiOS();
    }
    
    initiOS() {
        this.log('info', 'Initializing iOS Render Engine');
        
        // Check iOS environment
        if (typeof webkit === 'undefined') {
            this.log('error', 'iOS WebKit bridge not available');
            return false;
        }
        
        // Get iOS window and view controller
        try {
            if (webkit.messageHandlers && webkit.messageHandlers.getWindow) {
                this.config.window = webkit.messageHandlers.getWindow();
            }
            
            if (webkit.messageHandlers && webkit.messageHandlers.getViewController) {
                this.config.viewController = webkit.messageHandlers.getViewController();
            }
            
            // Get screen bounds
            if (webkit.messageHandlers && webkit.messageHandlers.getScreenBounds) {
                const screen = webkit.messageHandlers.getScreenBounds();
                if (screen) {
                    this.config.screenBounds = screen;
                }
            }
            
            // Create root view
            this.createRootView();
            
            this.log('success', `iOS initialized: ${this.config.screenBounds.width}x${this.config.screenBounds.height} @${this.config.screenBounds.scale}x`);
            return true;
            
        } catch (error) {
            this.log('error', 'iOS initialization failed:', error);
            return false;
        }
    }
    
    createRootView() {
        // Create main UIView
        this.rootView = this.createiOSView('UIView', {
            frame: {
                x: 0,
                y: 0,
                width: this.config.screenBounds.width,
                height: this.config.screenBounds.height
            },
            backgroundColor: this.config.theme?.dark ? '#000000' : '#FFFFFF'
        });
        
        // Add to window
        if (this.config.window) {
            const windowObj = this.config.window;
            windowObj.rootViewController = {
                view: this.rootView
            };
            if (windowObj.makeKeyAndVisible) {
                windowObj.makeKeyAndVisible();
            }
        }
        
        return this.rootView;
    }
    
    // ==============================================
    // 🎨 IOS UI COMPONENTS - FIXED SYNTAX
    // ==============================================
    
    createiOSView(type, props = {}) {
        let iosView = null;
        
        // Handle frame
        const frame = props.frame || { x: 0, y: 0, width: 100, height: 40 };
        
        switch(type) {
            case 'UIView':
                iosView = this.iOSBridge.createView(frame);
                break;
                
            case 'UILabel':
                iosView = this.iOSBridge.createLabel(frame);
                if (props.text) {
                    iosView.text = props.text;
                }
                if (props.fontSize) {
                    iosView.font = this.iOSBridge.fontWithSize(props.fontSize);
                }
                if (props.textColor) {
                    iosView.textColor = this.iOSBridge.colorFromHex(props.textColor);
                }
                if (props.textAlignment) {
                    iosView.textAlignment = props.textAlignment;
                }
                break;
                
            case 'UIButton':
                iosView = this.iOSBridge.createButton(frame);
                if (props.text) {
                    this.iOSBridge.setButtonTitle(iosView, props.text, 'normal');
                }
                if (props.onClick) {
                    this.iOSBridge.addButtonTarget(iosView, props.onClick, 'touchUpInside');
                }
                break;
                
            case 'UIImageView':
                iosView = this.iOSBridge.createImageView(frame);
                if (props.image) {
                    if (props.image.startsWith('http')) {
                        this.iOSBridge.loadImageURL(iosView, props.image);
                    } else {
                        iosView.image = this.iOSBridge.imageNamed(props.image);
                    }
                }
                break;
                
            case 'UITextField':
                iosView = this.iOSBridge.createTextField(frame);
                if (props.placeholder) {
                    iosView.placeholder = props.placeholder;
                }
                if (props.text) {
                    iosView.text = props.text;
                }
                break;
                
            case 'UIScrollView':
                iosView = this.iOSBridge.createScrollView(frame);
                break;
                
            case 'UIStackView':
                iosView = this.iOSBridge.createStackView(frame);
                if (props.axis) {
                    iosView.axis = props.axis;
                }
                if (props.spacing) {
                    iosView.spacing = props.spacing;
                }
                break;
                
            default:
                iosView = this.iOSBridge.createView(frame);
        }
        
        // Apply common properties
        if (iosView) {
            // Set background color
            if (props.backgroundColor) {
                iosView.backgroundColor = this.iOSBridge.colorFromHex(props.backgroundColor);
            }
            
            // Set border
            if (props.borderWidth !== undefined) {
                iosView.layer.borderWidth = props.borderWidth;
            }
            if (props.borderColor) {
                const color = this.iOSBridge.colorFromHex(props.borderColor);
                if (color && iosView.layer) {
                    iosView.layer.borderColor = color.cgColor;
                }
            }
            if (props.cornerRadius !== undefined) {
                iosView.layer.cornerRadius = props.cornerRadius;
                iosView.layer.masksToBounds = true;
            }
            
            // Set frame
            if (props.frame) {
                iosView.frame = this.convertToCGRect(props.frame);
            }
            
            // Set autoresizing mask
            if (props.autoresizingMask !== undefined) {
                iosView.autoresizingMask = props.autoresizingMask;
            }
            
            // Set accessibility identifier
            if (props.id) {
                iosView.accessibilityIdentifier = props.id;
                this.views.set(props.id, iosView);
            }
            
            // Set hidden
            if (props.hidden !== undefined) {
                iosView.hidden = props.hidden;
            }
            
            // Set user interaction
            if (props.userInteractionEnabled !== undefined) {
                iosView.userInteractionEnabled = props.userInteractionEnabled;
            }
        }
        
        return iosView;
    }
    
    convertToCGRect(frame) {
        // Convert simple object to CGRect-like object
        return {
            origin: { x: frame.x || 0, y: frame.y || 0 },
            size: { width: frame.width || 100, height: frame.height || 40 }
        };
    }
    
    // ==============================================
    // 🎯 RENDER METHODS - FIXED
    // ==============================================
    
    renderElement(element) {
        const frame = {
            x: element.x || 0,
            y: element.y || 0,
            width: element.width || 100,
            height: element.height || 40
        };
        
        const iosView = this.createiOSView(this.mapElementType(element.type), {
            id: element.id,
            frame: frame,
            text: element.data?.text,
            backgroundColor: element.style?.backgroundColor,
            textColor: element.style?.color,
            fontSize: element.style?.fontSize,
            cornerRadius: element.style?.borderRadius,
            borderWidth: element.style?.borderWidth,
            borderColor: element.style?.borderColor,
            onClick: element.events?.onClick,
            ...element.props
        });
        
        // Add to parent or root view
        if (element.parent && this.views.has(element.parent)) {
            const parentView = this.views.get(element.parent);
            if (parentView.addSubview) {
                parentView.addSubview(iosView);
            }
        } else if (this.rootView) {
            this.rootView.addSubview(iosView);
        }
        
        // Auto Layout constraints
        if (element.constraints) {
            this.applyConstraints(iosView, element.constraints);
        }
        
        // Store reference
        this.views.set(element.id, iosView);
        
        return iosView;
    }
    
    mapElementType(type) {
        const mapping = {
            'View': 'UIView',
            'Text': 'UILabel',
            'Button': 'UIButton',
            'Image': 'UIImageView',
            'TextInput': 'UITextField',
            'ScrollView': 'UIScrollView',
            'StackView': 'UIStackView'
        };
        return mapping[type] || 'UIView';
    }
    
    applyConstraints(view, constraints) {
        // Set flag for Auto Layout
        view.translatesAutoresizingMaskIntoConstraints = false;
        
        const constraintsArray = [];
        
        if (constraints.top) {
            const topConstraint = this.createConstraint(
                view,
                'top',
                constraints.top.to,
                constraints.top.constant || 0
            );
            if (topConstraint) constraintsArray.push(topConstraint);
        }
        
        if (constraints.leading) {
            const leadingConstraint = this.createConstraint(
                view,
                'leading',
                constraints.leading.to,
                constraints.leading.constant || 0
            );
            if (leadingConstraint) constraintsArray.push(leadingConstraint);
        }
        
        if (constraints.width !== undefined) {
            if (typeof constraints.width === 'number') {
                const widthConstraint = this.iOSBridge.createWidthConstraint(view, constraints.width);
                if (widthConstraint) constraintsArray.push(widthConstraint);
            } else if (constraints.width && constraints.width.to) {
                const widthConstraint = this.createConstraint(
                    view,
                    'width',
                    constraints.width.to,
                    0,
                    constraints.width.multiplier || 1
                );
                if (widthConstraint) constraintsArray.push(widthConstraint);
            }
        }
        
        if (constraints.height !== undefined) {
            if (typeof constraints.height === 'number') {
                const heightConstraint = this.iOSBridge.createHeightConstraint(view, constraints.height);
                if (heightConstraint) constraintsArray.push(heightConstraint);
            } else if (constraints.height && constraints.height.to) {
                const heightConstraint = this.createConstraint(
                    view,
                    'height',
                    constraints.height.to,
                    0,
                    constraints.height.multiplier || 1
                );
                if (heightConstraint) constraintsArray.push(heightConstraint);
            }
        }
        
        // Activate constraints
        if (constraintsArray.length > 0) {
            this.iOSBridge.activateConstraints(constraintsArray);
            this.constraints.set(view.accessibilityIdentifier, constraintsArray);
        }
    }
    
    createConstraint(view, attribute, toAnchor, constant, multiplier = 1) {
        const anchorView = this.getAnchor(toAnchor);
        if (!anchorView) return null;
        
        return this.iOSBridge.createConstraint(
            view,
            attribute,
            anchorView,
            attribute,
            constant,
            multiplier
        );
    }
    
    getAnchor(anchorString) {
        if (anchorString === 'superview') {
            return this.rootView;
        }
        
        const view = this.views.get(anchorString);
        return view || null;
    }
    
    updateElement(elementId, updates) {
        const view = this.views.get(elementId);
        if (!view) return false;
        
        // Update properties
        if (updates.text && view.text !== undefined) {
            view.text = updates.text;
        }
        
        if (updates.backgroundColor) {
            view.backgroundColor = this.iOSBridge.colorFromHex(updates.backgroundColor);
        }
        
        if (updates.hidden !== undefined) {
            view.hidden = updates.hidden;
        }
        
        // Animate changes
        if (updates.animated) {
            this.iOSBridge.animateWithDuration(0.3, () => {
                if (updates.frame) {
                    view.frame = this.convertToCGRect(updates.frame);
                }
                if (updates.alpha !== undefined) {
                    view.alpha = updates.alpha;
                }
            });
        }
        
        return true;
    }
    
    removeElement(elementId) {
        const view = this.views.get(elementId);
        if (!view) return false;
        
        // Remove constraints
        const elementConstraints = this.constraints.get(elementId);
        if (elementConstraints) {
            this.iOSBridge.deactivateConstraints(elementConstraints);
            this.constraints.delete(elementId);
        }
        
        // Remove from superview
        if (view.removeFromSuperview) {
            view.removeFromSuperview();
        }
        
        this.views.delete(elementId);
        return true;
    }
    
    clear() {
        this.views.forEach((view, id) => {
            if (view.removeFromSuperview) {
                view.removeFromSuperview();
            }
        });
        
        this.views.clear();
        this.constraints.clear();
        
        this.log('info', 'Cleared all iOS views');
    }
    
    // ==============================================
    // 🎮 INPUT HANDLING - FIXED SYNTAX
    // ==============================================
    
    setupGestureRecognizers() {
        if (!this.rootView) return;
        
        // Tap gesture
        const tapGesture = this.iOSBridge.createTapGestureRecognizer((recognizer) => {
            const location = recognizer.locationInView(this.rootView);
            this.handleTap(location.x, location.y);
        });
        this.rootView.addGestureRecognizer(tapGesture);
        
        // Pan gesture
        const panGesture = this.iOSBridge.createPanGestureRecognizer((recognizer) => {
            const state = recognizer.state;
            const location = recognizer.locationInView(this.rootView);
            
            switch(state) {
                case this.iOSBridge.UIGestureRecognizerStateBegan:
                    this.handleTouchStart(location.x, location.y);
                    break;
                    
                case this.iOSBridge.UIGestureRecognizerStateChanged:
                    this.handleTouchMove(location.x, location.y);
                    break;
                    
                case this.iOSBridge.UIGestureRecognizerStateEnded:
                    this.handleTouchEnd(location.x, location.y);
                    break;
            }
        });
        this.rootView.addGestureRecognizer(panGesture);
    }
    
    handleTap(x, y) {
        const point = { 
            x: x / this.config.screenBounds.scale, 
            y: y / this.config.screenBounds.scale 
        };
        
        // Emit event
        if (this.emit) {
            this.emit('input', {
                type: 'tap',
                ...point,
                timestamp: Date.now()
            });
        }
        
        // Find view at point
        const view = this.findViewAtPoint(point);
        if (view) {
            // Trigger tap action
            if (view.onTap) {
                view.onTap();
            }
            
            // Send to button if applicable
            if (view.sendActionsForControlEvents) {
                view.sendActionsForControlEvents(this.iOSBridge.UIControlEventTouchUpInside);
            }
        }
    }
    
    findViewAtPoint(point) {
        // Find deepest subview at point
        let foundView = null;
        
        const findInView = (view, pt) => {
            if (view.hidden || view.alpha <= 0) return;
            
            const localPoint = view.convertPointFromView(pt, this.rootView);
            if (view.pointInsideWithEvent(localPoint, null)) {
                foundView = view;
                
                // Check subviews
                if (view.subviews && Array.isArray(view.subviews)) {
                    view.subviews.forEach(subview => {
                        findInView(subview, pt);
                    });
                }
            }
        };
        
        findInView(this.rootView, point);
        return foundView;
    }
    
    handleTouchStart(x, y) {
        const dpX = x / this.config.screenBounds.scale;
        const dpY = y / this.config.screenBounds.scale;
        
        if (this.emit) {
            this.emit('input', {
                type: 'touch',
                x: dpX,
                y: dpY,
                pressed: true
            });
        }
    }
    
    handleTouchEnd(x, y) {
        const dpX = x / this.config.screenBounds.scale;
        const dpY = y / this.config.screenBounds.scale;
        
        if (this.emit) {
            this.emit('input', {
                type: 'touch',
                x: dpX,
                y: dpY,
                pressed: false
            });
        }
    }
    
    // ==============================================
    // 🔧 IOS BRIDGE IMPLEMENTATION (JavaScript side)
    // ==============================================
    
    iOSBridge = {
        // View creation
        createView: function(frame) {
            // Will be implemented by native iOS code
            console.log('iOS: Creating UIView with frame', frame);
            return {
                frame: frame,
                addSubview: function(view) { console.log('Adding subview', view); },
                removeFromSuperview: function() { console.log('Removing from superview'); }
            };
        },
        
        createLabel: function(frame) {
            console.log('iOS: Creating UILabel with frame', frame);
            return {
                ...this.createView(frame),
                text: '',
                font: null,
                textColor: null,
                textAlignment: 'left'
            };
        },
        
        createButton: function(frame) {
            console.log('iOS: Creating UIButton with frame', frame);
            return {
                ...this.createView(frame),
                setTitle: function(title, state) { console.log('Setting title:', title); },
                addTarget: function(target, action, events) { console.log('Adding target'); }
            };
        },
        
        createImageView: function(frame) {
            console.log('iOS: Creating UIImageView with frame', frame);
            return {
                ...this.createView(frame),
                image: null
            };
        },
        
        createTextField: function(frame) {
            console.log('iOS: Creating UITextField with frame', frame);
            return {
                ...this.createView(frame),
                placeholder: '',
                text: ''
            };
        },
        
        createScrollView: function(frame) {
            console.log('iOS: Creating UIScrollView with frame', frame);
            return {
                ...this.createView(frame),
                contentSize: { width: 0, height: 0 }
            };
        },
        
        createStackView: function(frame) {
            console.log('iOS: Creating UIStackView with frame', frame);
            return {
                ...this.createView(frame),
                axis: 'vertical',
                spacing: 0
            };
        },
        
        // Layout
        createConstraint: function(view, attr1, toView, attr2, constant, multiplier) {
            console.log('Creating constraint:', { view, attr1, toView, attr2, constant, multiplier });
            return {
                active: true,
                constant: constant,
                multiplier: multiplier
            };
        },
        
        createWidthConstraint: function(view, width) {
            return this.createConstraint(view, 'width', null, 'notAnAttribute', width, 1);
        },
        
        createHeightConstraint: function(view, height) {
            return this.createConstraint(view, 'height', null, 'notAnAttribute', height, 1);
        },
        
        activateConstraints: function(constraints) {
            console.log('Activating constraints:', constraints);
        },
        
        deactivateConstraints: function(constraints) {
            console.log('Deactivating constraints:', constraints);
        },
        
        // Utilities
        colorFromHex: function(hex) {
            console.log('Converting hex to color:', hex);
            // Simple implementation - in reality would use UIColor
            return {
                cgColor: { r: 1, g: 1, b: 1, a: 1 }
            };
        },
        
        fontWithSize: function(size) {
            console.log('Creating font with size:', size);
            return { size: size };
        },
        
        imageNamed: function(name) {
            console.log('Loading image:', name);
            return { name: name };
        },
        
        loadImageURL: function(imageView, url) {
            console.log('Loading image from URL:', url);
        },
        
        setButtonTitle: function(button, title, state) {
            if (button && button.setTitle) {
                button.setTitle(title, state);
            }
        },
        
        addButtonTarget: function(button, handler, events) {
            if (button && button.addTarget) {
                button.addTarget(handler, null, events);
            }
        },
        
        // Animation
        animateWithDuration: function(duration, animations) {
            console.log('Animating with duration:', duration);
            if (animations && typeof animations === 'function') {
                animations();
            }
        },
        
        // Gestures
        createTapGestureRecognizer: function(handler) {
            console.log('Creating tap gesture recognizer');
            return {
                addTarget: function() {},
                state: 'possible'
            };
        },
        
        createPanGestureRecognizer: function(handler) {
            console.log('Creating pan gesture recognizer');
            return {
                addTarget: function() {},
                state: 'possible'
            };
        },
        
        // Constants
        UIGestureRecognizerStateBegan: 'began',
        UIGestureRecognizerStateChanged: 'changed',
        UIGestureRecognizerStateEnded: 'ended',
        UIControlEventTouchUpInside: 'touchUpInside'
    };
    
    // ==============================================
    // 📝 LOGGING
    // ==============================================
    
    log(level, ...args) {
        const levels = ['error', 'warn', 'info', 'debug'];
        const colors = {
            error: '\x1b[31m',
            warn: '\x1b[33m',
            info: '\x1b[36m',
            debug: '\x1b[90m'
        };
        
        const reset = '\x1b[0m';
        const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
        const prefix = `[${timestamp}] [iOSRenderer ${level.toUpperCase()}]`;
        const color = colors[level] || '';
        
        if (typeof console !== 'undefined') {
            console.log(color + prefix, ...args, reset);
        }
    }
    
    emit(event, data) {
        // Event emitter stub
        if (typeof this.on === 'function') {
            // Handle events if event system is connected
        }
    }
}

// ==============================================
// 📦 MODULE EXPORTS
// ==============================================

if (typeof module !== 'undefined' && module.exports) {
    module.exports = iOSRenderer;
}

if (typeof window !== 'undefined') {
    window.iOSRenderer = iOSRenderer;
}