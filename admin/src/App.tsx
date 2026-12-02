import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from './layouts/AdminLayout';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import JewelleryManagement from './pages/Jewellery';
import PlansManagement from './pages/Plans';
import RatesManagement from './pages/Rates';
import UsersManagement from './pages/Users';
import TransactionsManagement from './pages/Transactions';
import DigitalCustomers from './pages/DigitalCustomers';
import Reports from './pages/Reports';
import { useAuthStore } from './store/authStore';

import Settings from './pages/Settings';
import CustomerDetails from './pages/CustomerDetails';
import DeletedAccounts from './pages/DeletedAccounts';

// Public Pages
import Landing from './pages/public/Landing';
import Terms from './pages/public/Terms';
import Privacy from './pages/public/Privacy';
import Refund from './pages/public/Refund';
import Shipping from './pages/public/Shipping';
import Contact from './pages/public/Contact';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const token = useAuthStore((state) => state.token);
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Pages for Cashfree Verification */}
        <Route path="/" element={<Landing />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/refund" element={<Refund />} />
        <Route path="/shipping" element={<Shipping />} />
        <Route path="/contact" element={<Contact />} />

        {/* Admin Authentication */}
        <Route path="/login" element={<Login />} />
        
        {/* Protected Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="users" element={<UsersManagement />} />
          <Route path="digital-customers" element={<DigitalCustomers />} />
          <Route path="jewellery" element={<JewelleryManagement />} />
          <Route path="plans/value/gold" element={<PlansManagement typeFilter="VALUE_BASED" metalFilter="GOLD" />} />
          <Route path="plans/value/silver" element={<PlansManagement typeFilter="VALUE_BASED" metalFilter="SILVER" />} />
          <Route path="plans/weight/gold" element={<PlansManagement typeFilter="WEIGHT_BASED" metalFilter="GOLD" />} />
          <Route path="plans/weight/silver" element={<PlansManagement typeFilter="WEIGHT_BASED" metalFilter="SILVER" />} />
          <Route path="transactions" element={<TransactionsManagement />} />
          <Route path="rates" element={<RatesManagement />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/customers" element={<CustomerDetails />} />
          <Route path="settings/deleted-accounts" element={<DeletedAccounts />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
