import { Navigate,Route,Routes,Outlet } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/layouts/Layout';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import AdminHomePage from './pages/AdminHomePage';
import EspaciosPage from './pages/EspaciosPage';
import EspacioDetallePage from './pages/EspacioDetallePage';
import ReservasPage from './pages/ReservasPage';
function Protected(){const {session}=useAuth();return session?<Outlet/>:<Navigate to="/login" replace/>;}
function RoleHome(){const {session}=useAuth();return session?.usuario.rol==='Administrador'?<AdminHomePage/>:<HomePage/>;}
export default function App(){return <Routes><Route path="/login" element={<LoginPage/>}/><Route element={<Protected/>}><Route element={<Layout/>}><Route index element={<RoleHome/>}/><Route path="espacios" element={<EspaciosPage/>}/><Route path="espacios/:id" element={<EspacioDetallePage/>}/><Route path="mis-reservas" element={<ReservasPage key="activas"/>}/><Route path="historial" element={<ReservasPage key="historial" historial/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Route></Route></Routes>;}
