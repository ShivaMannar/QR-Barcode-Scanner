import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import CustomerPortal from './pages/CustomerPortal';
import Dashboard from './pages/Dashboard';
import ProductList from './pages/ProductList';
import ProductDetails from './pages/ProductDetails';
import AddProduct from './pages/AddProduct';
import EditProduct from './pages/EditProduct';
import CodeGenerator from './pages/CodeGenerator';
import Scanner from './pages/Scanner';
import InventoryManagement from './pages/InventoryManagement';
import UserManagement from './pages/UserManagement';
import PublicProductPage from './pages/PublicProductPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public Customer / Mobile Routes (No login required) */}
        <Route path="/p/:token" element={<PublicProductPage />} />
        <Route path="/scanner" element={<Scanner />} />

        {/* Unified Login & Create Account Route */}
        <Route path="/login" element={<Login />} />

        {/* Requester Account Portal */}
        <Route element={<ProtectedRoute requireAdmin={false} />}>
          <Route path="/requester" element={<CustomerPortal />} />
        </Route>
        <Route
          path="/customer-portal"
          element={<Navigate to="/requester" replace />}
        />

        {/* Protected Administrator Routes (role = 'admin') */}
        <Route element={<ProtectedRoute requireAdmin />}>
          <Route element={<AdminLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/products" element={<ProductList />} />
            <Route path="/products/add" element={<AddProduct />} />
            <Route path="/products/:id" element={<ProductDetails />} />
            <Route path="/products/:id/edit" element={<EditProduct />} />
            <Route path="/codes" element={<CodeGenerator />} />
            <Route path="/inventory" element={<InventoryManagement />} />
            <Route path="/users" element={<UserManagement />} />
          </Route>
        </Route>

        {/* Fallback redirects unauthenticated visitors to Login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  );
}
