import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import River from './components/River.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode><River /><h1 className="logo">雨痕簿</h1></StrictMode>,
)
