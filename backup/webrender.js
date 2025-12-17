// 1. Basic usage
const renderer = new WebRenderer({
    container: '#app',
    darkMode: 'auto',
    animations: true
});

// 2. Simple element create
const button = renderer.createButton({
    id: 'myButton',
    text: 'Click Me',
    className: 'primary-btn',
    style: {
        backgroundColor: '#007bff',
        color: 'white',
        padding: '10px 20px',
        border: 'none',
        borderRadius: '4px'
    },
    onClick: () => {
        alert('Button clicked!');
    }
});

// 3. Render to DOM
renderer.render(button);

// 4. Create complex UI
const app = renderer.createElement('View', {
    style: { padding: '20px' }
}, [
    renderer.createElement('Text', {
        text: 'Hello World',
        style: { fontSize: '24px', fontWeight: 'bold' }
    }),
    renderer.createElement('TextInput', {
        placeholder: 'Enter text...',
        style: { 
            padding: '10px',
            border: '1px solid #ccc',
            borderRadius: '4px',
            marginTop: '10px'
        }
    }),
    button
]);

// 5. Mount entire app
renderer.mount(app);

// 6. Update element
renderer.updateElement('myButton', {
    text: 'Clicked!',
    style: { backgroundColor: '#28a745' }
});

// 7. State management example
const [count, setCount, subscribe] = renderer.createState(0);

const counterButton = renderer.createButton({
    text: `Count: ${count()}`,
    onClick: () => setCount(count() + 1)
});

// Subscribe to state changes
subscribe((newCount) => {
    renderer.updateElement(counterButton.props.id, {
        text: `Count: ${newCount}`
    });
});