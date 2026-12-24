import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import App from './App';
import { OwnerSetupPage } from './pages/OwnerSetupPage';
import { BookingPaymentResultPage } from './pages/BookingPaymentResultPage';
import { PublicSitePage } from './pages/PublicSitePage';
import { StaffApprovalsPage } from './pages/StaffApprovalsPage';
import { StaffBookingsPage } from './pages/StaffBookingsPage';
import { StaffCatalogPage } from './pages/StaffCatalogPage';
import { StaffChatPage } from './pages/StaffChatPage';
import { StaffContentPage } from './pages/StaffContentPage';
import { StaffDashboardPage } from './pages/StaffDashboardPage';
import { StaffPendingPage } from './pages/StaffPendingPage';
import { StaffRegistrationPage } from './pages/StaffRegistrationPage';
import { StaffRolesPage } from './pages/StaffRolesPage';
import { StaffSignInPage } from './pages/StaffSignInPage';
import { StaffUsersPage } from './pages/StaffUsersPage';

import './index.css';
import { PublicBookingPage } from './pages/PublicBookingPage';
import { StaffPhotographyPage } from './pages/StaffPhotographyPage';
import { StaffIncomingOriginalsPage } from './pages/StaffIncomingOriginalsPage';
import { ClientPhotoGalleryPage } from './pages/ClientPhotoGalleryPage';
import { StaffEditingTasksPage } from './pages/StaffEditingTasksPage';
import { StaffEditingReviewPage } from './pages/StaffEditingReviewPage';
import { StaffPhotoDeliveriesPage } from './pages/StaffPhotoDeliveriesPage';
import { ClientPhotoDeliveryPage } from './pages/ClientPhotoDeliveryPage';
import { StaffManualTransfersPage } from './pages/StaffManualTransfersPage';
import { StaffBankTransferSettingsPage } from './pages/StaffBankTransferSettingsPage';
import { ClientManualTransferPage } from './pages/ClientManualTransferPage';
import { StaffWorkspaceShell } from './components/StaffWorkspaceShell';

function ApplicationRoutes() {
  return (
    <Routes>
      {/* Public website */}
      <Route path="/" element={<PublicSitePage slug="home" fallback={<App />} />} />
      <Route path="/about" element={<PublicSitePage slug="about" />} />
      <Route path="/contact" element={<PublicSitePage slug="contact" />} />

      {/* Customer booking and payment return */}
      <Route path="/book/:packageSlug" element={<PublicBookingPage />} />
      <Route path="/booking/payment/verify" element={<BookingPaymentResultPage />} />

      {/* Owner setup and staff authentication */}
      <Route path="/owner/setup" element={<OwnerSetupPage />} />
      <Route path="/staff/register" element={<StaffRegistrationPage />} />
      <Route path="/staff/sign-in" element={<StaffSignInPage />} />
      <Route path="/staff/pending" element={<StaffPendingPage />} />

      {/* Authenticated staff workspace: the shell persists between child routes. */}
      <Route path="/staff" element={<StaffWorkspaceShell />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<StaffDashboardPage />} />
        <Route path="approvals" element={<StaffApprovalsPage />} />
        <Route path="users" element={<StaffUsersPage />} />
        <Route path="roles" element={<StaffRolesPage />} />
        <Route path="chat" element={<StaffChatPage />} />
        <Route path="content" element={<StaffContentPage />} />
        <Route path="catalog" element={<StaffCatalogPage />} />
        <Route path="bookings" element={<StaffBookingsPage />} />
        <Route path="photography" element={<StaffPhotographyPage />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
        <Route path="photography/incoming" element={<StaffIncomingOriginalsPage />} />
        <Route path="editing" element={<StaffEditingTasksPage />} />
<Route path="deliveries" element={<StaffPhotoDeliveriesPage />} />

<Route path="payments/transfers" element={<StaffManualTransfersPage />} />
<Route path="payment-settings/bank-transfer" element={<StaffBankTransferSettingsPage />} />


<Route path="editing-review" element={<StaffEditingReviewPage />} />
      </Route>
<Route path="/gallery/:token" element={<ClientPhotoGalleryPage />} />
// Outside the authenticated /staff route group:
<Route path="/delivery/:token" element={<ClientPhotoDeliveryPage />} />


<Route path="/booking/transfer" element={<ClientManualTransferPage />} />

      {/* Unknown public URLs return to the homepage. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found in index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <ApplicationRoutes />
    </BrowserRouter>
  </StrictMode>,
);
