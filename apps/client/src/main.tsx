import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import "./styles.css";
import Home from "./pages/Home";
import Host from "./pages/Host";
import Play from "./pages/Play";
import Admin from "./pages/Admin";
import { unlockAudio } from "./lib/sfx";
import { takeCarry } from "./lib/carry";

takeCarry();

// Браузери вмикають звук лише після першої взаємодії користувача.
document.addEventListener("pointerdown", unlockAudio);
document.addEventListener("keydown", unlockAudio);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host" element={<Host />} />
        <Route path="/play" element={<Play />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
