import { Navigate, Route, Routes } from "react-router-dom";
import { PanelLayout, PublicLayout, RequireAuth } from "./components/Layouts";
import Search from "./pages/Search";
import HotelDetails from "./pages/HotelDetails";
import NotFound from "./pages/NotFound";
import { AdminLogin, ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from "./pages/AuthPages";
import CustomerDashboard from "./pages/customer/Dashboard";
import Book from "./pages/customer/Book";
import Bookings from "./pages/customer/Bookings";
import BookingDetails from "./pages/customer/BookingDetails";
import Profile from "./pages/customer/Profile";
import Wishlist from "./pages/customer/Wishlist";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminHotels from "./pages/admin/Hotels";
import AdminRooms from "./pages/admin/Rooms";
import AdminBookings from "./pages/admin/Bookings";
import AdminCustomers from "./pages/admin/Customers";
import AdminReports from "./pages/admin/Reports";
import AdminUsers from "./pages/admin/Users";
import AdminNotifications from "./pages/admin/Notifications";
import AdminLogs from "./pages/admin/Logs";
import AdminSettings from "./pages/admin/Settings";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Search />} />
        <Route path="/search" element={<Search />} />
        <Route path="/hotels/:id" element={<HotelDetails />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/admin/login" element={<AdminLogin />} />
      </Route>

      <Route element={<RequireAuth role="customer"><PanelLayout kind="customer" /></RequireAuth>}>
        <Route path="/dashboard" element={<CustomerDashboard />} />
        <Route path="/book/:roomId" element={<Book />} />
        <Route path="/bookings" element={<Bookings />} />
        <Route path="/bookings/:id" element={<BookingDetails />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      <Route path="/admin" element={<RequireAuth role="admin"><PanelLayout kind="admin" /></RequireAuth>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="hotels" element={<AdminHotels />} />
        <Route path="hotels/:id/rooms" element={<AdminRooms />} />
        <Route path="bookings" element={<AdminBookings />} />
        <Route path="customers" element={<AdminCustomers />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="notifications" element={<AdminNotifications />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="reports" element={<AdminReports />} />
      </Route>

      <Route element={<PublicLayout />}>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
