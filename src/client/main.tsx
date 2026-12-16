import { render } from 'preact';
import { App } from './app.tsx';
import './styles.css';

// On the landing page, #app already holds the pre-rendered page; render()
// takes over its elements instead of drawing them again.
render(<App />, document.getElementById('app')!);
