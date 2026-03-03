import React from "react";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { ParkingProvider } from "@/context/ParkingContext";
import AppRoutes from "@/routes/AppRoutes";
import { ToastContainer } from "@/components/common/Toast";
import { useToast } from "@/hooks/useToast";
import "@/assets/styles/global.css";

function App() {
  const toast = useToast();

  return (
    <BrowserRouter>
      <AuthProvider>
        <ParkingProvider toast={toast}>
          <AppRoutes />
          <ToastContainer
            toasts={toast.toasts}
            removeToast={toast.removeToast}
          />
        </ParkingProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
