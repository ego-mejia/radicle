import { createRoot } from 'react-dom/client';
import './i18n';
import { ViewBlocksApp } from './ViewBlocksApp';

createRoot(document.getElementById('root') as HTMLElement).render(<ViewBlocksApp />);
