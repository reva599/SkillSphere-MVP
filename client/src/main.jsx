import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastContainer } from "react-toastify";
import { AuthProvider } from "./contexts/AuthContext";
import { Web3Provider } from "./contexts/Web3Context";
import { WalletProvider } from "./contexts/WalletContext";
import App from "./App";
import "./index.css";
import "react-toastify/dist/ReactToastify.css";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")).render(
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <WalletProvider>
        <Web3Provider>
          <App />
          <ToastContainer position="top-right" autoClose={3000} />
        </Web3Provider>
      </WalletProvider>
    </AuthProvider>
  </QueryClientProvider>
);
